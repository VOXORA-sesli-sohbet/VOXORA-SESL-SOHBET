package com.voxlive.app;

import android.app.Activity;
import android.os.SystemClock;

import com.google.firebase.FirebaseException;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.PhoneAuthCredential;
import com.google.firebase.auth.PhoneAuthOptions;
import com.google.firebase.auth.PhoneAuthProvider;

import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;

final class PhoneSignIn {
    private final Activity activity;
    private final FirebaseAuth auth;
    private final BiConsumer<String, String> status;
    private final Runnable signedIn;
    private String verificationId;
    private int generation;
    private boolean signingIn;
    private long nextSendAt;

    PhoneSignIn(Activity activity, FirebaseAuth auth, BiConsumer<String, String> status, Runnable signedIn) {
        this.activity = activity;
        this.auth = auth;
        this.status = status;
        this.signedIn = signedIn;
    }

    boolean isSigningIn() { return signingIn; }

    void cancel() {
        generation++;
        verificationId = null;
    }

    void send(String e164) {
        if (signingIn || auth.getCurrentUser() != null) return;
        if (e164 == null || !e164.matches("\\+[1-9][0-9]{7,14}")) {
            status.accept("error", "Ülke kodunu ve telefon numarasını kontrol et.");
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (now < nextSendAt) {
            status.accept("error", "Yeni kod için bir dakika bekle.");
            return;
        }
        cancel();
        int attempt = generation;
        nextSendAt = now + 60_000L;
        status.accept("sending", "Doğrulama başlatılıyor…");
        try {
            PhoneAuthOptions options = PhoneAuthOptions.newBuilder(auth)
                    .setPhoneNumber(e164)
                    .setTimeout(60L, TimeUnit.SECONDS)
                    .setActivity(activity)
                    .setCallbacks(new PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
                        @Override public void onVerificationCompleted(PhoneAuthCredential credential) {
                            if (attempt == generation) authenticate(credential);
                        }

                        @Override public void onVerificationFailed(FirebaseException error) {
                            if (attempt != generation || signingIn) return;
                            status.accept("error", "SMS doğrulaması başlatılamadı. Numarayı ve hizmet ayarlarını kontrol et.");
                        }

                        @Override public void onCodeSent(String id, PhoneAuthProvider.ForceResendingToken token) {
                            if (attempt != generation || signingIn || auth.getCurrentUser() != null) return;
                            verificationId = id;
                            status.accept("code", "Telefonuna gelen altı haneli kodu gir.");
                        }
                    }).build();
            PhoneAuthProvider.verifyPhoneNumber(options);
        } catch (RuntimeException error) {
            status.accept("error", "SMS doğrulama hizmeti henüz hazır değil.");
        }
    }

    void verify(String code) {
        if (signingIn || auth.getCurrentUser() != null) return;
        if (verificationId == null || code == null || !code.matches("[0-9]{6}")) {
            status.accept("error", "Önce SMS iste ve altı haneli kodu gir.");
            return;
        }
        authenticate(PhoneAuthProvider.getCredential(verificationId, code));
    }

    private void authenticate(PhoneAuthCredential credential) {
        if (signingIn || auth.getCurrentUser() != null) return;
        signingIn = true;
        status.accept("verifying", "SMS kodu doğrulanıyor…");
        auth.signInWithCredential(credential).addOnCompleteListener(activity, task -> {
            signingIn = false;
            if (task.isSuccessful()) {
                cancel();
                signedIn.run();
            } else {
                status.accept("error", "Kod doğrulanamadı. Kodu kontrol et veya yeni kod iste.");
            }
        });
    }
}
