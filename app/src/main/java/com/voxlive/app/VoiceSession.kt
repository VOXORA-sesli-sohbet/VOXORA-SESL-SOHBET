package com.voxlive.app

import android.app.Activity
import android.content.Intent
import androidx.core.content.ContextCompat
import io.livekit.android.RoomOptions
import io.livekit.android.room.track.LocalAudioTrackOptions
import io.livekit.android.room.track.VideoTrack
import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import io.livekit.android.LiveKit
import io.livekit.android.events.RoomEvent
import io.livekit.android.room.Room
import kotlinx.coroutines.*
import io.livekit.android.events.collect
import org.json.JSONObject
import org.json.JSONArray
import io.livekit.android.room.participant.Participant
import io.livekit.android.room.track.RemoteAudioTrack
import io.livekit.android.room.track.Track
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import javax.net.ssl.HttpsURLConnection

/** Native LiveKit audio, with Firebase token never exposed to WebView. */
class VoiceSession(private val activity: Activity, private val listener: Listener) {
    fun interface Listener { fun onVoiceState(state: String, message: String) }
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private var room: Room?=null
    private var job: Job?=null
    private var eventsJob: Job?=null
    private var generation=0
    private var connected=false
    private var blockedMembers = emptySet<String>()
    private var microphoneJob: Job? = null
    private var cameraJob: Job? = null
    private var mediaMode = "voice"
    private var visibleVideo = false
    private var videoStageVisible = true
    private var foreground = true
    private var backgroundAudio = false
    var videoStrip: RoomVideoStrip? = null

    fun setForeground(visible: Boolean) {
        foreground = visible
        if (visible) room?.let { publishVideo(it) }
        else {
            videoStrip?.render(null,emptyList())
            if (backgroundAudio) setCameraEnabled(false)
            else leave()
        }
    }

    fun setBackgroundAudio(enabled: Boolean) {
        if (!enabled) {
            stopBackgroundAudio()
            emit("background", "off")
            return
        }
        if (!connected || !foreground) return
        try {
            RoomPlaybackService.disconnect = { leave() }
            ContextCompat.startForegroundService(activity,Intent(activity,RoomPlaybackService::class.java))
            backgroundAudio = true
            emit("background", "on")
        } catch (_: RuntimeException) {
            RoomPlaybackService.disconnect = null
            emit("mic-error", "Arka plan ses bildirimi başlatılamadı.")
        }
    }

    private fun stopBackgroundAudio() {
        if (!backgroundAudio) return
        backgroundAudio = false
        RoomPlaybackService.disconnect = null
        activity.stopService(Intent(activity,RoomPlaybackService::class.java))
    }

    fun setVideoStageVisible(visible: Boolean) {
        if (videoStageVisible == visible) return
        videoStageVisible = visible
        if (visible) room?.let { publishVideo(it) }
        else {
            setCameraEnabled(false)
            videoStrip?.render(null, emptyList())
            visibleVideo = false
        }
    }

    private fun publishVideo(current: Room) {
        if (!foreground || !videoStageVisible || mediaMode == "voice") return
        val participants = listOf(current.localParticipant) + current.remoteParticipants.values
        val tracks = participants.mapNotNull { participant ->
            if (participant.identity?.value in blockedMembers) return@mapNotNull null
            val publication = participant.getTrackPublication(Track.Source.CAMERA)
            val track = publication?.track as? VideoTrack ?: return@mapNotNull null
            if (publication.muted) null else track to (participant === current.localParticipant)
        }
        val broadcast = mediaMode == "broadcast"
        val ordered = if (broadcast) tracks.sortedBy { it.second } else tracks
        videoStrip?.render(current, ordered, broadcast)
        val next = ordered.isNotEmpty()
        if (next != visibleVideo) {
            visibleVideo = next
            emit("video", if (next) "on" else "off")
        }
    }

