package com.polka.app.data

import android.content.Context
import com.polka.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.Callback
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONObject
import java.io.IOException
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

data class InviteInfo(
    val serverUrl: String,
    val code: String,
    val note: String?,
    val inviter: String?,
    val usesRemaining: Int,
)

class PolkaApi(context: Context) {
    private val cloudPrefs = context.getSharedPreferences("polka_cloud", Context.MODE_PRIVATE)
    private val cookieJar = PersistentCookieJar(context)
    private val cachePrefs = context.getSharedPreferences("polka_cache", Context.MODE_PRIVATE)
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    init {
        PolkaServer.setConnectedUrl(baseUrl)
    }

    /**
     * Switches to the server's new address after a permanent redirect. Reads follow the redirect, but
     * OkHttp turns redirected writes into GETs, so likes and edits fail until the address is updated.
     * Same database, so the session stays valid. Returns true when the address changed.
     */
    private fun followMovedServer(res: Response): Boolean {
        val oldUrl = baseUrl
        val first = generateSequence(res) { it.priorResponse }.last()
        val redirects = generateSequence(res.priorResponse) { it.priorResponse }.toList()
        val target = res.request.url
        if (redirects.isEmpty() || redirects.any { it.code != 301 && it.code != 308 }) return false
        if (!target.isHttps || target.host == first.request.url.host) return false
        if (target.encodedPath != first.request.url.encodedPath) return false
        val newUrl = target.resolve("/").toString().trimEnd('/')
        val session = runCatching {
            cookieJar.loadForRequest(oldUrl.toHttpUrl()).firstOrNull { it.name == "polka_session" }?.value
        }.getOrNull()
        cloudPrefs.edit().putString("cloud_url", newUrl).apply()
        if (session != null) cookieJar.saveSessionToken(newUrl, session)
        PolkaServer.setConnectedUrl(newUrl)
        return true
    }

    private val baseUrl: String
        get() = (cloudPrefs.getString("cloud_url", "") ?: "").trim().trimEnd('/')

    fun isCloudConnected(): Boolean = baseUrl.isNotBlank()

    fun getCloudUrl(): String = baseUrl

    fun getInviteCode(): String? = cloudPrefs.getString("invite_code", null)?.takeIf { it.isNotBlank() }

    fun connectCloud(serverUrl: String, inviteCode: String) {
        cloudPrefs.edit()
            .putString("cloud_url", serverUrl.trim().trimEnd('/'))
            .putString("invite_code", inviteCode.trim())
            .apply()
        PolkaServer.setConnectedUrl(baseUrl)
    }

    fun disconnectCloud() {
        cloudPrefs.edit().clear().apply()
        PolkaServer.setConnectedUrl("")
        cookieJar.clear()
        cachePrefs.edit().clear().apply()
    }

