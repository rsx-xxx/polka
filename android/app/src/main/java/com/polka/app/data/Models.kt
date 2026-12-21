package com.polka.app.data

import com.polka.app.BuildConfig
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

data class PolkaUser(
    val id: Int,
    val username: String,
    val displayName: String,
    val avatarColor: String,
    val avatarUrl: String?,
    val telegramLinked: Boolean,
)

data class ShelfSummary(
    val id: Int,
    val username: String,
    val displayName: String,
    val avatarColor: String,
    val avatarUrl: String?,
    val gameCount: Int,
)

data class SleeveSpec(
    val widthMm: Double,
    val heightMm: Double,
    val count: Int,
    val note: String? = null,
) {
    fun formatSize(): String {
        val w = if (widthMm % 1.0 == 0.0) widthMm.toInt().toString() else "%.1f".format(widthMm)
        val h = if (heightMm % 1.0 == 0.0) heightMm.toInt().toString() else "%.1f".format(heightMm)
        return "${w}×${h} mm"
    }

    fun standardLabel(): String? {
        val minD = min(widthMm, heightMm)
        val maxD = max(widthMm, heightMm)
        val standards = listOf(
            Triple(63.5, 88.0, "Standard CCG"),
            Triple(56.0, 87.0, "Standard USA"),
            Triple(59.0, 92.0, "Standard Euro"),
            Triple(45.0, 68.0, "Mini Euro"),
            Triple(41.0, 63.0, "Mini USA"),
            Triple(57.5, 89.0, "Chimera"),
            Triple(70.0, 120.0, "Tarot"),
            Triple(80.0, 120.0, "Dixit / Large"),
            Triple(65.0, 100.0, "7 Wonders"),
            Triple(54.0, 80.0, "Catan"),
        )
        return standards.firstOrNull { (w, h, _) ->
            abs(minD - w) <= 1.6 && abs(maxD - h) <= 1.6
        }?.third
    }
}

data class RulebookItem(
    val id: Int,
    val language: String,
    val category: String,
    val title: String,
    val urlOrPath: String?,
    val type: String,
    val content: String?,
)

data class ExpansionItem(
    val id: Int,
    val titleEn: String,
    val titleRu: String?,
    val coverUrl: String?,
    val yearPublished: Int?,
    val minPlayers: Int,
    val maxPlayers: Int,
    val playTimeMin: Int,
    val weight: Double,
    val isOwned: Boolean,
    val bggId: Int?,
    val sleeves: List<SleeveSpec>,
    val rulebooks: List<RulebookItem>,
) {
    fun displayTitle(): String = titleRu?.takeIf { it.isNotBlank() } ?: titleEn
}

data class GameItem(
    val id: Int,
    val slug: String,
    val bggId: Int?,
    val titleEn: String,
    val titleRu: String?,
    val taglineEn: String?,
    val taglineRu: String?,
    val descEn: String?,
    val descRu: String?,
    val coverUrl: String?,
    val yearPublished: Int?,
    val minPlayers: Int,
    val maxPlayers: Int,
    val playTimeMin: Int,
    val weight: Double,
    val bggRating: Double?,
    val mechanics: List<String>,
    val playCount: Int,
    val likesCount: Int,
    val likedByMe: Boolean,
    val isOwned: Boolean,
    val isWishlisted: Boolean,
    val hostNotesEn: String?,
    val hostNotesRu: String?,
    val sleeves: List<SleeveSpec>,
    val expansions: List<ExpansionItem>,
    val rulebooks: List<RulebookItem>,
) {
    fun displayTitle(): String = titleRu?.takeIf { it.isNotBlank() } ?: titleEn
    fun displayTagline(): String? = taglineRu?.takeIf { it.isNotBlank() } ?: taglineEn?.takeIf { it.isNotBlank() }
    fun displayDesc(): String? = descRu?.takeIf { it.isNotBlank() } ?: descEn?.takeIf { it.isNotBlank() }
    fun displayNotes(): String? = hostNotesRu?.takeIf { it.isNotBlank() } ?: hostNotesEn?.takeIf { it.isNotBlank() }
}

