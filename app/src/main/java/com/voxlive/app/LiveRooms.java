package com.voxlive.app;

import android.content.SharedPreferences;
import android.util.Log;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FieldValue;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.ListenerRegistration;
import com.google.firebase.firestore.MetadataChanges;
import com.google.firebase.firestore.Query;
import com.google.firebase.firestore.QuerySnapshot;
import com.google.firebase.Timestamp;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.HashSet;
import java.util.Collections;
import java.util.Set;
import java.util.function.Consumer;

/**
 * Authenticated Firestore rooms, message and moderation state, and local member blocks.
 * WebView never receives Firebase tokens or mutable Firestore objects.
 */
final class LiveRooms {
    private static final String TAG = "VOXLIVELive";
    private static final int MAX_ROOMS = 50;
    private static final int MAX_MESSAGES = 100;

    private final FirebaseAuth auth;
    private final FirebaseFirestore db;
    private final Consumer<JSONObject> emit;
    private final SharedPreferences blockPreferences;
    private final Consumer<Set<String>> applyAudioBlocks;
    private final Consumer<String> onMediaPolicyChanged;
    private ListenerRegistration roomsListener;
    private ListenerRegistration messagesListener;
    private ListenerRegistration voiceSeatsListener;
    private ListenerRegistration roomSettingsListener;
    private ListenerRegistration myMicRequestListener;
    private ListenerRegistration pendingMicRequestsListener;
    private ListenerRegistration moderatorListener;
    private String listeningUid;
    private String activeRoomId;
    private int roomGeneration;

    LiveRooms(FirebaseAuth auth, FirebaseFirestore db, SharedPreferences blockPreferences,
              Consumer<JSONObject> emitter, Consumer<Set<String>> applyAudioBlocks,
              Consumer<String> onMediaPolicyChanged) {
        this.auth = auth;
        this.db = db;
        this.emit = emitter;
        this.blockPreferences = blockPreferences;
        this.applyAudioBlocks = applyAudioBlocks;
        this.onMediaPolicyChanged = onMediaPolicyChanged;
    }

    private FirebaseUser currentUser() {
        return auth == null ? null : auth.getCurrentUser();
    }

    private boolean signedInAs(String uid) {
        FirebaseUser user = currentUser();
        return user != null && user.getUid().equals(uid);
    }

    private JSONObject payload(String event) {
        JSONObject result = new JSONObject();
        try {
            result.put("event", event);
        } catch (JSONException ignored) { }
        return result;
    }

    private void message(String event, String text) {
        JSONObject result = payload(event);
        try {
            result.put("message", text);
        } catch (JSONException ignored) { }
        emit.accept(result);
    }

    private void failure(String context, Exception exception) {
        Log.w(TAG, context, exception);
        message("error", context + " Firebase Firestore ayarlarını ve interneti kontrol et.");
    }

    void start() {
        FirebaseUser user = currentUser();
        if (user == null) {
            message("error", "Canlı odalar için Google ile giriş yap.");
            return;
        }
        if (roomsListener != null && user.getUid().equals(listeningUid)) return;
        stop();
        final String uid = user.getUid();
        listeningUid = uid;
        publishBlocks(blockPreferences.getStringSet(uid, Collections.emptySet()));
        roomsListener = db.collection("rooms")
                .orderBy("createdAt", Query.Direction.DESCENDING)
                .limit(MAX_ROOMS)
                .addSnapshotListener(MetadataChanges.INCLUDE, (snapshot, error) -> {
                    if (!signedInAs(uid) || !uid.equals(listeningUid)) return;
                    if (error != null) {
                        failure("Canlı oda listesi okunamadı.", error);
                        return;
                    }
                    if (snapshot == null) return;
                    JSONObject result = payload("rooms");
                    JSONArray rooms = new JSONArray();
                    try {
                        for (DocumentSnapshot document : snapshot.getDocuments()) {
                            if (!"open".equals(document.getString("status"))) continue;
                            JSONObject room = roomJson(document);
                            rooms.put(room);
                        }
                        result.put("rooms", rooms);
                        result.put("fromCache", snapshot.getMetadata().isFromCache());
                        emit.accept(result);
                    } catch (JSONException exception) {
                        Log.w(TAG, "Cannot serialize room list", exception);
                    }
                });
    }