    companion object {
        /**
         * Parses a personal one-tap connect link in either format:
         * - https://polka.example.com/app/connect/<token>
         * - polka://connect?server=https://polka.example.com&token=<token>
         * Returns Pair(serverOrigin, token) or null.
         */
        fun parseConnectLink(raw: String): Pair<String, String>? {
            val trimmed = raw.trim()
            if (trimmed.isBlank()) return null
            return runCatching {
                val uri = android.net.Uri.parse(trimmed)
                if (uri.scheme.equals("polka", ignoreCase = true) && uri.host.equals("connect", ignoreCase = true)) {
                    val server = uri.getQueryParameter("server")?.trim()?.trimEnd('/') ?: return null
                    val token = uri.getQueryParameter("token")?.trim() ?: return null
                    if (token.length < 8) return null
                    val parsedServer = android.net.Uri.parse(server)
                    if (parsedServer.scheme !in listOf("https", "http") || parsedServer.host.isNullOrBlank()) return null
                    val origin = "${parsedServer.scheme}://${parsedServer.host}" +
                        if (parsedServer.port > 0) ":${parsedServer.port}" else ""
                    origin to token
                } else if (uri.scheme in listOf("https", "http") && !uri.host.isNullOrBlank()) {
                    val segs = uri.pathSegments ?: emptyList()
                    if (segs.size >= 3 && segs[0] == "app" && segs[1] == "connect" && segs[2].trim().length >= 8) {
                        val origin = "${uri.scheme}://${uri.host}" +
                            if (uri.port > 0) ":${uri.port}" else ""
                        origin to segs[2].trim()
                    } else {
                        null
                    }
                } else {
                    null
                }
            }.getOrNull()
        }

        /**
         * Parses an invite link in either format:
         * - https://polka.example.com/join/<code>
         * - polka://join?server=https://polka.example.com&code=<code>
         * Returns Pair(serverOrigin, inviteCode) or null if invalid / missing code.
         */
        fun parseInviteLink(raw: String): Pair<String, String>? {
            val trimmed = raw.trim()
            if (trimmed.isBlank()) return null
            return runCatching {
                val uri = android.net.Uri.parse(trimmed)
                if (uri.scheme.equals("polka", ignoreCase = true) && uri.host.equals("join", ignoreCase = true)) {
                    val server = uri.getQueryParameter("server")?.trim()?.trimEnd('/') ?: return null
                    val code = uri.getQueryParameter("code")?.trim() ?: return null
                    if (code.length < 4) return null
                    val parsedServer = android.net.Uri.parse(server)
                    if (parsedServer.scheme !in listOf("https", "http") || parsedServer.host.isNullOrBlank()) return null
                    val origin = "${parsedServer.scheme}://${parsedServer.host}" +
                        if (parsedServer.port > 0) ":${parsedServer.port}" else ""
                    origin to code
                } else if (uri.scheme in listOf("https", "http") && !uri.host.isNullOrBlank()) {
                    val segs = uri.pathSegments ?: emptyList()
                    if (segs.size >= 2 && segs[0] == "join" && segs[1].trim().length >= 4) {
                        val origin = "${uri.scheme}://${uri.host}" +
                            if (uri.port > 0) ":${uri.port}" else ""
                        origin to segs[1].trim()
                    } else {
                        null
                    }
                } else {
                    null
                }
            }.getOrNull()
        }
    }

    private val client = OkHttpClient.Builder()
        .cookieJar(cookieJar)
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    fun setSessionToken(token: String) {
        if (baseUrl.isBlank()) return
        cookieJar.saveSessionToken(baseUrl, token)
    }

