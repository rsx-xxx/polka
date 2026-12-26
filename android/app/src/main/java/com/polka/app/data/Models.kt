package com.polka.app.data

import com.polka.app.BuildConfig
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Safe nullable string extractor for Android's org.json.JSONObject.
 * Unlike optString(key, ""), which returns literal "null" when a JSON field is null,
 * this always returns Kotlin null for missing, null, blank, or literal "null" values.
 */
fun JSONObject.optStringOrNull(key: String): String? {
    if (!has(key) || isNull(key)) return null
    val raw = opt(key)?.toString()?.trim() ?: return null
    if (raw.isEmpty() || raw.equals("null", ignoreCase = true)) return null
    return raw
}

data class PolkaUser(
    val id: Int,
    val username: String,
    val displayName: String,
    val avatarColor: String,
    val avatarUrl: String?,
    val telegramLinked: Boolean,
    val bggUsername: String?,
    val notifyTelegramComments: Boolean,
    val hideOtherComments: Boolean,
)

data class ShelfSummary(
    val id: Int,
    val username: String,
    val displayName: String,
    val avatarColor: String,
    val avatarUrl: String?,
    val gameCount: Int,
)

data class ExternalLinkItem(
    val label: String,
    val url: String,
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

fun cleanGameTitle(raw: String?): String {
    val original = raw?.trim().orEmpty()
    if (original.isEmpty()) return ""
    var s = original
        .replace(
            Regex("""^(?:настольно-ролевая\s+игра|настольная\s+игра|карточная\s+игра|ролевая\s+игра|the\s+board\s+game|board\s+game|the\s+card\s+game|card\s+game|tabletop\s+game|tabletop|dice\s+game)\s*[:—–-]*\s*""", RegexOption.IGNORE_CASE),
            ""
        )
        .replace(
            Regex("""\s*(?:[:—–-]\s*|\(\s*)?(?:настольно-ролевая\s+игра|настольная\s+игра|карточная\s+игра|ролевая\s+игра|the\s+board\s+game|board\s+game|the\s+card\s+game|card\s+game|tabletop\s+game|tabletop|dice\s+game)\s*\)?$""", RegexOption.IGNORE_CASE),
            ""
        )
        .trim()
    if ((s.startsWith("«") && s.endsWith("»")) ||
        (s.startsWith("\"") && s.endsWith("\"")) ||
        (s.startsWith("'") && s.endsWith("'"))
    ) {
        s = s.substring(1, s.length - 1).trim()
    }
    return s.ifEmpty { original }
}

data class RulebookItem(
    val id: Int,
    val language: String,
    val category: String,
    val title: String,
    val urlOrPath: String?,
    val type: String,
    val content: String?,
) {
    fun effectiveLanguage(): String {
        val hasCyrillic = Regex("[а-яёА-ЯЁ]").containsMatchIn(title) ||
            (content != null && Regex("[а-яёА-ЯЁ]").containsMatchIn(content))
        val explicitlyEn = Regex("""\b(?:english|en|how to play|official rulebook|rulebook|rules of play|player aid|cheat sheet)\b""", RegexOption.IGNORE_CASE).containsMatchIn(title) ||
            (urlOrPath != null && Regex("""(?:[_-](?:en|eng)\b|\.en\.pdf)""", RegexOption.IGNORE_CASE).containsMatchIn(urlOrPath))
        if (explicitlyEn && !Regex("[а-яёА-ЯЁ]{3,}").containsMatchIn(title)) return "en"
        if (!hasCyrillic && Regex("[a-zA-Z]{3,}").containsMatchIn(title)) return "en"
        return if (language.equals("ru", ignoreCase = true)) "ru" else "en"
    }
}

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
    fun displayTitle(): String =
        cleanGameTitle(titleEn).takeIf { it.isNotBlank() && it != "Untitled" }
            ?: cleanGameTitle(titleRu).takeIf { it.isNotBlank() }
            ?: "Untitled"
}

data class FriendGameStatus(
    val userId: Int,
    val username: String,
    val displayName: String,
    val avatarUrl: String?,
    val avatarColor: String,
    val status: String, // "owns" | "wishlist"
)

