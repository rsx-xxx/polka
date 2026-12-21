package com.polka.app.data

import android.content.Context
import com.polka.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class PersistentCookieJar(context: Context) : CookieJar {
    private val prefs = context.getSharedPreferences("polka_cookies", Context.MODE_PRIVATE)

    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val editor = prefs.edit()
        for (c in cookies) {
            val key = "${c.domain}|${c.name}"
            if (c.expiresAt < System.currentTimeMillis() || c.value.isBlank()) {
                editor.remove(key)
            } else {
                editor.putString(key, c.toString())
            }
        }
        editor.apply()
    }

    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val now = System.currentTimeMillis()
        val valid = mutableListOf<Cookie>()
        for ((_, raw) in prefs.all) {
            val str = raw as? String ?: continue
            val parsed = Cookie.parse(url, str) ?: continue
            if (parsed.expiresAt >= now && parsed.matches(url)) {
                valid.add(parsed)
            }
        }
        return valid
    }

    fun saveSessionToken(baseUrl: String, token: String) {
        val url = baseUrl.toHttpUrl()
        val expiresAt = System.currentTimeMillis() + 30L * 24 * 60 * 60 * 1000
        val cookie = Cookie.Builder()
            .name("polka_session")
            .value(token)
            .domain(url.host)
            .path("/")
            .expiresAt(expiresAt)
            .secure()
            .httpOnly()
            .build()
        saveFromResponse(url, listOf(cookie))
    }

    fun clear() {
        prefs.edit().clear().apply()
    }
}

class PolkaApi(context: Context) {
    private val baseUrl = BuildConfig.POLKA_APP_URL.trimEnd('/')
    private val cookieJar = PersistentCookieJar(context)
    private val cachePrefs = context.getSharedPreferences("polka_cache", Context.MODE_PRIVATE)
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val client = OkHttpClient.Builder()
        .cookieJar(cookieJar)
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    fun setSessionToken(token: String) {
        cookieJar.saveSessionToken(baseUrl, token)
    }

    fun loadCachedShelf(username: String?): ShelfPayload? {
        val key = "shelf_${username ?: "default"}"
        val raw = cachePrefs.getString(key, null) ?: return null
        return runCatching { PolkaJsonParser.parseShelfPayload(raw) }.getOrNull()
    }

    suspend fun fetchShelf(username: String? = null): Result<ShelfPayload> = withContext(Dispatchers.IO) {
        runCatching {
            val query = if (!username.isNullOrBlank()) "?username=${URLEncoder.encode(username, "UTF-8")}" else ""
            val req = Request.Builder()
                .url("$baseUrl/api/mobile/shelf$query")
                .header("Accept", "application/json")
                .header("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("HTTP ${res.code}")
                val body = res.body?.string() ?: error("Empty response")
                cachePrefs.edit().putString("shelf_${username ?: "default"}", body).apply()
                PolkaJsonParser.parseShelfPayload(body)
            }
        }
    }