data class EventItem(
    val id: Int,
    val slug: String,
    val title: String,
    val scheduledAt: String,
    val targetPlayers: Int,
    val invitedPlayers: List<String>,
    val notes: String?,
    val rsvpCount: Int,
)

data class ShelfPayload(
    val viewer: PolkaUser?,
    val owner: PolkaUser,
    val shelves: List<ShelfSummary>,
    val games: List<GameItem>,
    val wishlist: List<GameItem>,
    val events: List<EventItem>,
)

data class ReleaseInfo(
    val tag: String,
    val version: String,
    val apkUrl: String?,
    val htmlUrl: String,
)

fun resolvePolkaUrl(raw: String?): String? {
    if (raw.isNullOrBlank()) return null
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw
    val base = BuildConfig.POLKA_APP_URL.trimEnd('/')
    return if (raw.startsWith("/")) "$base$raw" else "$base/$raw"
}

fun aggregateSleeves(lists: List<List<SleeveSpec>>): List<SleeveSpec> {
    val map = LinkedHashMap<String, SleeveSpec>()
    for (list in lists) {
        for (s in list) {
            if (s.widthMm <= 0 || s.heightMm <= 0 || s.count <= 0) continue
            val w = min(s.widthMm, s.heightMm)
            val h = max(s.widthMm, s.heightMm)
            val key = "${w}x${h}"
            val prev = map[key]
            map[key] = if (prev != null) prev.copy(count = prev.count + s.count) else SleeveSpec(w, h, s.count)
        }
    }
    return map.values.sortedByDescending { it.count }
}

object PolkaJsonParser {
    fun parseShelfPayload(raw: String): ShelfPayload {
        val root = JSONObject(raw)
        val viewer = root.optJSONObject("viewer")?.let { parseUser(it) }
        val owner = parseUser(root.getJSONObject("owner"))
        val shelves = parseArray(root.optJSONArray("shelves")) { parseShelfSummary(it) }
        val games = parseArray(root.optJSONArray("games")) { parseGame(it) }
        val wishlist = parseArray(root.optJSONArray("wishlist")) { parseGame(it) }
        val events = parseArray(root.optJSONArray("events")) { parseEvent(it) }
        return ShelfPayload(viewer, owner, shelves, games, wishlist, events)
    }

    fun parseUser(obj: JSONObject): PolkaUser = PolkaUser(
        id = obj.optInt("id"),
        username = obj.optString("username", ""),
        displayName = obj.optString("displayName", obj.optString("username", "")),
        avatarColor = obj.optString("avatarColor", "#E5A94C"),
        avatarUrl = resolvePolkaUrl(obj.optString("avatarUrl", "").ifBlank { null }),
        telegramLinked = obj.optBoolean("telegramLinked", false),
    )

    private fun parseShelfSummary(obj: JSONObject): ShelfSummary = ShelfSummary(
        id = obj.optInt("id"),
        username = obj.optString("username", ""),
        displayName = obj.optString("displayName", obj.optString("username", "")),
        avatarColor = obj.optString("avatarColor", "#E5A94C"),
        avatarUrl = resolvePolkaUrl(obj.optString("avatarUrl", "").ifBlank { null }),
        gameCount = obj.optInt("gameCount", 0),
    )

    fun parseSleeves(arr: JSONArray?): List<SleeveSpec> = parseArray(arr) { obj ->
        SleeveSpec(
            widthMm = obj.optDouble("widthMm", 0.0),
            heightMm = obj.optDouble("heightMm", 0.0),
            count = obj.optInt("count", 0),
            note = obj.optString("note", "").ifBlank { null },
        )
    }.filter { it.widthMm > 0 && it.heightMm > 0 && it.count > 0 }

    private fun parseRulebook(obj: JSONObject): RulebookItem = RulebookItem(
        id = obj.optInt("id"),
        language = obj.optString("language", "en"),
        category = obj.optString("category", "base"),
        title = obj.optString("title", "Rules"),
        urlOrPath = resolvePolkaUrl(obj.optString("urlOrPath", "").ifBlank { null }),
        type = obj.optString("type", "pdf"),
        content = obj.optString("content", "").ifBlank { null },
    )