    private JSONObject roomJson(DocumentSnapshot document) throws JSONException {
        JSONObject room = new JSONObject();
        room.put("id", document.getId());
        room.put("name", fallback(document.getString("name"), "VOXLIVE Odası"));
        room.put("region", fallback(document.getString("region"), "global"));
        room.put("category", fallback(document.getString("category"), "chat"));
        Long savedCapacity = document.getLong("capacity");
        room.put("capacity", savedCapacity != null && Arrays.asList(2L, 4L, 8L, 12L, 16L).contains(savedCapacity)
                ? savedCapacity : 8);
        room.put("createdBy", fallback(document.getString("createdBy"), ""));
        room.put("micMode", fallback(document.getString("micMode"), "approval"));
        room.put("access", fallback(document.getString("access"), "public"));
        room.put("mediaMode", fallback(document.getString("mediaMode"), "voice"));
        room.put("announcement", fallback(document.getString("announcement"), ""));
        room.put("cover", fallback(document.getString("cover"), "default"));
        return room;
    }

    private String fallback(String value, String alternate) {
        return value == null ? alternate : value;
    }

    void create(String name, String region, String category, int capacity) {
        FirebaseUser user = currentUser();
        if (user == null) {
            message("error", "Oda oluşturmak için Google ile giriş yap.");
            return;
        }
        String safeName = name == null ? "" : name.trim();
        if (safeName.length() < 2 || safeName.length() > 35
                || !Arrays.asList("global", "tr", "az", "kz", "kg", "uz", "tm", "cy").contains(region)
                || !Arrays.asList("chat", "music", "game").contains(category)
                || !Arrays.asList(4, 8, 12, 16).contains(capacity)) {
            message("error", "Oda adı 2-35 karakter olmalı; kategori ve bölgeyi kontrol et.");
            return;
        }
        String uid = user.getUid();
        Map<String, Object> room = new HashMap<>();
        room.put("name", safeName);
        room.put("region", region);
        room.put("category", category);
        room.put("capacity", capacity);
        room.put("createdBy", uid);
        room.put("status", "open");
        room.put("micMode", "approval");
        room.put("createdAt", FieldValue.serverTimestamp());
        db.collection("rooms").add(room)
                .addOnSuccessListener(reference -> {
                    if (!signedInAs(uid)) return;
                    JSONObject payload = payload("room-created");
                    try {
                        payload.put("roomId", reference.getId());
                        emit.accept(payload);
                    } catch (JSONException ignored) { }
                })
                .addOnFailureListener(exception -> failure("Oda oluşturulamadı.", exception));
    }

    void enter(String roomId) {
        FirebaseUser user = currentUser();
        if (user == null) {
            message("error", "Odaya katılmak için Google ile giriş yap.");
            return;
        }
        if (!validId(roomId)) {
            message("error", "Geçersiz oda bağlantısı.");
            return;
        }
        final String uid = user.getUid();
        leave();
        final int entry = roomGeneration;
        db.collection("rooms").document(roomId).get()
                .addOnSuccessListener(document -> {
                    if (entry != roomGeneration || !signedInAs(uid)) return;
                    if (!document.exists()
                            || !"open".equals(document.getString("status"))) {
                        message("error", "Oda bulunamadı veya artık açık değil.");
                        return;
                    }
                    activeRoomId = roomId;
                    watchVoiceSeats(roomId, uid, entry);
                    JSONObject result = payload("entered");
                    try {
                        result.put("room", roomJson(document));
                        emit.accept(result);
                    } catch (JSONException exception) {
                        message("error", "Oda bilgileri açılamadı.");
                        return;
                    }
                    startMicWatch(roomId, uid, entry, uid.equals(document.getString("createdBy")));
                    messagesListener = db.collection("rooms").document(roomId)
                            .collection("messages")
                            .orderBy("createdAt", Query.Direction.ASCENDING)
                            .limitToLast(MAX_MESSAGES)
                            .addSnapshotListener(MetadataChanges.INCLUDE, (snapshot, error) -> {
                                if (entry != roomGeneration || !signedInAs(uid) || !roomId.equals(activeRoomId)) return;
                                if (error != null) {
                                    failure("Oda mesajları okunamadı.", error);
                                    return;
                                }
                                if (snapshot == null) return;
                                showMessages(roomId, snapshot);
                            });
                })
                .addOnFailureListener(exception -> {
                    if (entry == roomGeneration && signedInAs(uid)) failure("Oda açılamadı.", exception);
                });
    }