    fun setCameraEnabled(enabled: Boolean) {
        val session = room ?: return
        if (!connected || mediaMode == "voice" || (enabled && !foreground)) return
        if (enabled && session.localParticipant.permissions?.canPublish == false) {
            emit("camera-error", "Kamerayı açmak için yayın izni gerekli.")
            return
        }
        cameraJob?.cancel()
        cameraJob = scope.launch {
            try {
                val changed = session.localParticipant.setCameraEnabled(enabled)
                if (session !== room) return@launch
                if (changed) {
                    emit("camera", if (enabled) "on" else "off")
                    publishVideo(session)
                } else if (enabled) {
                    emit("camera-error", "Kamera açılamadı. Kamera iznini ve başka uygulamada açık olup olmadığını kontrol et.")
                }
            } catch (error: CancellationException) {
                throw error
            } catch (_: Exception) {
                if (session === room) emit("camera-error","Kamera değiştirilemedi.")
            }
        }
    }

    fun getActiveConnection(): Int? = generation.takeIf { connected }

    fun setBlockedMembers(members: Set<String>) {
        blockedMembers = members.toSet()
        room?.let { applyAudioBlocks(it); publishVideo(it) }
    }

    private fun applyAudioBlocks(current: Room) {
        current.remoteParticipants.values.forEach { participant ->
            val track = participant.getTrackPublication(Track.Source.MICROPHONE)?.track as? RemoteAudioTrack
            track?.setVolume(if (participant.identity?.value in blockedMembers) 0.0 else 1.0)
        }
    }

    private fun emit(status:String,message:String)=activity.runOnUiThread {
        listener.onVoiceState(status,message)
    }
    private fun publishParticipants(current: Room) {
        val list=JSONArray()
        fun addUser(participant: Participant,isSelf: Boolean) {
            val item=JSONObject()
            item.put("uid",participant.identity?.value ?: "")
            item.put("name",participant.name ?: if(isSelf)"Sen" else "Üye")
            item.put("micOn",participant.isMicrophoneEnabled)
            item.put("hasSeat", participant.getTrackPublication(Track.Source.MICROPHONE) != null
                && participant.permissions?.canPublish != false)
            item.put("speaking",participant.isSpeaking)
            item.put("isSelf",isSelf)
            list.put(item)
        }
        addUser(current.localParticipant,true)
        current.remoteParticipants.values.forEach { addUser(it,false) }
        emit("participants",list.toString())
    }

