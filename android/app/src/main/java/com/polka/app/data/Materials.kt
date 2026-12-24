package com.polka.app.data

/*
 * Ranking and naming of game materials (rulebooks, aids, videos, links).
 * Keep in sync with src/lib/materials.ts, which holds the tests.
 */

enum class MaterialKind { RULEBOOK, AID, VIDEO, ONLINE, LINK }

data class Material(
    val rulebook: RulebookItem,
    val kind: MaterialKind,
    /** Title without the game name, e.g. "How to Play". */
    val title: String,
)

data class CuratedMaterials(
    val featured: List<Material>,
    val more: List<Material>,
) {
    val size: Int get() = featured.size + more.size
}

private val YOUTUBE_ID = Regex(
    """(?:youtube\.com/(?:watch\?(?:[^#]*&)?v=|embed/|shorts/)|youtu\.be/)([a-zA-Z0-9_-]{11})""",
    RegexOption.IGNORE_CASE,
)
private val YOUTUBE_HOST = Regex("""(?:youtube\.com|youtu\.be)/""", RegexOption.IGNORE_CASE)
private val DIRECT_FILE = Regex(
    """/api/rulebooks/files/|\.(?:pdf|png|jpe?g|webp|svg)(?:[?#].*)?$""",
    RegexOption.IGNORE_CASE,
)
private val BGG_PAGE = Regex(
    """boardgamegeek\.com/boardgame(?:expansion)?/\d+(?:/[^/?#]+)?/?$""",
    RegexOption.IGNORE_CASE,
)
private val TESERA_PAGE = Regex("""tesera(?:\.ru|ru\.com)/game/[^/]+/?$""", RegexOption.IGNORE_CASE)
private val AID = Regex(
    """памятк|пособи|шпаргалк|справочник|кратк|быстр.*старт|quick.?start|player.?aid|reference|summary|cheat.?sheet|faq|errata""",
    RegexOption.IGNORE_CASE,
)
private val TAG = Regex("""^(?:faq|errata|pdf|rus?|eng?|v?\d[\d.]*)$""", RegexOption.IGNORE_CASE)
private val BRACKET = Regex("""^\[([^\]]+)\]\s*""")

// Titles produced by the server importers: "<game> — <material>". Works even after the game was renamed.
private val GENERATED = Regex(
    """^.+\s—\s((?:Official (?:Rulebook|Publisher)|Order of Gamers|OfficialGameRules|BoardGameCapital|RulesPal|UltraBoardGames|Publisher Official|BGG Files|How to Play|Видеоправила|Памятка|Правила|Файлы и правила)(?=\s|$).*)$""",
    RegexOption.IGNORE_CASE,
)
private val FORMAT_SUFFIX = Regex(
    """\s*(?:\((?:pdf|en|ru|youtube(?:\s+(?:en|ru))?)\)|\.pdf)$""",
    RegexOption.IGNORE_CASE,
)
private val ENGLISH_TAG = Regex("""\((?:eng?|english|англ[^)]*)\)""", RegexOption.IGNORE_CASE)
private val CONJUNCTION = Regex("""^(?:и|and|&|with|с|vs)(?=\s)""", RegexOption.IGNORE_CASE)
// Everything between the game name and the next word goes too ("Do What?! — Rules" -> "Rules"),
// except an opening bracket or quote, "&" and "#"
private const val LEFTOVERS = """[^\p{L}\p{N}(\[«"“„&#]*"""
private val WORD = Regex("""[\p{L}\p{N}]+""")
private val YO = Regex("[её]", RegexOption.IGNORE_CASE)
private val EDGE_PUNCTUATION = Regex("""^[\s:|.,_!?—–-]+|[\s:|.,_—–-]+$""")

fun youTubeVideoId(url: String?): String? =
    url?.let { YOUTUBE_ID.find(it)?.groupValues?.getOrNull(1) }