    private void watchVoiceSeats(String roomId, String uid, int entry) {
        voiceSeatsListener = db.collection("rooms").document(roomId).collection("voiceSeats")
                .limit(16).addSnapshotListener((snapshot, error) -> {
                    if (entry != roomGeneration || !signedInAs(uid) || !roomId.equals(activeRoomId)) return;
                    if (error != null || snapshot == null) {
                        failure("Mikrofon koltukları alınamadı.", error == null
                                ? new IllegalStateException("Boş mikrofon koltukları yanıtı") : error);
                        return;
                    }
                    JSONArray seats=new JSONArray();
                    long now=System.currentTimeMillis();
                    for(DocumentSnapshot doc:snapshot.getDocuments()){
                        String occupant=doc.getString("uid");
                        Long number=doc.getLong("seatNo");
                        Timestamp expires=doc.getTimestamp("expiresAt");
                        if(occupant==null||number==null||number<1||number>16
                                ||(expires!=null&&expires.toDate().getTime()<=now))continue;
                        JSONObject item=new JSONObject();
                        try{item.put("uid",occupant);item.put("seatNo",number);seats.put(item);}
                        catch(JSONException ignored){}
                    }
                    JSONObject event=payload("voice-seats");
                    try{event.put("roomId",roomId);event.put("seats",seats);emit.accept(event);}
                    catch(JSONException ignored){}
                });
    }

    private void startMicWatch(String roomId, String uid, int entry, boolean isOwner) {
        roomSettingsListener = db.collection("rooms").document(roomId)
                .addSnapshotListener((snapshot, error) -> {
                    if (entry != roomGeneration || !signedInAs(uid) || !roomId.equals(activeRoomId)) return;
                    if (error != null || snapshot == null || !snapshot.exists()) {
                        message("error", "Oda mikrofon ayarları alınamadı.");
                        return;
                    }
                    JSONObject event = payload("open".equals(snapshot.getString("status")) ? "mic-mode" : "room-closed");
                    try {
                        event.put("roomId", roomId);
                        event.put("mode", fallback(snapshot.getString("micMode"), "approval"));
                        if ("open".equals(snapshot.getString("status"))) event.put("room", roomJson(snapshot));
                        event.put("ownerUid", fallback(snapshot.getString("createdBy"), ""));
                        emit.accept(event);
                    } catch (JSONException ignored) {}
                });
        myMicRequestListener = db.collection("rooms").document(roomId)
                .collection("micRequests").document(uid)
                .addSnapshotListener((snapshot, error) -> {
                    if (entry != roomGeneration || !signedInAs(uid) || !roomId.equals(activeRoomId)) return;
                    if (error != null) {
                        message("error", "Mikrofon isteği okunamadı.");
                        return;
                    }
                    JSONObject event = payload("mic-my-request");
                    try {
                        event.put("roomId", roomId);
                        event.put("status", snapshot != null && snapshot.exists()
                                ? fallback(snapshot.getString("status"), "none") : "none");
                        emit.accept(event);
                    } catch (JSONException ignored) {}
                });
        if (isOwner) watchPendingRequests(roomId, uid, entry);
        else moderatorListener = db.collection("rooms").document(roomId).collection("moderators")
                .document(uid).addSnapshotListener((snapshot, error) -> {
                    if (entry != roomGeneration || !signedInAs(uid) || !roomId.equals(activeRoomId)) return;
                    boolean active = error == null && snapshot != null && snapshot.exists();
                    JSONObject event = payload("room-moderator");
                    try {
                        event.put("roomId", roomId);
                        event.put("active", active);
                        emit.accept(event);
                    } catch (JSONException ignored) {}
                    if (pendingMicRequestsListener != null) {
                        pendingMicRequestsListener.remove();
                        pendingMicRequestsListener = null;
                    }
                    if (active) watchPendingRequests(roomId, uid, entry);
                });
    }

    private void watchPendingRequests(String roomId, String uid, int entry) {
            pendingMicRequestsListener = db.collection("rooms").document(roomId)
                    .collection("micRequests").whereEqualTo("status", "pending")
                    .limit(50).addSnapshotListener((snapshot, error) -> {
                        if (entry != roomGeneration || !signedInAs(uid) || !roomId.equals(activeRoomId)) return;
                        if (error != null || snapshot == null) {
                            message("error", "Bekleyen istekler alınamadı.");
                            return;
                        }
                        JSONArray requests = new JSONArray();
                        for (DocumentSnapshot item : snapshot.getDocuments()) {
                            JSONObject request = new JSONObject();
                            try {
                                request.put("uid", item.getId());
                                requests.put(request);
                            } catch (JSONException ignored) {}
                        }
                        JSONObject event = payload("mic-requests");
                        try {
                            event.put("roomId", roomId);
                            event.put("requests", requests);
                            emit.accept(event);
                        } catch (JSONException ignored) {}
                    });
    }