    fun join(id:String) {
        if(!Regex("^[A-Za-z0-9]{20}$").matches(id)) {
            emit("error","Geçersiz oda kimliği.");return
        }
        val endpoint=BuildConfig.VOICE_TOKEN_ENDPOINT
        if(!endpoint.startsWith("https://")) {
            emit("unconfigured","Ses sunucusu henüz bağlanmadı. LiveKit token servisi gerekiyor.");return
        }
        val user=FirebaseAuth.getInstance().currentUser
        if(user==null) {emit("error","Google ile giriş gerekli.");return}
        leave(true)
        val currentGeneration=generation
        emit("connecting","Ses bağlantısı kuruluyor…")
        user.getIdToken(true).addOnSuccessListener { result ->
            if(currentGeneration!=generation)return@addOnSuccessListener
            val idToken=result.token
            if(idToken.isNullOrBlank()){emit("error","Google oturumu doğrulanamadı.");return@addOnSuccessListener}
            job=scope.launch {
                try {
                    val creds=withContext(Dispatchers.IO){fetchCredentials(endpoint,idToken,id)}
                    if(currentGeneration!=generation)return@launch
                    val newRoom=LiveKit.create(activity.applicationContext, RoomOptions(
                        adaptiveStream = true, dynacast = true,
                        audioTrackCaptureDefaults = LocalAudioTrackOptions(
                            noiseSuppression = true, echoCancellation = true, autoGainControl = true
                        )
                    ))
                    mediaMode = creds.mediaMode
                    room=newRoom
                    newRoom.connect(creds.url,creds.token)
                    if(currentGeneration!=generation)return@launch
                    newRoom.localParticipant.setMicrophoneEnabled(false)
                    connected=true
                    emit("connected","Ses kanalına bağlandın. Mikrofon kapalı; diğer üyeleri duyabilirsin.")
                    applyAudioBlocks(newRoom)
                    publishParticipants(newRoom)
                    publishVideo(newRoom)
                    emit("media-mode",mediaMode)
                    eventsJob=scope.launch {
                        newRoom.events.collect { event: RoomEvent ->
                            if(currentGeneration!=generation)return@collect
                            if(event is RoomEvent.Disconnected) {
                                leave(true)
                                emit("disconnected","Ses bağlantısı kesildi. Yeniden katılabilirsin.")
                            } else if(event is RoomEvent.Reconnecting) {
                                emit("reconnecting","Ağ bağlantısı yeniden kuruluyor…")
                            } else if(
                                event is RoomEvent.ParticipantConnected ||
                                event is RoomEvent.ParticipantDisconnected ||
                                event is RoomEvent.Reconnected ||
                                event is RoomEvent.TrackPublished ||
                                event is RoomEvent.TrackUnpublished ||
                                event is RoomEvent.TrackSubscribed ||
                                event is RoomEvent.TrackUnsubscribed ||
                                event is RoomEvent.ParticipantPermissionsChanged ||
                                event is RoomEvent.TrackMuted ||
                                event is RoomEvent.TrackUnmuted ||
                                event is RoomEvent.ActiveSpeakersChanged ||
                                event is RoomEvent.ParticipantNameChanged
                            ) {
                                applyAudioBlocks(newRoom)
                                publishParticipants(newRoom)
                                publishVideo(newRoom)
                                if (event is RoomEvent.Reconnected)
                                    emit("reconnected","Bağlantı yeniden kuruldu.")
                                if (event is RoomEvent.ParticipantPermissionsChanged &&
                                    event.participant == newRoom.localParticipant &&
                                    event.newPermissions?.canPublish == false
                                ) {
                                    setMicrophoneEnabled(false)
                                    setCameraEnabled(false)
                                    emit("muted", "Konuşma yetkin kaldırıldı. Dinleyici olarak bağlısın.")
                                }
                            }
                        }
                    }
                } catch(error:CancellationException) {
                    throw error
                } catch(error:Exception) {
                    Log.w("VOXLIVEVoice","Voice connection failed: "+error.javaClass.simpleName)
                    if(currentGeneration==generation){
                        leave(true)
                        val failureMessage = when {
                            error.message?.contains("Voice token server HTTP 404") == true ->
                                "Ses servisi henüz Firebase'e yayımlanmadı (404)."
                            error.message?.contains("Voice token server HTTP 503") == true ->
                                "Ses sunucusu hazır değil (503). LiveKit kurulumunu kontrol et."
                            error.message?.contains("Voice token server HTTP 401") == true ->
                                "Ses için Google hesabın yeniden doğrulanmalı (401)."
                            error.message?.contains("Voice token server HTTP 403") == true ->
                                "Bu ses odasına girişine izin verilmedi (403)."
                            else -> "Ses bağlantısı kurulamadı. İnterneti ve sunucuyu kontrol et."
                        }
                        emit("error", failureMessage)
                    }
                }
            }
        }.addOnFailureListener { error ->
            if(currentGeneration==generation) {
                Log.w("VOXLIVEVoice","Firebase ID token failed: "+error.javaClass.simpleName)
                emit("error","Google oturumunu yenile ve tekrar dene.")
            }
        }
    }
    private var presenceJob: Job? = null

    fun refreshMediaAfterPolicyChange(roomId: String) {
        val host = runCatching { URL(BuildConfig.VOICE_TOKEN_ENDPOINT).host }.getOrNull() ?: return
        if (host.endsWith(".onrender.com")) loadPresence(JSONArray().put(roomId).toString())
    }

