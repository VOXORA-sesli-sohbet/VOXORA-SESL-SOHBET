package com.voxlive.app

import android.view.View
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import io.livekit.android.renderer.TextureViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.track.VideoTrack

/** Render native LiveKit tracks; the WebView never receives frames or credentials. */
class RoomVideoStrip(private val container: HorizontalScrollView) {
    private val row = LinearLayout(container.context)
    private val renderers = mutableMapOf<VideoTrack, TextureViewRenderer>()
    private var current: Room? = null

    init {
        container.addView(row)
        container.visibility = View.GONE
    }

    fun render(room: Room?, tracks: List<Pair<VideoTrack, Boolean>>) {
        if (room !== current) {
            clear()
            current = room
        }
        if (room == null) return
        val visible = tracks.take(8)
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
            val density = container.resources.displayMetrics.density
            row.addView(renderer, LinearLayout.LayoutParams((170 * density).toInt(), -1))
            track.addRenderer(renderer)
            renderers[track] = renderer
        }
        container.visibility = if (renderers.isEmpty()) View.GONE else View.VISIBLE
    }

    private fun clear() {
        for ((track, renderer) in renderers) {
            track.removeRenderer(renderer)
            row.removeView(renderer)
            renderer.release()
        }
        renderers.clear()
        container.visibility = View.GONE
    }
}