private fun materialKind(rb: RulebookItem): MaterialKind {
    val url = rb.urlOrPath.orEmpty()
    return when {
        YOUTUBE_HOST.containsMatchIn(url) -> MaterialKind.VIDEO
        BGG_PAGE.containsMatchIn(url) ||
            TESERA_PAGE.containsMatchIn(url) ||
            rb.title.contains("official publisher site", ignoreCase = true) -> MaterialKind.LINK
        rb.category == "cheatsheet" || AID.containsMatchIn(rb.title) -> MaterialKind.AID
        rb.type == "markdown" || DIRECT_FILE.containsMatchIn(url) -> MaterialKind.RULEBOOK
        else -> MaterialKind.ONLINE
    }
}

private fun titlePattern(title: String): String =
    WORD.findAll(title).joinToString("""[^\p{L}\p{N}]+""") { it.value.replace(YO, "[её]") }

/** Full titles plus the parts around a colon, longest first. */
private fun titleVariants(titles: List<String?>): List<String> {
    val out = LinkedHashSet<String>()
    for (raw in titles) {
        if (raw.isNullOrBlank()) continue
        for (full in listOf(raw.trim(), cleanGameTitle(raw))) {
            out.add(full)
            val colon = full.indexOf(':')
            if (colon > 0) {
                listOf(full.substring(0, colon).trim(), full.substring(colon + 1).trim())
                    .filterTo(out) { it.length >= 4 }
            }
        }
    }
    return out.filter { WORD.containsMatchIn(it) }.sortedByDescending { it.length }
}

/** Removes the game name from a material title. Returns "" when nothing but the name was there. */
fun stripGameName(rawTitle: String, gameTitles: List<String?>): String {
    var s = rawTitle.trim()
    val titles = gameTitles.toMutableList()

    BRACKET.find(s)?.let { m ->
        if (!TAG.matches(m.groupValues[1].trim())) {
            titles.add(m.groupValues[1])
            s = s.substring(m.value.length)
        }
    }
    GENERATED.find(s)?.let { s = it.groupValues[1] }

    val patterns = titleVariants(titles).map { variant ->
        val p = titlePattern(variant)
        val lead = Regex(
            """^[«"'(]*""" + p + """(?![\p{L}\p{N}])[»"')]*""" + LEFTOVERS,
            RegexOption.IGNORE_CASE,
        )
        // Short single words stay at the end ("Law of Root")
        val trail = if (variant.length >= 8) {
            Regex(
                """(?:^|[\s:|.,_(—–-]+)(?:(?:к|для|for|of|to)\s+)?(?:(?:игре|игры)\s+)?[«"'(]*""" + p + """[^\p{L}\p{N}]*$""",
                RegexOption.IGNORE_CASE,
            )
        } else {
            null
        }
        lead to trail
    }
    for (pass in 0 until 3) {
        val before = s
        for ((lead, trail) in patterns) {
            lead.find(s)?.let { m ->
                val rest = s.substring(m.value.length)
                // "Riverfolk and Lizard Cult": the name is part of a longer phrase, keep it
                if (!CONJUNCTION.containsMatchIn(rest)) s = rest
            }
            if (trail != null) s = trail.replace(s, "")
        }
        if (s == before) break
    }

    while (FORMAT_SUFFIX.containsMatchIn(s)) s = FORMAT_SUFFIX.replace(s, "")
    if (s.none { it.isWhitespace() }) s = s.replace(Regex("_+"), " ")
    return EDGE_PUNCTUATION.replace(s, "").replaceFirstChar { it.uppercase() }
}

private fun fallbackTitle(kind: MaterialKind, ru: Boolean): String = when (kind) {
    MaterialKind.VIDEO -> if (ru) "Видеоправила" else "How to Play"
    MaterialKind.AID -> if (ru) "Памятка" else "Player Aid"
    MaterialKind.LINK -> if (ru) "Страница игры" else "Game Page"
    else -> if (ru) "Правила" else "Rulebook"
}