    fun loadPresence(idsJson: String) {
        if (idsJson.length > 160 || presenceJob?.isActive == true) return
        val endpoint = BuildConfig.VOICE_TOKEN_ENDPOINT
        if (!endpoint.startsWith("https://")) return
        val ids = try { JSONArray(idsJson) } catch (_: Exception) { return }
        if (ids.length() !in 1..5 ||
            (0 until ids.length()).any { !ids.optString(it).matches(Regex("[A-Za-z0-9]{20}")) }) return
        val account = FirebaseAuth.getInstance().currentUser ?: return
        presenceJob = scope.launch {
            val token = run {
                suspendCancellableCoroutine<String?> { continuation ->
                    account.getIdToken(false).addOnCompleteListener { result ->
                        if (continuation.isActive)
                            continuation.resumeWith(Result.success(if (result.isSuccessful) result.result.token else null))
                    }
                }
            } ?: return@launch
            try {
                val response = withContext(Dispatchers.IO) {
                    postVoiceRequest(endpoint, token,
                        JSONObject().put("action", "presence").put("roomIds", ids),
                        HttpURLConnection.HTTP_OK)
                }
                if (FirebaseAuth.getInstance().currentUser?.uid == account.uid)
                    emit("presence", JSONObject().put("uid", account.uid)
                        .put("rooms", response.getJSONObject("rooms")).toString())
            } catch (error: CancellationException) {
                throw error
            } catch (_: Exception) {
                if (FirebaseAuth.getInstance().currentUser?.uid == account.uid)
                    emit("presence", JSONObject().put("uid", account.uid)
                        .put("rooms", JSONObject()).toString())
            }
        }
    }

    private data class Credentials(val url:String,val token:String,val mediaMode:String)
    private fun fetchCredentials(endpoint:String,idToken:String,roomId:String):Credentials {
        val data = postVoiceRequest(endpoint, idToken, JSONObject().put("roomId", roomId),
            HttpURLConnection.HTTP_CREATED)
        val ws = data.optString("server_url")
        val token = data.optString("participant_token")
        if (!ws.startsWith("wss://") || token.length < 80)
            throw IllegalStateException("Invalid LiveKit response")
        return Credentials(ws, token, data.optString("media_mode","voice"))
    }

    fun community(raw: String, reply: java.util.function.Consumer<JSONObject>) {
        val account = FirebaseAuth.getInstance().currentUser ?: return
        if (raw.length > 1024) return
        val request = try { JSONObject(raw) } catch (_: Exception) { return }
        val endpoint = BuildConfig.VOICE_TOKEN_ENDPOINT
        if (!endpoint.startsWith("https://")) return
        account.getIdToken(false).addOnCompleteListener { task ->
            val token = if (task.isSuccessful) task.result.token else null
            if (token == null) {
                if (FirebaseAuth.getInstance().currentUser?.uid == account.uid)
                    reply.accept(JSONObject().put("message", "Oturum doğrulanamadı."))
                return@addOnCompleteListener
            }
            scope.launch {
                val result = try {
                    withContext(Dispatchers.IO) { postVoiceRequest(endpoint, token, request, HttpURLConnection.HTTP_OK, true) }
                } catch (error: CancellationException) {
                    throw error
                } catch (_: Exception) {
                    JSONObject().put("message", "İşlem tamamlanamadı. Bağlantıyı kontrol et.")
                }
                if (FirebaseAuth.getInstance().currentUser?.uid == account.uid) reply.accept(result)
            }
        }
    }

