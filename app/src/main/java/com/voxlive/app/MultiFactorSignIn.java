package com.voxlive.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.text.InputFilter;
import android.text.InputType;
import android.widget.EditText;

import com.google.firebase.FirebaseException;
import com.google.firebase.auth.MultiFactorAssertion;
import com.google.firebase.auth.MultiFactorInfo;
import com.google.firebase.auth.MultiFactorResolver;
import com.google.firebase.auth.PhoneAuthCredential;
import com.google.firebase.auth.PhoneAuthOptions;
import com.google.firebase.auth.PhoneAuthProvider;
import com.google.firebase.auth.PhoneMultiFactorGenerator;
import com.google.firebase.auth.PhoneMultiFactorInfo;
import com.google.firebase.auth.TotpMultiFactorGenerator;
import com.google.firebase.auth.TotpMultiFactorInfo;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.function.Consumer;

final class MultiFactorSignIn {
    private final Activity activity;
    private final MultiFactorResolver resolver;
    private final Consumer<String> done;
    private boolean finished;
    private boolean resolving;

    MultiFactorSignIn(Activity activity, MultiFactorResolver resolver, Consumer<String> done) {
        this.activity = activity;
        this.resolver = resolver;
        this.done = done;
    }

    void start() {
        List<MultiFactorInfo> supported = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (MultiFactorInfo hint : resolver.getHints()) {
            if (hint instanceof TotpMultiFactorInfo) {
                supported.add(hint);
                labels.add("Doğrulama uygulaması");
            } else if (hint instanceof PhoneMultiFactorInfo) {
                String number = ((PhoneMultiFactorInfo) hint).getPhoneNumber();
                supported.add(hint);
                labels.add("SMS · •••• " + number.substring(Math.max(0, number.length() - 4)));
            }
        }
        if (supported.isEmpty()) {
            finish("Bu hesap için kullanılabilir doğrulama yöntemi bulunamadı.");
            return;
        }
        new AlertDialog.Builder(activity)
                .setTitle("İki aşamalı doğrulama")
                .setItems(labels.toArray(new String[0]), (dialog, index) -> choose(supported.get(index)))
                .setNegativeButton("İptal", (dialog, which) -> cancel())
                .setOnCancelListener(dialog -> cancel())
                .show();
    }

    private void choose(MultiFactorInfo hint) {
        if (hint instanceof TotpMultiFactorInfo) {
            prompt("Doğrulama uygulamasındaki kod", code ->
                    TotpMultiFactorGenerator.getAssertionForSignIn(hint.getUid(), code));
            return;
        }
        PhoneAuthOptions options = PhoneAuthOptions.newBuilder(resolver.getFirebaseAuth())
                .setActivity(activity)
                .setTimeout(60L, TimeUnit.SECONDS)
                .setMultiFactorSession(resolver.getSession())
                .setMultiFactorHint((PhoneMultiFactorInfo) hint)
                .setCallbacks(new PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
                    @Override public void onVerificationCompleted(PhoneAuthCredential credential) {
                        resolve(PhoneMultiFactorGenerator.getAssertion(credential), null, null);
                    }

                    @Override public void onVerificationFailed(FirebaseException error) {
                        finish("SMS doğrulaması başlatılamadı. Tekrar giriş yap.");
                    }

                    @Override public void onCodeSent(String id, PhoneAuthProvider.ForceResendingToken token) {
                        if (finished || activity.isFinishing()) return;
                        prompt("SMS doğrulama kodu", code -> PhoneMultiFactorGenerator.getAssertion(
                                PhoneAuthProvider.getCredential(id, code)));
                    }
                }).build();
        PhoneAuthProvider.verifyPhoneNumber(options);
    }

    static EditText codeField(Activity activity) {
        EditText field = new EditText(activity);
        field.setHint("6 haneli kod");
        field.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(6)});
        return field;
    }

    private void prompt(String title, Function<String, MultiFactorAssertion> assertion) {
        EditText field = codeField(activity);
        AlertDialog dialog = new AlertDialog.Builder(activity).setTitle(title).setView(field)
                .setPositiveButton("Doğrula", null)
                .setNegativeButton("İptal", (dismissed, which) -> cancel())
                .setOnCancelListener(dismissed -> cancel()).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(view -> {
                    String code = field.getText().toString();
                    if (!code.matches("[0-9]{6}")) {
                        field.setError("6 haneli kodu gir.");
                        return;
                    }
                    resolve(assertion.apply(code), dialog, field);
                }));
        dialog.show();
    }

    private void resolve(MultiFactorAssertion assertion, AlertDialog dialog, EditText field) {
        if (finished || resolving || activity.isFinishing()) return;
        resolving = true;
        if (dialog != null) {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false);
            dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setEnabled(false);
            dialog.setCancelable(false);
        }
        resolver.resolveSignIn(assertion).addOnCompleteListener(activity, task -> {
            resolving = false;
            if (task.isSuccessful()) {
                if (dialog != null) dialog.dismiss();
                finish(null);
            } else if (dialog != null) {
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(true);
                dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setEnabled(true);
                dialog.setCancelable(true);
                field.setError("Kod doğrulanamadı. Tekrar dene.");
            } else {
                finish("Doğrulama tamamlanamadı. Tekrar giriş yap.");
            }
        });
    }

    private void cancel() {
        finish("İki aşamalı doğrulama iptal edildi.");
    }

    private void finish(String message) {
        if (finished) return;
        finished = true;
        done.accept(message);
    }
}
