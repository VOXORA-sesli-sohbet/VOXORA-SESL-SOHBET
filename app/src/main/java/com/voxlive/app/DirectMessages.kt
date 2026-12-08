package com.voxlive.app

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import org.json.JSONArray
import org.json.JSONObject

class DirectMessages(
    private val auth: FirebaseAuth,
    private val db: FirebaseFirestore,
    private val listener: Listener
) {
    fun interface Listener { fun update(event: String, data: JSONObject) }

    private var threads: ListenerRegistration? = null
    private var messages: ListenerRegistration? = null
    private var selected: String? = null
    private var generation = 0

    fun list() {
        close()
        val uid = auth.currentUser?.uid ?: return
        val ticket = generation
        threads = db.collection("directEntries").document(uid).collection("threads")
            .orderBy("createdAt", Query.Direction.DESCENDING).limit(50)
            .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                if (auth.currentUser?.uid != uid || ticket != generation) return@addSnapshotListener
                if (error != null || snapshot == null) {
                    message("threads-error", "Sohbetler yüklenemedi.")
                    return@addSnapshotListener
                }
                if (snapshot.metadata.isFromCache) return@addSnapshotListener
                val items = JSONArray()
                snapshot.documents.forEach { entry ->
                    items.put(JSONObject().put("id", entry.id).put("peer", entry.getString("peer"))
                        .put("name", entry.getString("name")))
                }
                listener.update("threads", JSONObject().put("items", items))
                snapshot.documents.take(8).forEach { entry ->
                    val threadId = entry.id
                    db.collection("directThreads").document(threadId).collection("messages")
                        .orderBy("createdAt", Query.Direction.DESCENDING).limit(1).get()
                        .addOnSuccessListener { preview ->
                            if (auth.currentUser?.uid != uid || ticket != generation) return@addOnSuccessListener
                            val recent = preview.documents.firstOrNull() ?: return@addOnSuccessListener
                            listener.update("thread-preview", JSONObject().put("id", threadId)
                                .put("text", recent.getString("text"))
                                .put("timeMs", recent.getTimestamp("createdAt")?.toDate()?.time))
                        }
                }
            }
    }

    fun open(id: String) {
        val uid = auth.currentUser?.uid ?: return
        if (!id.matches(Regex("[a-f0-9]{64}"))) return
        messages?.remove()
        selected = id
        val ticket = generation
        messages = db.collection("directThreads").document(id).collection("messages")
            .orderBy("createdAt", Query.Direction.DESCENDING).limit(100)
            .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                if (selected != id || auth.currentUser?.uid != uid || ticket != generation) return@addSnapshotListener
                if (error != null || snapshot == null) {
                    message("threads-error", "Sohbete erişilemedi.")
                    return@addSnapshotListener
                }
                if (snapshot.metadata.isFromCache) return@addSnapshotListener
                val items = JSONArray()
                snapshot.documents.asReversed().forEach { message ->
                    items.put(JSONObject().put("text",message.getString("text"))
                        .put("mine",message.getString("senderId") == uid))
                }
                listener.update("direct-messages",JSONObject().put("id",id).put("items",items))
            }
    }

    fun send(raw: String) {
        val uid = auth.currentUser?.uid ?: return
        val id = selected ?: return
        val text = raw.trim()
        if (text.isEmpty() || text.length > 500) return
        db.collection("directThreads").document(id).collection("messages")
            .add(mapOf("senderId" to uid, "createdAt" to FieldValue.serverTimestamp(), "text" to text))
            .addOnFailureListener {
                if (auth.currentUser?.uid == uid && selected == id)
                    message("threads-error", "Mesaj gönderilemedi. Bu sohbetin erişimini kontrol et.")
            }
    }

    private fun message(event: String, text: String) = listener.update(event,JSONObject().put("message",text))

    fun close() {
        generation++
        messages?.remove()
        threads?.remove()
        messages = null
        threads = null
        selected = null
    }
}