    void setMicMode(String roomId, String mode) {
        FirebaseUser user = currentUser();
        if (user == null || !validId(roomId) || !roomId.equals(activeRoomId)
                || !Arrays.asList("approval", "free").contains(mode)) {
            message("error", "Mikrofon modu değiştirilemedi.");
            return;
        }
        db.collection("rooms").document(roomId).update("micMode", mode)
                .addOnSuccessListener(unused -> onMediaPolicyChanged.accept(roomId))
                .addOnFailureListener(e -> failure("Oda modu değiştirilemedi.", e));
    }

    void requestMic(String roomId) {
        FirebaseUser user = currentUser();
        if (user == null || !validId(roomId) || !roomId.equals(activeRoomId)) {
            message("error", "Önce canlı odaya katıl.");
            return;
        }
        final String uid = user.getUid();
        com.google.firebase.firestore.DocumentReference ref = db.collection("rooms")
                .document(roomId).collection("micRequests").document(uid);
        ref.get().addOnSuccessListener(document -> {
            if (!signedInAs(uid) || !roomId.equals(activeRoomId)) return;
            if (document.exists()) {
                if (!"denied".equals(document.getString("status"))) {
                    message("error", "İsteğin zaten gönderildi veya onaylandı.");
                    return;
                }
                ref.update("status", "pending", "createdAt", FieldValue.serverTimestamp())
                        .addOnFailureListener(e -> failure("Mikrofon isteği yenilenemedi.", e));
            } else {
                Map<String, Object> request = new HashMap<>();
                request.put("uid", uid);
                request.put("status", "pending");
                request.put("createdAt", FieldValue.serverTimestamp());
                ref.set(request).addOnFailureListener(e ->
                        failure("Mikrofon isteği gönderilemedi.", e));
            }
        }).addOnFailureListener(e -> failure("Mikrofon isteği açılamadı.", e));
    }

    void decideMic(String roomId, String requesterUid, boolean approve) {
        FirebaseUser user = currentUser();
        if (user == null || !validId(roomId) || !roomId.equals(activeRoomId)
                || requesterUid == null || requesterUid.length() < 1
                || requesterUid.length() > 128 || requesterUid.contains("/")) {
            message("error", "Mikrofon isteği onaylanamadı.");
            return;
        }
        db.collection("rooms").document(roomId).collection("micRequests")
                .document(requesterUid).update("status", approve ? "approved" : "denied",
                        "decidedAt", FieldValue.serverTimestamp())
                .addOnSuccessListener(unused -> onMediaPolicyChanged.accept(roomId))
                .addOnFailureListener(e -> failure("Mikrofon kararı kaydedilemedi.", e));
    }

    private void showMessages(String roomId, QuerySnapshot snapshot) {
        JSONArray messages = new JSONArray();
        try {
            for (DocumentSnapshot document : snapshot.getDocuments()) {
                JSONObject item = new JSONObject();
                item.put("id", document.getId());
                item.put("senderId", fallback(document.getString("senderId"), ""));
                item.put("text", fallback(document.getString("text"), ""));
                Timestamp timestamp = document.getTimestamp("createdAt");
                item.put("timeMs", timestamp == null ? JSONObject.NULL : timestamp.toDate().getTime());
                messages.put(item);
            }
            JSONObject result = payload("messages");
            result.put("roomId", roomId);
            result.put("messages", messages);
            result.put("fromCache", snapshot.getMetadata().isFromCache());
            emit.accept(result);
        } catch (JSONException exception) {
            Log.w(TAG, "Cannot serialize messages", exception);
        }
    }

    void sendMessage(String roomId, String text) {
        FirebaseUser user = currentUser();
        if (user == null || !validId(roomId) || !roomId.equals(activeRoomId)) {
            message("error", "Önce canlı odaya giriş yap.");
            return;
        }
        String safeText = text == null ? "" : text.trim();
        if (safeText.isEmpty() || safeText.length() > 240) {
            message("error", "Mesaj 1-240 karakter olmalı.");
            return;
        }
        Map<String, Object> data = new HashMap<>();
        data.put("senderId", user.getUid());
        data.put("text", safeText);
        data.put("createdAt", FieldValue.serverTimestamp());
        db.collection("rooms").document(roomId).collection("messages").add(data)
                .addOnSuccessListener(reference -> message("message-sent", "Mesaj gönderildi."))
                .addOnFailureListener(exception -> failure("Mesaj gönderilemedi.", exception));
    }

