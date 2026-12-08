package com.voxlive.app

import android.view.View
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import io.livekit.android.renderer.TextureViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.track.VideoTrack
import livekit.org.webrtc.RendererCommon

/** Render native LiveKit tracks; the WebView never receives frames or credentials. */
class RoomVideoStrip @JvmOverloads constructor(
    private val container: HorizontalScrollView,
    private val overlay: View? = null
) {
    private val row = LinearLayout(container.context).apply {
        orientation = LinearLayout.HORIZONTAL
        layoutParams = FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.MATCH_PARENT)
    }
    private val renderers = mutableMapOf<VideoTrack, TextureViewRenderer>()
    private var current: Room? = null
    private var fullScreen = false

    init {
        container.isFillViewport = true
        container.addView(row)
        container.visibility = View.GONE
    }

    fun render(room: Room?, tracks: List<Pair<VideoTrack, Boolean>>, portraitBroadcast: Boolean = false) {
        if (room !== current || portraitBroadcast != fullScreen) {
            clear()
            current = room
            fullScreen = portraitBroadcast
        }
        if (room == null) return
        val visible = tracks.take(if (fullScreen) 1 else 8)
        updateLayout(visible.isNotEmpty())
        val wanted = visible.map { it.first }.toSet()
        for ((track, renderer) in renderers.toMap()) {
            if (track !in wanted) {
                track.removeRenderer(renderer)
                row.removeView(renderer)
                renderer.release()
                renderers.remove(track)
            }
        }
        for ((track, local) in visible) {
            if (track in renderers) continue
            val renderer = TextureViewRenderer(container.context)
            room.initVideoRenderer(renderer)
            renderer.setMirror(local)
            if (fullScreen) renderer.setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL)
            val density = container.resources.displayMetrics.density
            val width = if (fullScreen) {
                container.width.takeIf { it > 0 } ?: container.resources.displayMetrics.widthPixels
            } else (170 * density).toInt()
            row.addView(renderer, LinearLayout.LayoutParams(width, -1))
            track.addRenderer(renderer)
            renderers[track] = renderer
        }
    }

    private fun clear() {
        for ((track, renderer) in renderers) {
            track.removeRenderer(renderer)
            row.removeView(renderer)
            renderer.release()
        }
        renderers.clear()
        updateLayout(false)
    }

    private fun updateLayout(hasVideo: Boolean) {
        container.visibility = if (hasVideo) View.VISIBLE else View.GONE
        val overlay = overlay ?: return
        val stripHeight = (136 * container.resources.displayMetrics.density).toInt()
        val topMargin = if (hasVideo && !fullScreen) stripHeight else 0
        val videoParams = container.layoutParams as FrameLayout.LayoutParams
        val height = if (fullScreen) FrameLayout.LayoutParams.MATCH_PARENT else stripHeight
        if (videoParams.height != height) {
            videoParams.height = height
            container.layoutParams = videoParams
        }
        val overlayParams = overlay.layoutParams as FrameLayout.LayoutParams
        if (overlayParams.topMargin != topMargin) {
            overlayParams.topMargin = topMargin
            overlay.layoutParams = overlayParams
        }
    }
}