private fun materialScore(rb: RulebookItem, kind: MaterialKind, preferredLang: String): Int {
    val url = rb.urlOrPath.orEmpty()
    val title = rb.title.lowercase()
    fun has(vararg words: String) = words.any { it in title }
    var score = 0
    // Tesera uploads in English often carry a Russian name such as "Правила (eng)"
    val lang = if (ENGLISH_TAG.containsMatchIn(title)) "en" else rb.effectiveLanguage()
    if (lang == preferredLang) score += 40

    if (kind == MaterialKind.VIDEO) {
        if (youTubeVideoId(url) != null) score += 100 // a real video beats a search results page
        // Auto-discovered titles end with "(YouTube EN)"; anything else was picked by the owner
        if (!has("(youtube en)", "(youtube ru)")) score += 20
        if (has("how to play", "правила", "как играть")) score += 10
        if (has("watch it played", "official", "официальн")) score += 5
        return score
    }

    if ("/api/rulebooks/files/" in url) score += 30 // uploaded by the owner
    if (DIRECT_FILE.containsMatchIn(url)) score += 20
    if (has("official", "официальн", "hobbyworld", "hobby world")) score += 8
    if (has("правил", "rulebook", "rules")) score += 5
    if (has("faq", "errata", "опечат")) score -= 15
    return score
}

// Short names such as "rules.pdf" are too generic to identify a document
private val PDF_NAME = Regex("""/([^/?#]{12,})\.pdf(?:[?#].*)?$""", RegexOption.IGNORE_CASE)

/** Same document on another mirror gets the same key. Empty for inline text. */
private fun materialKey(url: String?): String {
    if (url.isNullOrEmpty()) return ""
    youTubeVideoId(url)?.let { return "yt:$it" }
    val plain = runCatching { java.net.URLDecoder.decode(url.replace("+", "%2B"), "UTF-8") }.getOrDefault(url)
    PDF_NAME.find(plain)?.let { return "pdf:" + it.groupValues[1].lowercase() }
    return plain
        .replace(Regex("""^https?://(?:www\.)?""", RegexOption.IGNORE_CASE), "")
        .replace(Regex("""^(?:s\.)?tesera(?:ru\.com|\.ru)/""", RegexOption.IGNORE_CASE), "tesera/")
        .removeSuffix("/")
}

data class SplitMaterials(
    val base: List<RulebookItem>,
    val byExpansion: Map<Int, List<RulebookItem>>,
)

/**
 * Leaves each expansion only its own materials. Anything the base game already has is dropped,
 * and anything shared by several expansions is about the game itself, so it moves to the base.
 */
fun splitMaterials(
    base: List<RulebookItem>,
    expansions: List<Pair<Int, List<RulebookItem>>>,
): SplitMaterials {
    val baseKeys = base.map { materialKey(it.urlOrPath) }.filter { it.isNotEmpty() }.toMutableSet()
    val owners = HashMap<String, MutableSet<Int>>()
    for ((id, rulebooks) in expansions) {
        for (rb in rulebooks) owners.getOrPut(materialKey(rb.urlOrPath)) { mutableSetOf() }.add(id)
    }
    val promoted = mutableListOf<RulebookItem>()
    val byExpansion = expansions.associate { (id, rulebooks) ->
        id to rulebooks.filter { rb ->
            val key = materialKey(rb.urlOrPath)
            when {
                key.isEmpty() -> true
                key in baseKeys -> false
                owners[key].orEmpty().size < 2 -> true
                else -> {
                    baseKeys.add(key)
                    promoted.add(rb)
                    false
                }
            }
        }
    }
    return SplitMaterials(base + promoted, byExpansion)
}

private val FAN_EXPANSION = Regex("""\s*\(fan[\s-]*(?:made\s+)?expansion for [^)]*\)""", RegexOption.IGNORE_CASE)
private val EXPANSION_NUMBER = Regex("""(^|[:–—]\s*)expansion\s*#?\d*\s*[:–—-]\s*(?=\S)""", RegexOption.IGNORE_CASE)
private val MINI_EXPANSION_END =
    Regex("""(\S)[\s-]+mini[\s-]*expansions?(?:\s+packs?)?(?=\s*(?:\(|$))""", RegexOption.IGNORE_CASE)
private val EXPANSION_WORD =
    Regex("""[\s-]*\bexpansions?\b(?!\s+(?:for|to|of)\s)(?:\s+packs?\b)?""", RegexOption.IGNORE_CASE)