    suspend fun login(username: String, password: String): Result<PolkaUser> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("username", username.trim())
                .put("password", password)
                .toString()
            val req = Request.Builder()
                .url("$baseUrl/api/auth/session")
                .post(payload.toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) {
                    val msg = runCatching { JSONObject(text).optStringOrNull("error") }.getOrNull()
                    error(msg ?: "Sign in failed (${res.code})")
                }
                val obj = JSONObject(text).getJSONObject("user")
                PolkaJsonParser.parseUser(obj)
            }
        }
    }

    suspend fun logout() = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder()
                .url("$baseUrl/api/auth/session")
                .delete()
                .build()
            client.newCall(req).execute().close()
        }
        cookieJar.clear()
        cachePrefs.edit().clear().apply()
    }

    suspend fun updateAccountPreferences(
        notifyTelegramComments: Boolean? = null,
        hideOtherComments: Boolean? = null,
    ): Result<PolkaUser> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
            if (notifyTelegramComments != null) payload.put("notifyTelegramComments", notifyTelegramComments)
            if (hideOtherComments != null) payload.put("hideOtherComments", hideOtherComments)
            val req = Request.Builder()
                .url("$baseUrl/api/auth/session")
                .patch(payload.toString().toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) error("Failed to save preference (${res.code})")
                PolkaJsonParser.parseUser(JSONObject(text).getJSONObject("user"))
            }
        }
    }

    suspend fun toggleLike(gameId: Int): Result<Pair<Boolean, Int>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder()
                .url("$baseUrl/api/games/$gameId/like")
                .post("{}".toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Sign in to like games")
                val obj = JSONObject(res.body?.string().orEmpty())
                Pair(obj.optBoolean("liked", false), obj.optInt("likesCount", 0))
            }
        }
    }

    suspend fun updatePlayCount(gameId: Int, nextCount: Int): Result<Int> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().put("playCount", nextCount).toString()
            val req = Request.Builder()
                .url("$baseUrl/api/games/$gameId")
                .patch(payload.toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Sign in to update plays")
                nextCount
            }
        }
    }

    suspend fun setGameOwnership(gameId: Int, isOwned: Boolean, isWishlisted: Boolean): Result<Unit> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject()
                    .put("isOwned", isOwned)
                    .put("isWishlisted", isWishlisted)
                    .toString()
                val req = Request.Builder()
                    .url("$baseUrl/api/games/$gameId")
                    .patch(payload.toRequestBody(jsonMediaType))
                    .build()
                client.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) error("Could not update game (${res.code})")
                }
            }
        }

    suspend fun fetchSleeves(gameId: Int, refresh: Boolean = false): Result<Map<Int, List<SleeveSpec>>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val q = if (refresh) "?refresh=1" else ""
                val req = Request.Builder()
                    .url("$baseUrl/api/games/$gameId/sleeves$q")
                    .header("Accept", "application/json")
                    .build()
                client.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) error("HTTP ${res.code}")
                    val obj = JSONObject(res.body?.string().orEmpty())
                    val byGameObj = obj.optJSONObject("byGameId") ?: return@use emptyMap()
                    val out = HashMap<Int, List<SleeveSpec>>()
                    val keys = byGameObj.keys()
                    while (keys.hasNext()) {
                        val k = keys.next()
                        val id = k.toIntOrNull() ?: continue
                        out[id] = PolkaJsonParser.parseSleeves(byGameObj.optJSONArray(k))
                    }
                    out
                }
            }
        }

    suspend fun fetchComments(gameId: Int): Result<List<CommentItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder()
                .url("$baseUrl/api/comments?targetType=game&targetId=$gameId")
                .header("Accept", "application/json")
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("HTTP ${res.code}")
                val obj = JSONObject(res.body?.string().orEmpty())
                PolkaJsonParser.parseComments(obj.optJSONArray("comments"))
            }
        }
    }

    suspend fun postComment(gameId: Int, body: String): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("targetType", "game")
                .put("targetId", gameId)
                .put("body", body.trim())
                .toString()
            val req = Request.Builder()
                .url("$baseUrl/api/comments")
                .post(payload.toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Sign in to post comments")
            }
        }
    }

    suspend fun deleteComment(commentId: Int): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder()
                .url("$baseUrl/api/comments/$commentId")
                .delete()
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Could not delete comment")
            }
        }
    }

    suspend fun searchCatalog(query: String): Result<List<SearchCandidate>> = withContext(Dispatchers.IO) {
        runCatching {
            val q = URLEncoder.encode(query.trim(), "UTF-8")
            val req = Request.Builder()
                .url("$baseUrl/api/import/search?q=$q")
                .header("Accept", "application/json")
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Search failed (${res.code})")
                val obj = JSONObject(res.body?.string().orEmpty())
                PolkaJsonParser.parseSearchCandidates(obj.optJSONArray("results"))
            }
        }
    }

    suspend fun importGame(candidate: SearchCandidate, asWishlist: Boolean): Result<Unit> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject()
                    .put("isOwned", !asWishlist)
                    .put("isWishlisted", asWishlist)
                if (candidate.bggId != null) payload.put("bggId", candidate.bggId)
                if (!candidate.teseraAlias.isNullOrBlank()) payload.put("teseraAlias", candidate.teseraAlias)
                val req = Request.Builder()
                    .url("$baseUrl/api/import/commit")
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .build()
                client.newCall(req).execute().use { res ->
                    val text = res.body?.string().orEmpty()
                    if (!res.isSuccessful) {
                        val msg = runCatching { JSONObject(text).optStringOrNull("error") }.getOrNull()
                        error(msg ?: "Import failed (${res.code})")
                    }
                }
            }
        }
}
