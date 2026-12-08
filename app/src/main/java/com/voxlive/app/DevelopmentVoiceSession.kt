package com.voxlive.app

import android.app.Activity
import android.util.Log
import io.livekit.android.LiveKit
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoTrack

/** Debug-only check using an operator-issued, room-scoped token. */
class DevelopmentVoiceSession(
    private val activity: Activity,
    private val listener: Listener
) {
    fun interface Listener { fun onVoiceState(state: String, message: String) }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var room: Room? = null
    private var connectJob: Job? = null
    private var eventJob: Job? = null
    private var generation = 0
    private var connected = false
    var videoStrip: RoomVideoStrip? = null

    private fun emit(state: String, message: String) = activity.runOnUiThread {
        listener.onVoiceState(state, message)
    }

    fun join(serverUrl: String, participantToken: String) {
        leave(true)
        if (!BuildConfig.DEBUG) {
            emit("error", "Deneme ses servisi yalnızca debug sürümünde kullanılabilir.")
            return
        }
        val uri = try { java.net.URI(serverUrl) } catch (_: Exception) { null }
        if (uri?.scheme != "wss" || uri.host == null || uri.userInfo != null ||
            uri.rawQuery != null || uri.rawFragment != null ||
            !participantToken.matches(Regex("[A-Za-z0-9_.-]{80,8192}"))) {
            emit("error", "WSS sunucu adresini ve kısa ömürlü katılımcı tokenini kontrol et.")
            return
        }
        val currentGeneration = generation
        emit("connecting", "LiveKit deneme odasına bağlanılıyor…")
        connectJob = scope.launch {
            try {
                if (currentGeneration != generation) return@launch
                val activeRoom = LiveKit.create(activity.applicationContext)
                room = activeRoom
                activeRoom.connect(serverUrl, participantToken)
                if (currentGeneration != generation) return@launch
                activeRoom.localParticipant.setMicrophoneEnabled(false)
                connected = true
                emit("connected", "Bağlandı. Mikrofon kapalı; konuşmak için açıkça aç.")
                emitParticipants(activeRoom)
                eventJob = scope.launch {
                    activeRoom.events.collect { event: RoomEvent ->
                        if (currentGeneration != generation) return@collect
                        if (event is RoomEvent.Disconnected) {
                            leave(true)
                            emit("disconnected", "Bağlantı kesildi.")
                        } else if (
                            event is RoomEvent.ParticipantConnected ||
                            event is RoomEvent.ParticipantDisconnected ||
                            event is RoomEvent.TrackMuted ||
                            event is RoomEvent.TrackUnmuted ||
                            event is RoomEvent.ActiveSpeakersChanged ||
                            event is RoomEvent.TrackSubscribed || event is RoomEvent.TrackUnsubscribed
                        ) {
                            emitParticipants(activeRoom)
                            renderVideo(activeRoom)
                        }
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("VOXLIVEDevVoice", "Development audio failed: ${e.javaClass.simpleName}")
                if (currentGeneration == generation) {
                    leave(true)
                    emit("error", "Deneme bağlantısı kurulamadı. WSS adresini, TLS ve token süresini kontrol et.")
                }
            }
        }
    }

    private fun renderVideo(activeRoom: Room) {
        val participants = listOf(activeRoom.localParticipant) + activeRoom.remoteParticipants.values
        val tracks = participants.mapNotNull { participant ->
            val publication = participant.getTrackPublication(Track.Source.CAMERA)
            val track = publication?.track as? VideoTrack ?: return@mapNotNull null
            if (publication.muted) null else track to (participant === activeRoom.localParticipant)
        }
        videoStrip?.render(activeRoom, tracks)
    }

    fun setCameraEnabled(enabled: Boolean) {
        val activeRoom = room ?: return
        if (!connected) return
        scope.launch {
            try {
                if (activeRoom.localParticipant.setCameraEnabled(enabled) && room === activeRoom) {
                    emit(if (enabled) "camera-on" else "camera-off",
                        if (enabled) "Kamera açık." else "Kamera kapalı.")
                    renderVideo(activeRoom)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                emit("mic-error", "Kamera değiştirilemedi.")
            }
        }
    }

    private fun emitParticipants(activeRoom: Room) {
        val count = 1 + activeRoom.remoteParticipants.size
        emit("participants", "Odada $count katılımcı var (sen dahil).")
    }

    fun setMicrophoneEnabled(enabled: Boolean) {
        val activeRoom = room
        if (!connected || activeRoom == null) {
            emit("mic-error", "Önce deneme odasına bağlan.")
            return
        }
        scope.launch {
            try {
                if (activeRoom.localParticipant.setMicrophoneEnabled(enabled)) {
                    emit(if (enabled) "unmuted" else "muted",
                        if (enabled) "Mikrofon açık. Diğer cihaz seni duyabilir." else "Mikrofon kapalı.")
                } else {
                    emit("mic-error", "Mikrofon değiştirilemedi.")
                }
            } catch (e: Exception) {
                Log.w("VOXLIVEDevVoice", "Microphone failed: ${e.javaClass.simpleName}")
                emit("mic-error", "Mikrofon açılamadı. İzinleri kontrol et.")
            }
        }
    }

    @JvmOverloads
    fun leave(silent: Boolean = false) {
        generation++
        eventJob?.cancel(); eventJob = null
        connectJob?.cancel(); connectJob = null
        connected = false
        videoStrip?.render(null,emptyList())
        val old = room; room = null
        if (old != null) {
            try { old.disconnect() } catch (_: Exception) { }
            try { old.release() } catch (_: Exception) { }
        }
        if (!silent) emit("disconnected", "Deneme odasından ayrıldın; mikrofon kapandı.")
    }

    fun close() { leave(true); scope.cancel() }
}
