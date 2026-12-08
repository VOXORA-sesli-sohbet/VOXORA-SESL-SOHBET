package com.voxlive.app;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.text.InputType;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Local-only preview UI for connecting two physical phones without Firebase billing. */
public final class DevelopmentVoiceTestActivity extends Activity {
    private static final int MIC_PERMISSION_REQUEST = 787;
    private DevelopmentVoiceSession voice;
    private static final int CAMERA_PERMISSION_REQUEST = 788;
    private EditText serverUrl;
    private EditText participantToken;
    private Button camera;
    private boolean cameraOn;
    private Button microphone;
    private Button leave;
    private TextView status;
    private TextView participants;
    private boolean connected;
    private boolean micOn;

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private TextView line(LinearLayout container, String value, int size) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextColor(Color.rgb(57, 40, 27));
        view.setTextSize(size);
        view.setPadding(0, dp(8), 0, dp(8));
        container.addView(view);
        return view;
    }

    private EditText field(LinearLayout container, String hint, String defaultText) {
        EditText value = new EditText(this);
        value.setSingleLine(true);
        value.setTextColor(Color.rgb(57, 40, 27));
        value.setHintTextColor(Color.rgb(109, 80, 50));
        value.setHint(hint);
        value.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        value.setText(defaultText);
        value.setSaveEnabled(false);
        value.setMinHeight(dp(48));
        container.addView(value, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return value;
    }

    private Button action(LinearLayout container, String name) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setMinHeight(dp(48));
        button.setTextColor(Color.rgb(57, 40, 27));
        button.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(246, 225, 181)));
        button.setText(name);
        container.addView(button, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return button;
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        // The manual token path is restricted to debug builds.
        if (!BuildConfig.DEBUG) { finish(); return; }
        voice = new DevelopmentVoiceSession(this, this::onVoiceUpdate);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setFitsSystemWindows(true);
        scroll.setBackgroundColor(Color.rgb(255, 250, 239));
        LinearLayout content = new LinearLayout(this);
        content.setPadding(dp(20), dp(20), dp(20), dp(30));
        content.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(content);
        line(content, "VOXLİVE · Ses ve görüntü denemesi", 22);
        line(content, "Kendi LiveKit sunucunun WSS adresini ve bu telefona ait kısa ömürlü test tokenini gir.", 15);
        line(content, "LiveKit sunucusu", 14);
        serverUrl = field(content, "wss://rtc.example.com", "");
        line(content, "Katılımcı tokeni", 14);
        participantToken = field(content, "Bu cihazın oda tokeni", "");
        participantToken.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        if (android.os.Build.VERSION.SDK_INT >= 26)
            participantToken.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
        android.widget.HorizontalScrollView video = new android.widget.HorizontalScrollView(this);
        content.addView(video, new LinearLayout.LayoutParams(-1, dp(135)));
        voice.setVideoStrip(new RoomVideoStrip(video));
        Button connect = action(content, "Bağlan (mikrofon ve kamera kapalı)");
        camera = action(content, "Kamerayı aç");
        camera.setEnabled(false);
        camera.setOnClickListener(view -> {
            if (!connected) return;
            if (cameraOn || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                voice.setCameraEnabled(!cameraOn);
            } else {
                requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST);
            }
        });
        microphone = action(content, "Mikrofonu aç");
        microphone.setEnabled(false);
        leave = action(content, "Odadan ayrıl");
        leave.setEnabled(false);
        status = line(content, "Bağlantı bekleniyor.", 16);
        status.setAccessibilityLiveRegion(TextView.ACCESSIBILITY_LIVE_REGION_POLITE);
        participants = line(content, "Katılımcı: —", 16);
        action(content, "VOXLİVE’a dön").setOnClickListener(view -> finish());
        setContentView(scroll);
        connect.setOnClickListener(view -> {
            connected = false;
            micOn = false;
            microphone.setText("Mikrofonu aç");
            microphone.setEnabled(false);
            leave.setEnabled(true);
            voice.join(serverUrl.getText().toString().trim(), participantToken.getText().toString().trim());
            participantToken.setText("");
        });
        microphone.setOnClickListener(view -> {
            if (!connected) return;
            if (micOn) {
                voice.setMicrophoneEnabled(false);
            } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                    == PackageManager.PERMISSION_GRANTED) {
                voice.setMicrophoneEnabled(true);
            } else {
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC_PERMISSION_REQUEST);
            }
        });
        leave.setOnClickListener(view -> voice.leave());
    }

    private void onVoiceUpdate(String state, String message) {
        if (status == null) return;
        if ("participants".equals(state)) {
            participants.setText(message);
            return;
        }
        status.setText(message);
        if ("connected".equals(state)) {
            connected = true;
            microphone.setEnabled(true);
            camera.setEnabled(true);
            leave.setEnabled(true);
        } else if ("unmuted".equals(state)) {
            micOn = true;
            microphone.setText("Mikrofonu kapat");
        } else if ("muted".equals(state)) {
            micOn = false;
            microphone.setText("Mikrofonu aç");
        } else if ("camera-on".equals(state) || "camera-off".equals(state)) {
            cameraOn = "camera-on".equals(state);
            camera.setText(cameraOn ? "Kamerayı kapat" : "Kamerayı aç");
        } else if ("disconnected".equals(state) || "error".equals(state)) {
            connected = false;
            micOn = false;
            microphone.setText("Mikrofonu aç");
            microphone.setEnabled(false);
            leave.setEnabled(false);
            participants.setText("Katılımcı: —");
            cameraOn = false;
            camera.setEnabled(false);
            camera.setText("Kamerayı aç");
        }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == CAMERA_PERMISSION_REQUEST) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED && connected)
                voice.setCameraEnabled(true);
            return;
        }
        if (requestCode != MIC_PERMISSION_REQUEST) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED && connected) {
            voice.setMicrophoneEnabled(true);
        } else {
            status.setText("Mikrofon izni verilmedi. Mikrofon kapalı kalacak.");
        }
    }

    @Override protected void onStop() {
        if (voice != null) voice.leave(true);
        if (participantToken != null) participantToken.setText("");
        if (status != null) onVoiceUpdate("disconnected", "Test durduruldu; mikrofon kapalı.");
        super.onStop();
    }

    @Override protected void onDestroy() {
        if (voice != null) voice.close();
        super.onDestroy();
    }
}
