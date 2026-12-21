package com.polka.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

data class ExtractedYouTubeStream(
    val streamUrl: String,
    val isHls: Boolean,
    val userAgent: String,
    val title: String? = null,
)

/**
 * Resolves direct playable YouTube video streams on-device using YouTube's InnerTube
 * player API with ReVanced / NewPipe client spoofing (ANDROID_VR, IOS, ANDROID),
 * running from the user's own device IP so playback works natively inside Media3 ExoPlayer
 * with zero ads and zero WebView Error 153.
 */
object YouTubeStreamExtractor {
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    private data class InnerTubeClient(
        val name: String,
        val version: String,
        val userAgent: String,
        val extraContext: Map<String, Any>,
    )

    private val clients = listOf(
        // ANDROID_VR (used by ReVanced / Morphe spoof-video-streams): returns direct unencrypted MP4 + HLS
        InnerTubeClient(
            name = "ANDROID_VR",
            version = "1.60.19",
            userAgent = "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
            extraContext = mapOf(
                "deviceMake" to "Oculus",
                "deviceModel" to "Quest 3",
                "androidSdkVersion" to 32,
                "osName" to "Android",
                "osVersion" to "12L",
            ),
        ),
        // IOS client: returns direct adaptive HLS manifest (hlsManifestUrl) without PO-token cipher
        InnerTubeClient(
            name = "IOS",
            version = "20.10.4",
            userAgent = "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
            extraContext = mapOf(
                "deviceMake" to "Apple",
                "deviceModel" to "iPhone16,2",
                "osName" to "iPhone",
                "osVersion" to "18.3.2.22D82",
            ),
        ),
        // ANDROID fallback
        InnerTubeClient(
            name = "ANDROID",
            version = "20.10.38",
            userAgent = "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
            extraContext = mapOf(
                "androidSdkVersion" to 34,
                "osName" to "Android",
                "osVersion" to "14",
            ),
        ),
    )

    suspend fun extract(videoId: String): Result<ExtractedYouTubeStream> = withContext(Dispatchers.IO) {
        var lastError: String? = null
        for (profile in clients) {
            val attempt = runCatching { queryInnerTube(videoId, profile) }
            val stream = attempt.getOrNull()
            if (stream != null) return@withContext Result.success(stream)
            lastError = attempt.exceptionOrNull()?.message ?: lastError
        }
        // Fallback to public Piped API instances if InnerTube rejects the video
        val pipedInstances = listOf(
            "https://pipedapi.kavin.rocks",
            "https://api.piped.private.coffee",
        )
        for (base in pipedInstances) {
            val attempt = runCatching { queryPiped(base, videoId) }
            val stream = attempt.getOrNull()
            if (stream != null) return@withContext Result.success(stream)
        }
        Result.failure(IllegalStateException(lastError ?: "Could not extract playable stream"))
    }

    private fun queryInnerTube(videoId: String, profile: InnerTubeClient): ExtractedYouTubeStream {
        val clientObj = JSONObject()
            .put("clientName", profile.name)
            .put("clientVersion", profile.version)
            .put("hl", "en")
            .put("gl", "US")
        profile.extraContext.forEach { (k, v) -> clientObj.put(k, v) }

        val body = JSONObject()
            .put("videoId", videoId)
            .put("contentCheckOk", true)
            .put("racyCheckOk", true)
            .put("context", JSONObject().put("client", clientObj))

        val req = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
            .header("User-Agent", profile.userAgent)
            .header("Content-Type", "application/json")
            .header("Origin", "https://www.youtube.com")
            .post(body.toString().toRequestBody(jsonMediaType))
            .build()

        client.newCall(req).execute().use { res ->
            val raw = res.body?.string().orEmpty()
            if (!res.isSuccessful) error("InnerTube ${profile.name} HTTP ${res.code}")
            val json = JSONObject(raw)
            val status = json.optJSONObject("playabilityStatus")?.optString("status").orEmpty()
            if (status != "OK") {
                val reason = json.optJSONObject("playabilityStatus")?.optString("reason").orEmpty()
                error("InnerTube ${profile.name} $status: $reason")
            }

            val streamingData = json.optJSONObject("streamingData")
                ?: error("No streamingData from ${profile.name}")
            val title = json.optJSONObject("videoDetails")?.optStringOrNull("title")

            // Prefer HLS manifest (adaptive bitrate + audio+video always synced)
            val hlsUrl = streamingData.optStringOrNull("hlsManifestUrl")
            if (!hlsUrl.isNullOrBlank()) {
                return ExtractedYouTubeStream(
                    streamUrl = hlsUrl,
                    isHls = true,
                    userAgent = profile.userAgent,
                    title = title,
                )
            }

            // Otherwise pick the highest-quality muxed progressive MP4 stream (audio + video)
            val formats = streamingData.optJSONArray("formats")
            var bestUrl: String? = null
            var bestHeight = -1
            if (formats != null) {
                for (i in 0 until formats.length()) {
                    val f = formats.optJSONObject(i) ?: continue
                    val url = f.optStringOrNull("url") ?: continue
                    val mime = f.optString("mimeType")
                    val height = f.optInt("height", 0)
                    val score = height + if (mime.contains("mp4", ignoreCase = true)) 100 else 0
                    if (score > bestHeight) {
                        bestHeight = score
                        bestUrl = url
                    }
                }
            }
            if (!bestUrl.isNullOrBlank()) {
                return ExtractedYouTubeStream(
                    streamUrl = bestUrl,
                    isHls = false,
                    userAgent = profile.userAgent,
                    title = title,
                )
            }
            error("No direct stream URL in ${profile.name}")
        }
    }

    private fun queryPiped(base: String, videoId: String): ExtractedYouTubeStream {
        val req = Request.Builder()
            .url("$base/streams/$videoId")
            .header("Accept", "application/json")
            .build()
        client.newCall(req).execute().use { res ->
            if (!res.isSuccessful) error("Piped HTTP ${res.code}")
            val json = JSONObject(res.body?.string().orEmpty())
            val hls = json.optStringOrNull("hls")
            if (!hls.isNullOrBlank()) {
                return ExtractedYouTubeStream(
                    streamUrl = hls,
                    isHls = true,
                    userAgent = "PolkaAndroid/1.0",
                    title = json.optStringOrNull("title"),
                )
            }
            val streams = json.optJSONArray("videoStreams")
            if (streams != null) {
                for (i in 0 until streams.length()) {
                    val s = streams.optJSONObject(i) ?: continue
                    if (!s.optBoolean("videoOnly", true)) {
                        val u = s.optStringOrNull("url")
                        if (!u.isNullOrBlank()) {
                            return ExtractedYouTubeStream(
                                streamUrl = u,
                                isHls = false,
                                userAgent = "PolkaAndroid/1.0",
                                title = json.optStringOrNull("title"),
                            )
                        }
                    }
                }
            }
            error("No playable stream in Piped response")
        }
    }
}