    suspend fun exchangeConnectToken(serverUrl: String, connectToken: String): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanServer = serverUrl.trim().trimEnd('/')
            val payload = JSONObject().apply {
                put("token", connectToken.trim())
            }.toString()
            val req = Request.Builder()
                .url("$cleanServer/api/mobile/connect-token")
                .put(payload.toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                val obj = runCatching { JSONObject(text) }.getOrNull()
                if (!resp.isSuccessful) {
                    val msg = obj?.optString("error")?.takeIf { it.isNotBlank() }
                        ?: "Connect link expired (${resp.code})"
                    throw IllegalStateException(msg)
                }
                val sessionToken = obj?.optString("sessionToken")?.takeIf { it.isNotBlank() }
                    ?: throw IllegalStateException("Missing session token")
                val username = obj.optJSONObject("user")?.optString("username").orEmpty()
                connectCloud(cleanServer, "connect")
                cookieJar.saveSessionToken(cleanServer, sessionToken)
                username
            }
        }
    }

    suspend fun validateInvite(serverUrl: String, code: String): Result<InviteInfo> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanServer = serverUrl.trim().trimEnd('/')
            val encoded = URLEncoder.encode(code.trim(), "UTF-8")
            val req = Request.Builder()
                .url("$cleanServer/api/invites/validate?code=$encoded")
                .get()
                .build()
            client.newCall(req).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                val obj = runCatching { JSONObject(text) }.getOrNull()
                if (!resp.isSuccessful || obj?.optBoolean("valid", false) != true) {
                    val msg = obj?.optString("error")?.takeIf { it.isNotBlank() }
                        ?: "Invalid or expired invite link (${resp.code})"
                    throw IllegalStateException(msg)
                }
                InviteInfo(
                    serverUrl = cleanServer,
                    code = code.trim(),
                    note = obj.optString("note").takeIf { it.isNotBlank() && it != "null" },
                    inviter = obj.optString("inviter").takeIf { it.isNotBlank() && it != "null" },
                    usesRemaining = obj.optInt("usesRemaining", 1),
                )
            }
        }
    }

    suspend fun registerWithInvite(username: String, password: String, inviteCode: String): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            if (baseUrl.isBlank()) throw IllegalStateException("Not connected to a cloud server")
            val payload = JSONObject().apply {
                put("username", username.trim().lowercase())
                put("displayName", username.trim())
                put("password", password)
                put("inviteCode", inviteCode.trim())
            }.toString()
            val req = Request.Builder()
                .url("$baseUrl/api/auth/register")
                .post(payload.toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                val obj = runCatching { JSONObject(text) }.getOrNull()
                if (!resp.isSuccessful) {
                    val msg = obj?.optString("error")?.takeIf { it.isNotBlank() }
                        ?: "Registration failed (${resp.code})"
                    throw IllegalStateException(msg)
                }
            }
            Unit
        }
    }

    suspend fun createInvite(note: String? = null, maxUses: Int = 5, daysValid: Int = 14): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            if (baseUrl.isBlank()) throw IllegalStateException("Not connected to a cloud server")
            val payload = JSONObject().apply {
                if (!note.isNullOrBlank()) put("note", note.trim())
                put("maxUses", maxUses)
                put("daysValid", daysValid)
            }.toString()
            val req = Request.Builder()
                .url("$baseUrl/api/invites")
                .post(payload.toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                val obj = runCatching { JSONObject(text) }.getOrNull()
                if (!resp.isSuccessful) {
                    val msg = obj?.optString("error")?.takeIf { it.isNotBlank() }
                        ?: "Could not create invite (${resp.code})"
                    throw IllegalStateException(msg)
                }
                val code = obj?.optJSONObject("invite")?.optString("code")?.takeIf { it.isNotBlank() }
                    ?: throw IllegalStateException("Missing invite code")
                "$baseUrl/join/$code"
            }
        }
    }

    fun loadCachedShelf(username: String?): ShelfPayload? {
        val key = "shelf_${username ?: "default"}"
        val raw = cachePrefs.getString(key, null) ?: return null
        return runCatching { PolkaJsonParser.parseShelfPayload(raw) }.getOrNull()
    }

    suspend fun fetchShelf(username: String? = null): Result<ShelfPayload> = withContext(Dispatchers.IO) {
        runCatching { requestShelf(username) ?: requestShelf(username) ?: error("Server moved") }
    }

    /** Null when the server turned out to have moved and the request must be repeated. */
    private fun requestShelf(username: String?): ShelfPayload? {
        val query = if (!username.isNullOrBlank()) "?username=${URLEncoder.encode(username, "UTF-8")}" else ""
        val req = Request.Builder()
            .url("$baseUrl/api/mobile/shelf$query")
            .header("Accept", "application/json")
            .header("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
            .build()
        return client.newCall(req).execute().use { res ->
            if (followMovedServer(res)) return null
            if (!res.isSuccessful) error("HTTP ${res.code}")
            val body = res.body?.string() ?: error("Empty response")
            cachePrefs.edit().putString("shelf_${username ?: "default"}", body).apply()
            PolkaJsonParser.parseShelfPayload(body)
        }
    }

    suspend fun fetchNightOwner(slug: String): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder().url("$baseUrl/api/events/${URLEncoder.encode(slug, "UTF-8")}").build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("HTTP ${res.code}")
                JSONObject(res.body?.string().orEmpty()).getString("ownerUsername")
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

    suspend fun toggleLike(gameId: Int): Result<LikeState> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder()
                .url("$baseUrl/api/games/$gameId/like")
                .post("{}".toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                if (res.code == 401) error("Sign in to like games")
                if (!res.isSuccessful) error("Could not save like (${res.code})")
                val obj = JSONObject(res.body?.string().orEmpty())
                LikeState(
                    liked = obj.optBoolean("liked", false),
                    count = obj.optInt("likesCount", 0),
                    usernames = PolkaJsonParser.parseStringArray(obj.optJSONArray("likedByUsernames")),
                )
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

    suspend fun deleteGame(gameId: Int): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder().url("$baseUrl/api/games/$gameId").delete().build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Could not delete game (${res.code})")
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

    suspend fun passkeyLoginOptions(username: String? = null): Result<Pair<String, String>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject()
                if (!username.isNullOrBlank()) payload.put("username", username.trim())
                val req = Request.Builder()
                    .url("$baseUrl/api/auth/passkey/login-options")
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .build()
                client.newCall(req).execute().use { res ->
                    val text = res.body?.string().orEmpty()
                    if (!res.isSuccessful) error("Could not start Passkey sign-in (${res.code})")
                    val obj = JSONObject(text)
                    val optionsJson = obj.getJSONObject("options").toString()
                    val challengeId = obj.getString("challengeId")
                    Pair(optionsJson, challengeId)
                }
            }
        }

    suspend fun passkeyLoginVerify(assertionJson: String, challengeId: String): Result<PolkaUser> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject()
                    .put("response", JSONObject(assertionJson))
                    .put("challengeId", challengeId)
                    .toString()
                val req = Request.Builder()
                    .url("$baseUrl/api/auth/passkey/login-verify")
                    .post(payload.toRequestBody(jsonMediaType))
                    .build()
                client.newCall(req).execute().use { res ->
                    val text = res.body?.string().orEmpty()
                    if (!res.isSuccessful) {
                        val msg = runCatching { JSONObject(text).optStringOrNull("error") }.getOrNull()
                        error(msg ?: "Passkey verification failed (${res.code})")
                    }
                    PolkaJsonParser.parseUser(JSONObject(text).getJSONObject("user"))
                }
            }
        }

    suspend fun passkeyRegisterOptions(): Result<Pair<String, String>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val req = Request.Builder()
                    .url("$baseUrl/api/auth/passkey/register-options")
                    .post("{}".toRequestBody(jsonMediaType))
                    .build()
                client.newCall(req).execute().use { res ->
                    val text = res.body?.string().orEmpty()
                    if (!res.isSuccessful) error("Could not start Passkey setup (${res.code})")
                    val obj = JSONObject(text)
                    Pair(obj.getJSONObject("options").toString(), obj.getString("challengeId"))
                }
            }
        }

    suspend fun passkeyRegisterVerify(
        registrationJson: String,
        challengeId: String,
        deviceName: String,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("response", JSONObject(registrationJson))
                .put("challengeId", challengeId)
                .put("deviceName", deviceName)
                .toString()
            val req = Request.Builder()
                .url("$baseUrl/api/auth/passkey/register-verify")
                .post(payload.toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) {
                    val msg = runCatching { JSONObject(text).optStringOrNull("error") }.getOrNull()
                    error(msg ?: "Passkey registration failed (${res.code})")
                }
            }
        }
    }

    /** Returns the slug of the new game night. */
    suspend fun createEvent(
        title: String,
        scheduledAtIso: String,
        targetPlayers: Int,
        notes: String?,
        gameIds: List<Int> = emptyList(),
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("title", title.trim())
                .put("scheduledAt", scheduledAtIso)
                .put("targetPlayers", targetPlayers)
                .put("gameIds", org.json.JSONArray(gameIds))
            if (!notes.isNullOrBlank()) payload.put("notes", notes.trim())
            val req = Request.Builder()
                .url("$baseUrl/api/events")
                .post(payload.toString().toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) {
                    val msg = runCatching { JSONObject(text).optStringOrNull("error") }.getOrNull()
                    error(msg ?: "Could not create game night (${res.code})")
                }
                JSONObject(text).optJSONObject("event")?.optStringOrNull("slug").orEmpty()
            }
        }
    }

    suspend fun deleteEvent(slug: String): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder().url("$baseUrl/api/events/$slug").delete().build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Could not delete game night (${res.code})")
            }
        }
    }

    suspend fun setEventStatus(slug: String, status: String): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val body = JSONObject().put("status", status).toString().toRequestBody(jsonMediaType)
            val req = Request.Builder().url("$baseUrl/api/events/$slug").patch(body).build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Could not update game night (${res.code})")
            }
        }
    }

    suspend fun fetchNightTable(slug: String): Result<NightTable> =
        nightTableCall(slug) { get() }

    suspend fun addNightCandidate(slug: String, key: String): Result<NightTable> =
        nightTableCall(slug) { post(JSONObject().put("key", key).toString().toRequestBody(jsonMediaType)) }

    suspend fun addNightName(slug: String, name: String): Result<NightTable> =
        nightTableCall(slug) { post(JSONObject().put("name", name).toString().toRequestBody(jsonMediaType)) }

    suspend fun removeNightPlayer(slug: String, rsvpId: Int): Result<NightTable> =
        nightTableCall(slug, "?rsvpId=$rsvpId") { delete() }

    private suspend fun nightTableCall(
        slug: String,
        query: String = "",
        method: Request.Builder.() -> Request.Builder,
    ): Result<NightTable> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder().url("$baseUrl/api/events/$slug/players$query").method().build()
            client.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) {
                    val msg = runCatching { JSONObject(text).optStringOrNull("error") }.getOrNull()
                    error(msg ?: "Could not update players (${res.code})")
                }
                PolkaJsonParser.parseNightTable(JSONObject(text))
            }
        }
    }

    suspend fun rsvpOrVoteEvent(
        slug: String,
        rsvpStatus: String? = null,
        gameId: Int? = null,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
            if (rsvpStatus != null) payload.put("rsvpStatus", rsvpStatus)
            if (gameId != null) payload.put("gameId", gameId)
            val req = Request.Builder()
                .url("$baseUrl/api/events/$slug/vote")
                .post(payload.toString().toRequestBody(jsonMediaType))
                .build()
            client.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) {
                    val msg = runCatching { JSONObject(text).optStringOrNull("error") }.getOrNull()
                    error(msg ?: "Sign in to RSVP or vote")
                }
            }
        }
    }

    suspend fun fetchComments(targetId: Int, targetType: String = "game"): Result<List<CommentItem>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val req = Request.Builder()
                    .url("$baseUrl/api/comments?targetType=$targetType&targetId=$targetId")
                    .header("Accept", "application/json")
                    .build()
                client.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) error("HTTP ${res.code}")
                    val obj = JSONObject(res.body?.string().orEmpty())
                    PolkaJsonParser.parseComments(obj.optJSONArray("comments"))
                }
            }
        }

    suspend fun postComment(
        targetId: Int,
        body: String,
        targetType: String = "game",
        replyToCommentId: Int? = null,
    ): Result<Unit> =
        withContext(Dispatchers.IO) {
            runCatching {
                val json = JSONObject()
                    .put("targetType", targetType)
                    .put("targetId", targetId)
                    .put("body", body.trim())
                if (replyToCommentId != null) {
                    json.put("replyToCommentId", replyToCommentId)
                }
                val req = Request.Builder()
                    .url("$baseUrl/api/comments")
                    .post(json.toString().toRequestBody(jsonMediaType))
                    .build()
                client.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) error("Sign in to post comments")
                }
            }
        }

    suspend fun fetchNotifications(): Result<List<NotificationItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder()
                .url("$baseUrl/api/mobile/notifications")
                .header("Accept", "application/json")
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@runCatching emptyList()
                val obj = JSONObject(res.body?.string().orEmpty())
                PolkaJsonParser.parseNotifications(obj.optJSONArray("notifications"))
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

    suspend fun fetchPasskeys(): Result<List<Pair<String, String>>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder()
                .url("$baseUrl/api/auth/passkey")
                .header("Accept", "application/json")
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("HTTP ${res.code}")
                val arr = JSONObject(res.body?.string().orEmpty()).optJSONArray("passkeys")
                buildList {
                    if (arr != null) {
                        for (i in 0 until arr.length()) {
                            val o = arr.optJSONObject(i) ?: continue
                            val id = o.optStringOrNull("id") ?: continue
                            val dev = o.optStringOrNull("deviceName") ?: "Passkey"
                            add(id to dev)
                        }
                    }
                }
            }
        }
    }

    private val downloadClient = client.newBuilder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(90, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    private fun normalizePdfDownloadUrl(rawUrl: String): String {
        val resolved = if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
            rawUrl
        } else {
            "$baseUrl/${rawUrl.trimStart('/')}"
        }
        val driveMatch = Regex("""drive\.google\.com/file/d/([^/?#]+)""").find(resolved)
        if (driveMatch != null) {
            val id = driveMatch.groupValues[1]
            return "https://drive.usercontent.google.com/download?id=$id&export=download&confirm=t"
        }
        if (resolved.contains("dropbox.com/") && !resolved.contains("dl=1")) {
            return if (resolved.contains("dl=0")) resolved.replace("dl=0", "dl=1")
            else if (resolved.contains("?")) "$resolved&dl=1"
            else "$resolved?dl=1"
        }
        // Avoid double-encoding already percent-encoded URLs (e.g. Cyrillic filenames)
        return resolved.replace(" ", "%20")
    }

    suspend fun downloadToFile(rawUrl: String, destFile: java.io.File): Result<java.io.File> =
        withContext(Dispatchers.IO) {
            runCatching {
                val encodedUrl = normalizePdfDownloadUrl(rawUrl)
                destFile.parentFile?.mkdirs()
                val hostReferer = runCatching {
                    val u = java.net.URL(encodedUrl)
                    "${u.protocol}://${u.host}/"
                }.getOrDefault("$baseUrl/")

                val req = Request.Builder()
                    .url(encodedUrl)
                    .header(
                        "User-Agent",
                        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
                    )
                    .header("Accept", "application/pdf,application/octet-stream,*/*;q=0.8")
                    .header("Referer", hostReferer)
                    .build()
                downloadClient.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) error("Download failed (HTTP ${res.code})")
                    val body = res.body ?: error("Empty response")
                    val tmp = java.io.File(destFile.parentFile, "${destFile.name}.tmp")
                    body.byteStream().use { input ->
                        tmp.outputStream().use { output -> input.copyTo(output) }
                    }
                    // PDF spec allows %PDF- anywhere within the first 1024 bytes
                    val header = ByteArray(1024)
                    val read = tmp.inputStream().use { it.read(header) }
                    val isPdfMagic = read >= 4 && String(header, 0, read, Charsets.ISO_8859_1).contains("%PDF-")
                    if (!isPdfMagic) {
                        tmp.delete()
                        error("NON_PDF_RESPONSE")
                    }
                    if (destFile.exists()) destFile.delete()
                    if (!tmp.renameTo(destFile)) {
                        tmp.copyTo(destFile, overwrite = true)
                        tmp.delete()
                    }
                    destFile
                }
            }
        }

    /** Emits the growing result list as each source answers; cancelling the flow aborts the request. */
    fun searchCatalog(query: String): Flow<List<SearchCandidate>> = callbackFlow {
        val q = URLEncoder.encode(query.trim(), "UTF-8")
        val call = client.newCall(
            Request.Builder()
                .url("$baseUrl/api/import/search?stream=1&q=$q")
                .header("Accept", "text/event-stream")
                .build()
        )
        call.enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                close(e)
            }

            override fun onResponse(call: Call, response: Response) {
                val result = runCatching {
                    response.use { res ->
                        if (!res.isSuccessful) error("Search failed (${res.code})")
                        val source = res.body?.source() ?: error("Empty response")
                        var done = false
                        while (!done) {
                            val line = source.readUtf8Line() ?: error("Search was interrupted")
                            if (!line.startsWith("data: ")) continue
                            val obj = JSONObject(line.removePrefix("data: "))
                            trySend(PolkaJsonParser.parseSearchCandidates(obj.optJSONArray("results")))
                            done = obj.optBoolean("done", false)
                        }
                    }
                }
                close(result.exceptionOrNull())
            }
        })
        awaitClose { call.cancel() }
    }.conflate()

    suspend fun importGame(candidate: SearchCandidate, asWishlist: Boolean): Result<Unit> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject()
                    .put("wishlist", asWishlist)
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