data class GameItem(
    val id: Int,
    val ownerId: Int,
    val slug: String,
    val bggId: Int?,
    val teseraAlias: String?,
    val telegramUrl: String?,
    val externalLinks: List<ExternalLinkItem>,
    val titleEn: String,
    val titleRu: String?,
    val taglineEn: String?,
    val taglineRu: String?,
    val descEn: String?,
    val descRu: String?,
    val coverUrl: String?,
    val galleryUrls: List<String>,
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
    /** An expansion linked to its base game */
    val isExpansion: Boolean,
    val hostNotesEn: String?,
    val hostNotesRu: String?,
    val sleeves: List<SleeveSpec>,
    val expansions: List<ExpansionItem>,
    val rulebooks: List<RulebookItem>,
    val friendsStatus: List<FriendGameStatus> = emptyList(),
    val likedByUsernames: List<String> = emptyList(),
    val bestPlayers: List<Int> = emptyList(),
) {
    fun displayTitle(): String =
        cleanGameTitle(titleEn).takeIf { it.isNotBlank() && it != "Untitled" }
            ?: cleanGameTitle(titleRu).takeIf { it.isNotBlank() }
            ?: "Untitled"
    fun displayTagline(): String? = taglineRu ?: taglineEn
    fun displayDesc(): String? = descRu ?: descEn
    fun displayNotes(): String? = hostNotesRu ?: hostNotesEn
}

data class LikeState(val liked: Boolean, val count: Int, val usernames: List<String>)

data class EventRsvpItem(
    val id: Int,
    val guestName: String,
    val status: String,
)

/** Someone the host can add in one tap; the server only sends this list to the host. */
data class NightCandidate(
    val key: String,
    val name: String,
)

data class NightTable(
    val rsvps: List<EventRsvpItem>,
    val candidates: List<NightCandidate>,
    val telegramUrl: String?,
)

data class EventVoteItem(
    val gameId: Int,
    val guestName: String,
)

data class EventItem(
    val id: Int,
    val ownerId: Int,
    val slug: String,
    val title: String,
    val scheduledAt: String,
    val endsAt: String? = null,
    val maxDurationMin: Int? = null,
    val status: String = "open",
    val targetPlayers: Int,
    val invitedPlayers: List<String>,
    val gameIds: List<Int>,
    val notes: String?,
    val rsvps: List<EventRsvpItem>,
    val votes: List<EventVoteItem>,
    val rsvpCount: Int,
)

data class CommentItem(
    val id: Int,
    val authorId: Int,
    val authorUsername: String,
    val authorDisplayName: String,
    val authorAvatarUrl: String? = null,
    val authorAvatarColor: String = "#E5A94C",
    val replyToCommentId: Int? = null,
    val body: String,
    val createdAt: String,
)

data class NotificationItem(
    val id: String,
    val type: String, // "comment" | "reply" | "like"
    val actorUsername: String,
    val actorDisplayName: String,
    val actorAvatarUrl: String?,
    val actorAvatarColor: String,
    val gameId: Int?,
    val gameTitle: String,
    val gameCoverUrl: String?,
    val body: String?,
    val createdAt: String,
)

data class SearchCandidate(
    val source: String,
    val bggId: Int?,
    val teseraId: Int?,
    val teseraAlias: String?,
    val titleEn: String,
    val titleRu: String?,
    val yearPublished: Int?,
    val coverUrl: String?,
    val isExpansion: Boolean,
    val alreadyOnShelf: Boolean,
    val alreadyWishlisted: Boolean,
) {
    val key: String get() = "$source-$bggId-$teseraAlias-$titleEn"

    fun displayTitle(): String =
        cleanGameTitle(titleEn).takeIf { it.isNotBlank() && it != "Untitled" }
            ?: cleanGameTitle(titleRu).takeIf { it.isNotBlank() }
            ?: "Untitled"
}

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

/** Address of the server the app is connected to; the build-time URL is only a fallback. */
object PolkaServer {
    @Volatile
    private var connectedUrl: String = ""

    val baseUrl: String
        get() = connectedUrl.ifBlank { currentAddress(BuildConfig.POLKA_APP_URL) }

    fun setConnectedUrl(url: String) {
        connectedUrl = currentAddress(url)
    }

    fun currentAddress(url: String): String = url.trim().trimEnd('/')
}

/** Smaller variant of a proxied cover, for list rows and icons. */
fun coverThumb(url: String?): String? =
    if (url != null && "/api/img?" in url) url.replace("&s=card", "&s=thumb") else url