    private fun postVoiceRequest(endpoint: String, idToken: String, body: JSONObject, status: Int, community: Boolean = false): JSONObject {
        val url = URL(endpoint)
        val connection = url.openConnection() as HttpsURLConnection
        connection.requestMethod="POST"
        connection.connectTimeout=10000
        connection.readTimeout = if (url.host.endsWith(".onrender.com")) 75000 else 12000
        connection.instanceFollowRedirects=false
        connection.doOutput=true
        connection.setRequestProperty("Authorization","Bearer "+idToken)
        connection.setRequestProperty("X-VOXLIVE-Version",BuildConfig.VERSION_CODE.toString())
        connection.setRequestProperty("Content-Type","application/json")
        connection.setRequestProperty("Accept","application/json")
        try {
            connection.outputStream.use { it.write(body.toString().toByteArray(StandardCharsets.UTF_8)) }
            val success = connection.responseCode == status
            if (!success && !community)
                throw IllegalStateException("Voice token server HTTP "+connection.responseCode)
            val stream = if (success) connection.inputStream else connection.errorStream
                ?: return JSONObject().put("message", "İşlem tamamlanamadı.")
            val raw=stream.bufferedReader().use { reader ->
                val output=StringBuilder()
                val buffer=CharArray(1024)
                while(true) {
                    val size=reader.read(buffer)
                    if(size<0)break
                    output.append(buffer,0,size)
                    if(output.length > if (community) 16384 else 8192)throw IllegalStateException("Oversized response")
                }
                output.toString()
            }
            val result = JSONObject(raw)
            if (!success && result.optString("message").isBlank())
                result.put("message", "İşlem tamamlanamadı. Oturumu ve sunucu ayarlarını kontrol et.")
            return result
        } finally {connection.disconnect()}
    }
    fun setMicrophoneEnabled(enabled:Boolean) {
        val session=room
        if(!connected||session==null){
            emit("error","Önce ses kanalına bağlan.");return
        }
        if (microphoneJob?.isActive == true) return
        if (enabled && session.localParticipant.permissions?.canPublish == false) {
            emit("mic-error", "Konuşma yetkisi henüz etkin değil. Biraz sonra tekrar dene.")
            return
        }
        if (enabled && backgroundAudio && foreground) setBackgroundAudio(true)
        microphoneJob = scope.launch {
            try {
                val success=session.localParticipant.setMicrophoneEnabled(enabled)
                if (session !== room) return@launch
                if(success){
                    emit(if(enabled)"unmuted" else "muted",
                        if(enabled)"Mikrofon açık. Odadakiler seni duyabilir." else "Mikrofon kapalı.")
                    publishParticipants(session)
                }
                else emit("mic-error","Mikrofon değiştirilemedi.")
            } catch (error: CancellationException) {
                throw error
            } catch(error:Exception){
                if (session !== room) return@launch
                Log.w("VOXLIVEVoice","Microphone error: "+error.javaClass.simpleName)
                emit("mic-error","Mikrofon çalıştırılamadı. İzinleri kontrol et.")
            }
        }
    }
    fun leaveSeat() {
        val session = room ?: return
        if (!connected || microphoneJob?.isActive == true) return
        val local = session.localParticipant
        val track = local.getTrackPublication(Track.Source.MICROPHONE)?.track ?: return
        local.unpublishTrack(track)
        emit("muted", "Koltuktan kalktın. Dinleyici olarak bağlısın.")
        publishParticipants(session)
    }

    @JvmOverloads fun leave(silent:Boolean=false) {
        generation++
        microphoneJob?.cancel(); microphoneJob = null
        cameraJob?.cancel(); cameraJob = null
        stopBackgroundAudio()
        videoStrip?.render(null,emptyList())
        mediaMode = "voice"
        visibleVideo = false
        eventsJob?.cancel();eventsJob=null
        job?.cancel();job=null
        connected=false
        val old=room;room=null
        if(old!=null){try{old.disconnect()}catch(_:Exception){};try{old.release()}catch(_:Exception){}}
        if(!silent)emit("disconnected","Ses kanalından ayrıldın; mikrofon kapandı.")
    }
    fun close(){leave(true);scope.cancel()}
}