private val EXPANSION_WORD_RU =
    Regex("""(?<!\p{L})(?:мини[\s-]*)?дополнени[ея](?!\p{L}|\s+(?:к|для)\s)""", RegexOption.IGNORE_CASE)
private val BARE_NAME = Regex("""(?:the|a|mini|\(?fan\)?|#?\d*)""", RegexOption.IGNORE_CASE)

/** "The Riverfolk Expansion" -> "The Riverfolk": these names only appear among expansions. */
private fun dropExpansionWord(title: String): String {
    val short = title
        .replaceFirst(FAN_EXPANSION, " (fan)")
        .replaceFirst(EXPANSION_NUMBER, "$1")
        .replaceFirst(MINI_EXPANSION_END, "$1")
        .replace(EXPANSION_WORD, "")
        .replace(EXPANSION_WORD_RU, "")
        .replace(Regex("""\s+"""), " ")
        .replace(Regex("""^[\s:.–—-]+|[\s:–—-]+$"""), "")
    val name = if (BARE_NAME.matches(short)) title else short
    return name.replaceFirstChar { it.uppercase() }
}

/** "Avalon: The Riven Veil – Fey 5th Player Expansion" -> "Fey 5th Player Expansion" */
fun expansionTitle(fullTitle: String, baseTitles: List<String?>): String {
    val prefixes = LinkedHashSet<String>()
    for (raw in baseTitles) {
        if (raw.isNullOrBlank()) continue
        for (t in listOf(raw.trim(), cleanGameTitle(raw))) {
            val noEdition = t.replace(Regex("""\s*\([^)]*\)\s*$"""), "")
            prefixes += listOf(t, noEdition, noEdition.substringBefore(':').trim())
        }
    }
    for (prefix in prefixes.sortedByDescending { it.length }) {
        val p = titlePattern(prefix)
        if (p.isEmpty()) continue
        Regex("^$p" + """[)!?\s]*[:.!?–—-]+\s*([\p{L}\p{N}(\[«"“„].*)$""", RegexOption.IGNORE_CASE).find(fullTitle)?.let { m ->
            return dropExpansionWord(m.groupValues[1])
        }
    }
    return dropExpansionWord(fullTitle)
}

/**
 * Splits materials of ONE game into the few that matter and the rest:
 * best rulebook, best player aid and the single best video. Other videos are dropped.
 */
fun curateMaterials(
    items: List<RulebookItem>,
    gameTitles: List<String?>,
    preferredLang: String,
): CuratedMaterials {
    val seen = HashSet<String>()
    val ranked = items
        .filter { rb -> materialKey(rb.urlOrPath).let { it.isEmpty() || seen.add(it) } }
        .map { rb ->
            val kind = materialKind(rb)
            val title = stripGameName(rb.title, gameTitles)
                .ifEmpty { fallbackTitle(kind, rb.effectiveLanguage() == "ru") }
            Material(rb, kind, title) to materialScore(rb, kind, preferredLang)
        }
        .sortedByDescending { it.second }
        .map { it.first }

    fun best(kind: MaterialKind) = ranked.firstOrNull { it.kind == kind }
    var featured = listOfNotNull(
        best(MaterialKind.RULEBOOK) ?: best(MaterialKind.ONLINE),
        best(MaterialKind.AID),
        best(MaterialKind.VIDEO),
    )
    var more = listOf(MaterialKind.RULEBOOK, MaterialKind.AID, MaterialKind.ONLINE, MaterialKind.LINK)
        .flatMap { kind -> ranked.filter { it.kind == kind && it !in featured } }
    if (featured.isEmpty()) {
        featured = more.take(1)
        more = more.drop(1)
    }

    // Number identical names so they can be told apart
    val counts = HashMap<String, Int>()
    fun numbered(m: Material): Material {
        val n = (counts[m.title] ?: 0) + 1
        counts[m.title] = n
        return if (n > 1) m.copy(title = "${m.title} ($n)") else m
    }
    return CuratedMaterials(featured.map(::numbered), more.map(::numbered))
}