    void reportMessage(String roomId, String messageId) {
        FirebaseUser user = currentUser();
        if (user == null || !validId(roomId) || !validId(messageId)
                || !roomId.equals(activeRoomId)) {
            message("error", "Şikâyet kaydedilemedi.");
            return;
        }
        Map<String, Object> data = new HashMap<>();
        data.put("roomId", roomId);
        data.put("messageId", messageId);
        data.put("reporterUid", user.getUid());
        data.put("reason", "inappropriate_content");
        data.put("createdAt", FieldValue.serverTimestamp());
        String reportId = roomId + "_" + messageId + "_" + user.getUid();
        db.collection("reports").document(reportId).set(data)
                .addOnSuccessListener(unused ->
                        message("reported", "Şikâyetin özel kayıt kuyruğuna eklendi."))
                .addOnFailureListener(exception ->
                        failure("Şikâyet kaydedilemedi veya zaten bildirilmiş.", exception));
    }

    private void publishBlocks(Set<String> members) {
        applyAudioBlocks.accept(members);
        JSONObject event = payload("member-blocks");
        try {
            event.put("uids", new JSONArray(members));
            emit.accept(event);
        } catch (JSONException ignored) { }
    }

    void setMemberBlocked(String memberUid, boolean blocked) {
        FirebaseUser user = currentUser();
        if (user == null || !validMemberUid(memberUid) || memberUid.equals(user.getUid())) return;
        String uid = user.getUid();
        Set<String> members = new HashSet<>(blockPreferences.getStringSet(uid, Collections.emptySet()));
        if (blocked) members.add(memberUid);
        else members.remove(memberUid);
        blockPreferences.edit().putStringSet(uid, members).apply();
        publishBlocks(members);
    }

    void reportMember(String roomId, String memberUid) {
        FirebaseUser user = currentUser();
        if (user == null || !validId(roomId) || !roomId.equals(activeRoomId)
                || !validMemberUid(memberUid) || memberUid.equals(user.getUid())) return;
        String uid = user.getUid();
        Map<String, Object> report = new HashMap<>();
        report.put("reporterUid", uid);
        report.put("reason", "inappropriate_conduct");
        report.put("createdAt", FieldValue.serverTimestamp());
        db.collection("rooms").document(roomId).collection("memberReports").document(uid)
                .collection("targets").document(memberUid).set(report)
                .addOnSuccessListener(unused -> {
                    if (signedInAs(uid) && roomId.equals(activeRoomId))
                        message("reported", "Üye şikâyeti kaydedildi.");
                })
                .addOnFailureListener(exception -> {
                    if (signedInAs(uid) && roomId.equals(activeRoomId))
                        failure("Üye şikâyeti kaydedilemedi veya zaten bildirilmiş.", exception);
                });
    }

    private boolean validMemberUid(String uid) {
        return uid != null && uid.matches("[A-Za-z0-9_-]{1,128}");
    }

    boolean hasActiveRoom() {
        return activeRoomId != null;
    }

    private boolean validId(String id) {
        return id != null && id.matches("[A-Za-z0-9]{20}");
    }

    void leave() {
        roomGeneration++;
        if (roomSettingsListener != null) {
            roomSettingsListener.remove();
            roomSettingsListener = null;
        }
        if (myMicRequestListener != null) {
            myMicRequestListener.remove();
            myMicRequestListener = null;
        }
        if (pendingMicRequestsListener != null) {
            pendingMicRequestsListener.remove();
            pendingMicRequestsListener = null;
        }
        if (moderatorListener != null) {
            moderatorListener.remove();
            moderatorListener = null;
        }
        if (messagesListener != null) {
            messagesListener.remove();
            messagesListener = null;
        }
        if (voiceSeatsListener != null) {
            voiceSeatsListener.remove();
            voiceSeatsListener = null;
        }
        activeRoomId = null;
    }

    void stop() {
        leave();
        if (roomsListener != null) {
            roomsListener.remove();
            roomsListener = null;
        }
        listeningUid = null;
        applyAudioBlocks.accept(Collections.emptySet());
    }
}
