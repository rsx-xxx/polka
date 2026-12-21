package com.polka.app.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class LocalGame(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val minPlayers: Int? = null,
    val maxPlayers: Int? = null,
    val playingTime: Int? = null,
    val category: String = "",
    val playCount: Int = 0,
    val notes: String = "",
)

class LocalShelfStore(context: Context) {
    private val prefs = context.getSharedPreferences("polka_local_shelf", Context.MODE_PRIVATE)
    private val key = "games_json"

    fun load(): List<LocalGame> {
        val raw = prefs.getString(key, null) ?: return emptyList()
        return runCatching { parseJsonArray(JSONArray(raw)) }.getOrDefault(emptyList())
    }

    private fun save(games: List<LocalGame>) {
        val arr = JSONArray()
        for (g in games) {
            arr.put(
                JSONObject().apply {
                    put("id", g.id)
                    put("title", g.title)
                    if (g.minPlayers != null) put("minPlayers", g.minPlayers)
                    if (g.maxPlayers != null) put("maxPlayers", g.maxPlayers)
                    if (g.playingTime != null) put("playingTime", g.playingTime)
                    put("category", g.category)
                    put("playCount", g.playCount)
                    put("notes", g.notes)
                }
            )
        }
        prefs.edit().putString(key, arr.toString()).apply()
    }

    fun addGame(
        title: String,
        minPlayers: Int? = null,
        maxPlayers: Int? = null,
        playingTime: Int? = null,
        category: String = "",
        notes: String = "",
    ): List<LocalGame> {
        val trimmed = title.trim()
        if (trimmed.isEmpty()) return load()
        val next = listOf(
            LocalGame(
                title = trimmed,
                minPlayers = minPlayers,
                maxPlayers = maxPlayers,
                playingTime = playingTime,
                category = category.trim(),
                notes = notes.trim(),
            )
        ) + load()
        save(next)
        return next
    }

    fun incrementPlay(id: String): List<LocalGame> {
        val next = load().map { if (it.id == id) it.copy(playCount = it.playCount + 1) else it }
        save(next)
        return next
    }

    fun deleteGame(id: String): List<LocalGame> {
        val next = load().filterNot { it.id == id }
        save(next)
        return next
    }

    fun exportText(): String {
        val games = load()
        if (games.isEmpty()) return "My Polka Shelf (empty)"
        return buildString {
            appendLine("My Polka Shelf (${games.size} games):")
            appendLine()
            games.forEachIndexed { idx, g ->
                append("${idx + 1}. ${g.title}")
                val meta = buildList {
                    if (g.minPlayers != null && g.maxPlayers != null) {
                        add(if (g.minPlayers == g.maxPlayers) "${g.minPlayers}p" else "${g.minPlayers}-${g.maxPlayers}p")
                    }
                    if (g.playingTime != null) add("${g.playingTime}m")
                    if (g.playCount > 0) add("${g.playCount} plays")
                }
                if (meta.isNotEmpty()) append(" (${meta.joinToString(" · ")})")
                appendLine()
            }
        }.trim()
    }

    fun exportJson(): String {
        val arr = JSONArray()
        for (g in load()) {
            arr.put(
                JSONObject().apply {
                    put("title", g.title)
                    if (g.minPlayers != null) put("minPlayers", g.minPlayers)
                    if (g.maxPlayers != null) put("maxPlayers", g.maxPlayers)
                    if (g.playingTime != null) put("playingTime", g.playingTime)
                    if (g.category.isNotBlank()) put("category", g.category)
                    put("playCount", g.playCount)
                    if (g.notes.isNotBlank()) put("notes", g.notes)
                }
            )
        }
        return JSONObject().apply {
            put("format", "polka-local-shelf-v1")
            put("games", arr)
        }.toString(2)
    }

    fun importJson(raw: String): Result<Int> = runCatching {
        val trimmed = raw.trim()
        val arr = if (trimmed.startsWith("[")) {
            JSONArray(trimmed)
        } else {
            JSONObject(trimmed).getJSONArray("games")
        }
        val incoming = parseJsonArray(arr)
        val existing = load()
        val existingTitles = existing.map { it.title.lowercase() }.toMutableSet()
        val merged = existing.toMutableList()
        var added = 0
        for (g in incoming) {
            if (g.title.isNotBlank() && existingTitles.add(g.title.lowercase())) {
                merged.add(g.copy(id = UUID.randomUUID().toString()))
                added++
            }
        }
        save(merged)
        added
    }

    private fun parseJsonArray(arr: JSONArray): List<LocalGame> {
        val out = mutableListOf<LocalGame>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val title = o.optString("title", "").trim()
            if (title.isEmpty()) continue
            out.add(
                LocalGame(
                    id = o.optString("id").ifBlank { UUID.randomUUID().toString() },
                    title = title,
                    minPlayers = if (o.has("minPlayers") && !o.isNull("minPlayers")) o.optInt("minPlayers") else null,
                    maxPlayers = if (o.has("maxPlayers") && !o.isNull("maxPlayers")) o.optInt("maxPlayers") else null,
                    playingTime = if (o.has("playingTime") && !o.isNull("playingTime")) o.optInt("playingTime") else null,
                    category = o.optString("category", ""),
                    playCount = o.optInt("playCount", 0),
                    notes = o.optString("notes", ""),
                )
            )
        }
        return out
    }
}