    private fun parseExpansion(obj: JSONObject): ExpansionItem = ExpansionItem(
        id = obj.optInt("id"),
        titleEn = obj.optString("titleEn", ""),
        titleRu = obj.optString("titleRu", "").ifBlank { null },
        coverUrl = resolvePolkaUrl(obj.optString("coverUrl", "").ifBlank { null }),
        yearPublished = if (obj.isNull("yearPublished")) null else obj.optInt("yearPublished"),
        minPlayers = obj.optInt("minPlayers", 1),
        maxPlayers = obj.optInt("maxPlayers", 4),
        playTimeMin = obj.optInt("playTimeMin", 60),
        weight = obj.optDouble("weight", 0.0),
        isOwned = obj.optBoolean("isOwned", true),
        bggId = if (obj.isNull("bggId")) null else obj.optInt("bggId"),
        sleeves = parseSleeves(obj.optJSONArray("sleeves")),
        rulebooks = parseArray(obj.optJSONArray("rulebooks")) { parseRulebook(it) },
    )

    private fun parseGame(obj: JSONObject): GameItem = GameItem(
        id = obj.optInt("id"),
        slug = obj.optString("slug", ""),
        bggId = if (obj.isNull("bggId")) null else obj.optInt("bggId"),
        titleEn = obj.optString("titleEn", ""),
        titleRu = obj.optString("titleRu", "").ifBlank { null },
        taglineEn = obj.optString("taglineEn", "").ifBlank { null },
        taglineRu = obj.optString("taglineRu", "").ifBlank { null },
        descEn = obj.optString("descEn", "").ifBlank { null },
        descRu = obj.optString("descRu", "").ifBlank { null },
        coverUrl = resolvePolkaUrl(obj.optString("coverUrl", "").ifBlank { null }),
        yearPublished = if (obj.isNull("yearPublished")) null else obj.optInt("yearPublished"),
        minPlayers = obj.optInt("minPlayers", 1),
        maxPlayers = obj.optInt("maxPlayers", 4),
        playTimeMin = obj.optInt("playTimeMin", 60),
        weight = obj.optDouble("weight", 0.0),
        bggRating = if (obj.isNull("bggRating")) null else obj.optDouble("bggRating"),
        mechanics = parseStringArray(obj.optJSONArray("mechanics")),
        playCount = obj.optInt("playCount", 0),
        likesCount = obj.optInt("likesCount", 0),
        likedByMe = obj.optBoolean("likedByMe", false),
        isOwned = obj.optBoolean("isOwned", true),
        isWishlisted = obj.optBoolean("isWishlisted", false),
        hostNotesEn = obj.optString("hostNotesEn", "").ifBlank { null },
        hostNotesRu = obj.optString("hostNotesRu", "").ifBlank { null },
        sleeves = parseSleeves(obj.optJSONArray("sleeves")),
        expansions = parseArray(obj.optJSONArray("expansions")) { parseExpansion(it) },
        rulebooks = parseArray(obj.optJSONArray("rulebooks")) { parseRulebook(it) },
    )

    private fun parseEvent(obj: JSONObject): EventItem {
        val rsvps = obj.optJSONArray("rsvps")
        return EventItem(
            id = obj.optInt("id"),
            slug = obj.optString("slug", ""),
            title = obj.optString("title", "Game Night"),
            scheduledAt = obj.optString("scheduledAt", ""),
            targetPlayers = obj.optInt("targetPlayers", 4),
            invitedPlayers = parseStringArray(obj.optJSONArray("invitedPlayers")),
            notes = obj.optString("notes", "").ifBlank { null },
            rsvpCount = rsvps?.length() ?: 0,
        )
    }

    private fun <T> parseArray(arr: JSONArray?, mapper: (JSONObject) -> T): List<T> {
        if (arr == null) return emptyList()
        val out = ArrayList<T>(arr.length())
        for (i in 0 until arr.length()) {
            arr.optJSONObject(i)?.let { out.add(mapper(it)) }
        }
        return out
    }

    private fun parseStringArray(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val s = arr.optString(i, "")
            if (s.isNotBlank()) out.add(s)
        }
        return out
    }
}