fun resolvePolkaUrl(raw: String?): String? {
    if (raw.isNullOrBlank() || raw.equals("null", ignoreCase = true)) return null
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw
    val base = PolkaServer.baseUrl
    return if (raw.startsWith("/")) "$base$raw" else "$base/$raw"
}

fun computeEffectivePlayers(
    baseMin: Int,
    baseMax: Int,
    expansions: List<ExpansionItem>,
): Triple<Int, Int, Boolean> {
    var minP = baseMin
    var extraMax = 0
    for (e in expansions) {
        if (e.minPlayers > 0 && e.minPlayers < minP) {
            minP = e.minPlayers
        }
        if (e.maxPlayers > baseMax) {
            extraMax += (e.maxPlayers - baseMax)
        }
    }
    val maxP = baseMax + extraMax
    return Triple(minP, maxP, maxP > baseMax || minP < baseMin)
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
        val viewer = if (!root.isNull("viewer")) root.optJSONObject("viewer")?.let { parseUser(it) } else null
        val owner = parseUser(root.getJSONObject("owner"))
        val shelves = parseArray(root.optJSONArray("shelves")) { parseShelfSummary(it) }
        val games = parseArray(root.optJSONArray("games")) { parseGame(it) }
        val wishlist = parseArray(root.optJSONArray("wishlist")) { parseGame(it) }
        val events = parseArray(root.optJSONArray("events")) { parseEvent(it) }
        return ShelfPayload(viewer, owner, shelves, games, wishlist, events)
    }

    fun parseUser(obj: JSONObject): PolkaUser {
        val uname = obj.optStringOrNull("username") ?: ""
        return PolkaUser(
            id = obj.optInt("id"),
            username = uname,
            displayName = obj.optStringOrNull("displayName") ?: uname,
            avatarColor = obj.optStringOrNull("avatarColor") ?: "#E5A94C",
            avatarUrl = resolvePolkaUrl(obj.optStringOrNull("avatarUrl")),
            telegramLinked = obj.optBoolean("telegramLinked", false),
            bggUsername = obj.optStringOrNull("bggUsername"),
            notifyTelegramComments = obj.optBoolean("notifyTelegramComments", false),
            hideOtherComments = obj.optBoolean("hideOtherComments", false),
        )
    }

    private fun parseShelfSummary(obj: JSONObject): ShelfSummary {
        val uname = obj.optStringOrNull("username") ?: ""
        return ShelfSummary(
            id = obj.optInt("id"),
            username = uname,
            displayName = obj.optStringOrNull("displayName") ?: uname,
            avatarColor = obj.optStringOrNull("avatarColor") ?: "#E5A94C",
            avatarUrl = resolvePolkaUrl(obj.optStringOrNull("avatarUrl")),
            gameCount = obj.optInt("gameCount", 0),
        )
    }

    fun parseSleeves(arr: JSONArray?): List<SleeveSpec> = parseArray(arr) { obj ->
        SleeveSpec(
            widthMm = obj.optDouble("widthMm", 0.0),
            heightMm = obj.optDouble("heightMm", 0.0),
            count = obj.optInt("count", 0),
            note = obj.optStringOrNull("note"),
        )
    }.filter { it.widthMm > 0 && it.heightMm > 0 && it.count > 0 }

    private fun parseRulebook(obj: JSONObject): RulebookItem = RulebookItem(
        id = obj.optInt("id"),
        language = obj.optStringOrNull("language") ?: "en",
        category = obj.optStringOrNull("category") ?: "base",
        title = obj.optStringOrNull("title") ?: "Rules",
        urlOrPath = resolvePolkaUrl(obj.optStringOrNull("urlOrPath")),
        type = obj.optStringOrNull("type") ?: "pdf",
        content = obj.optStringOrNull("content"),
    )

    private fun parseExpansion(obj: JSONObject): ExpansionItem = ExpansionItem(
        id = obj.optInt("id"),
        titleEn = obj.optStringOrNull("titleEn") ?: "Untitled",
        titleRu = obj.optStringOrNull("titleRu"),
        coverUrl = resolvePolkaUrl(obj.optStringOrNull("coverUrl")),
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
        ownerId = obj.optInt("ownerId", 0),
        slug = obj.optStringOrNull("slug") ?: "",
        bggId = if (obj.isNull("bggId")) null else obj.optInt("bggId"),
        teseraAlias = obj.optStringOrNull("teseraAlias"),
        telegramUrl = obj.optStringOrNull("telegramUrl"),
        externalLinks = parseArray(obj.optJSONArray("externalLinks")) { l ->
            ExternalLinkItem(
                label = l.optStringOrNull("label") ?: "Link",
                url = l.optStringOrNull("url") ?: "",
            )
        }.filter { it.url.isNotBlank() },
        titleEn = obj.optStringOrNull("titleEn") ?: "Untitled",
        titleRu = obj.optStringOrNull("titleRu"),
        taglineEn = obj.optStringOrNull("taglineEn"),
        taglineRu = obj.optStringOrNull("taglineRu"),
        descEn = obj.optStringOrNull("descEn"),
        descRu = obj.optStringOrNull("descRu"),
        coverUrl = resolvePolkaUrl(obj.optStringOrNull("coverUrl")),
        galleryUrls = parseStringArray(obj.optJSONArray("galleryUrls")).mapNotNull { resolvePolkaUrl(it) },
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
        likedByUsernames = parseStringArray(obj.optJSONArray("likedByUsernames")),
        isOwned = obj.optBoolean("isOwned", true),
        isWishlisted = obj.optBoolean("isWishlisted", false),
        isExpansion = obj.optBoolean("isExpansion", false) && obj.optInt("parentGameId", 0) > 0,
        hostNotesEn = obj.optStringOrNull("hostNotesEn"),
        hostNotesRu = obj.optStringOrNull("hostNotesRu"),
        sleeves = parseSleeves(obj.optJSONArray("sleeves")),
        expansions = parseArray(obj.optJSONArray("expansions")) { parseExpansion(it) },
        rulebooks = parseArray(obj.optJSONArray("rulebooks")) { parseRulebook(it) },
        friendsStatus = parseArray(obj.optJSONArray("friendsStatus")) { f ->
            FriendGameStatus(
                userId = f.optInt("userId", 0),
                username = f.optStringOrNull("username") ?: "",
                displayName = f.optStringOrNull("displayName") ?: "",
                avatarUrl = resolvePolkaUrl(f.optStringOrNull("avatarUrl")),
                avatarColor = f.optStringOrNull("avatarColor") ?: "#E5A94C",
                status = f.optStringOrNull("status") ?: "owns",
            )
        }.filter { it.username.isNotBlank() },
        bestPlayers = parseIntArray(obj.optJSONArray("bestPlayers")),
    )

    private fun parseRsvps(arr: JSONArray?): List<EventRsvpItem> = parseArray(arr) { r ->
        EventRsvpItem(
            id = r.optInt("id"),
            guestName = r.optStringOrNull("guestName") ?: "Player",
            status = r.optStringOrNull("status") ?: "going",
        )
    }

    fun parseNightTable(obj: JSONObject): NightTable = NightTable(
        rsvps = parseRsvps(obj.optJSONArray("rsvps")),
        candidates = parseArray(obj.optJSONArray("candidates")) { c ->
            NightCandidate(
                key = c.optStringOrNull("key") ?: "",
                name = c.optStringOrNull("name") ?: "",
            )
        }.filter { it.key.isNotEmpty() && it.name.isNotEmpty() },
        telegramUrl = obj.optStringOrNull("telegramUrl"),
    )

    private fun parseEvent(obj: JSONObject): EventItem {
        val rsvps = parseRsvps(obj.optJSONArray("rsvps"))
        val votes = parseArray(obj.optJSONArray("votes")) { v ->
            EventVoteItem(
                gameId = v.optInt("gameId", 0),
                guestName = v.optStringOrNull("guestName") ?: "Player",
            )
        }.filter { it.gameId > 0 }
        val gameIdsArr = obj.optJSONArray("gameIds")
        val gameIds = mutableListOf<Int>()
        if (gameIdsArr != null) {
            for (i in 0 until gameIdsArr.length()) {
                val gid = gameIdsArr.optInt(i, 0)
                if (gid > 0) gameIds.add(gid)
            }
        }
        return EventItem(
            id = obj.optInt("id"),
            ownerId = obj.optInt("ownerId", 0),
            slug = obj.optStringOrNull("slug") ?: "",
            title = obj.optStringOrNull("title") ?: "Game Night",
            scheduledAt = obj.optStringOrNull("scheduledAt") ?: "",
            endsAt = obj.optStringOrNull("endsAt"),
            maxDurationMin = if (obj.isNull("maxDurationMin")) null else obj.optInt("maxDurationMin").takeIf { it > 0 },
            status = obj.optStringOrNull("status") ?: "open",
            targetPlayers = obj.optInt("targetPlayers", 4),
            invitedPlayers = parseStringArray(obj.optJSONArray("invitedPlayers")),
            gameIds = gameIds,
            notes = obj.optStringOrNull("notes"),
            rsvps = rsvps,
            votes = votes,
            rsvpCount = rsvps.size,
        )
    }

    fun parseComments(arr: JSONArray?): List<CommentItem> = parseArray(arr) { obj ->
        val author = obj.optJSONObject("author")
        CommentItem(
            id = obj.optInt("id"),
            authorId = author?.optInt("id") ?: obj.optInt("authorId", 0),
            authorUsername = author?.optStringOrNull("username") ?: "",
            authorDisplayName = author?.optStringOrNull("displayName")
                ?: author?.optStringOrNull("username")
                ?: "Player",
            authorAvatarUrl = resolvePolkaUrl(author?.optStringOrNull("avatarUrl")),
            authorAvatarColor = author?.optStringOrNull("avatarColor") ?: "#E5A94C",
            replyToCommentId = if (obj.isNull("replyToCommentId")) null else obj.optInt("replyToCommentId").takeIf { it > 0 },
            body = obj.optStringOrNull("body") ?: "",
            createdAt = obj.optStringOrNull("createdAt") ?: "",
        )
    }.filter { it.body.isNotBlank() }

    fun parseNotifications(arr: JSONArray?): List<NotificationItem> = parseArray(arr) { obj ->
        NotificationItem(
            id = obj.optStringOrNull("id") ?: "",
            type = obj.optStringOrNull("type") ?: "comment",
            actorUsername = obj.optStringOrNull("actorUsername") ?: "",
            actorDisplayName = obj.optStringOrNull("actorDisplayName")
                ?: obj.optStringOrNull("actorUsername")
                ?: "Player",
            actorAvatarUrl = resolvePolkaUrl(obj.optStringOrNull("actorAvatarUrl")),
            actorAvatarColor = obj.optStringOrNull("actorAvatarColor") ?: "#E5A94C",
            gameId = if (obj.isNull("gameId")) null else obj.optInt("gameId").takeIf { it > 0 },
            gameTitle = obj.optStringOrNull("gameTitle") ?: "",
            gameCoverUrl = resolvePolkaUrl(obj.optStringOrNull("gameCoverUrl")),
            body = obj.optStringOrNull("body"),
            createdAt = obj.optStringOrNull("createdAt") ?: "",
        )
    }.filter { it.id.isNotBlank() }

    fun parseSearchCandidates(arr: JSONArray?): List<SearchCandidate> = parseArray(arr) { obj ->
        SearchCandidate(
            source = obj.optStringOrNull("source") ?: "bgg",
            bggId = if (obj.isNull("bggId")) null else obj.optInt("bggId"),
            teseraId = if (obj.isNull("teseraId")) null else obj.optInt("teseraId"),
            teseraAlias = obj.optStringOrNull("teseraAlias"),
            titleEn = obj.optStringOrNull("titleEn") ?: obj.optStringOrNull("title") ?: "Untitled",
            titleRu = obj.optStringOrNull("titleRu"),
            yearPublished = if (obj.isNull("yearPublished")) null else obj.optInt("yearPublished"),
            coverUrl = resolvePolkaUrl(obj.optStringOrNull("coverUrl") ?: obj.optStringOrNull("thumbnailUrl")),
            isExpansion = obj.optBoolean("isExpansion", false),
            alreadyOnShelf = obj.optBoolean("alreadyOnShelf", false),
            alreadyWishlisted = obj.optBoolean("alreadyWishlisted", false),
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

    fun parseStringArray(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            if (!arr.isNull(i)) {
                val s = arr.opt(i)?.toString()?.trim()
                if (!s.isNullOrEmpty() && !s.equals("null", ignoreCase = true)) {
                    out.add(s)
                }
            }
        }
        return out
    }

    fun parseIntArray(arr: JSONArray?): List<Int> {
        if (arr == null) return emptyList()
        val out = ArrayList<Int>(arr.length())
        for (i in 0 until arr.length()) {
            if (!arr.isNull(i)) {
                val v = arr.optInt(i, 0)
                if (v > 0) out.add(v)
            }
        }
        return out
    }
}
