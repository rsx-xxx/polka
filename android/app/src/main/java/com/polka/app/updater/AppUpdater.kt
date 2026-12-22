package com.polka.app.updater

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import com.polka.app.BuildConfig
import com.polka.app.data.PolkaServer
import com.polka.app.data.ReleaseInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

object AppUpdater {
    suspend fun fetchLatestRelease(): ReleaseInfo? = withContext(Dispatchers.IO) {
        // 1. Primary: Polka server /api/app/latest-release (uncached, strictly highest semver)
        runCatching {
            val url = URL("${PolkaServer.baseUrl}/api/app/latest-release")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
            }
            if (conn.responseCode == 200) {
                val obj = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
                val tag = obj.optString("tag", "")
                val ver = obj.optString("version", tag.removePrefix("v"))
                val apkUrl = obj.optString("apkUrl", "").ifBlank { null }
                val htmlUrl = obj.optString("htmlUrl", "")
                if (tag.isNotBlank() && ver.isNotBlank()) {
                    return@withContext ReleaseInfo(tag, ver, apkUrl, htmlUrl)
                }
            }
        }

        // 2. Fallback: GitHub Releases API (highest semver non-draft)
        runCatching {
            val apiUrl = URL("https://api.github.com/repos/${BuildConfig.POLKA_GITHUB_REPO}/releases?per_page=20")
            val conn = (apiUrl.openConnection() as HttpURLConnection).apply {
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
            }
            if (conn.responseCode != 200) return@withContext null
            val arr = JSONArray(conn.inputStream.bufferedReader().use { it.readText() })
            var best: ReleaseInfo? = null
            for (i in 0 until arr.length()) {
                val r = arr.getJSONObject(i)
                if (r.optBoolean("draft", false)) continue
                val tag = r.optString("tag_name", "")
                val ver = tag.removePrefix("v")
                if (ver.isBlank()) continue
                val assets = r.optJSONArray("assets")
                var apkUrl: String? = null
                if (assets != null) {
                    for (j in 0 until assets.length()) {
                        val a = assets.getJSONObject(j)
                        if (a.optString("name").endsWith(".apk")) {
                            apkUrl = a.optString("browser_download_url")
                            break
                        }
                    }
                }
                val cand = ReleaseInfo(tag, ver, apkUrl, r.optString("html_url", ""))
                if (best == null || isNewerVersion(cand.version, best.version)) {
                    best = cand
                }
            }
            best
        }.getOrNull()
    }

    suspend fun downloadAndInstall(context: Context, release: ReleaseInfo): Result<Unit> =
        withContext(Dispatchers.IO) {
            runCatching {
                val apkUrl = release.apkUrl ?: error("No APK asset found for ${release.tag}")
                val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(updatesDir, "polka-${release.tag}.apk")
                if (!apkFile.exists() || apkFile.length() < 100_000L) {
                    val conn = (URL(apkUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = true
                        connectTimeout = 15000
                        readTimeout = 30000
                        setRequestProperty("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
                    }
                    if (conn.responseCode !in 200..299) {
                        error("Download failed (HTTP ${conn.responseCode})")
                    }
                    conn.inputStream.use { input ->
                        apkFile.outputStream().use { output -> input.copyTo(output) }
                    }
                }

                withContext(Dispatchers.Main) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                        !context.packageManager.canRequestPackageInstalls()
                    ) {
                        Toast.makeText(
                            context,
                            "Allow 'Install unknown apps' for Polka, then tap Update again",
                            Toast.LENGTH_LONG
                        ).show()
                        val settingsIntent = Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:${context.packageName}")
                        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(settingsIntent)
                    } else {
                        val contentUri = FileProvider.getUriForFile(
                            context,
                            "${context.packageName}.fileprovider",
                            apkFile
                        )
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(contentUri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        context.startActivity(installIntent)
                    }
                }
            }
        }

    fun isNewerVersion(remote: String, local: String): Boolean {
        val r = remote.split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val l = local.split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val maxLen = maxOf(r.size, l.size)
        for (i in 0 until maxLen) {
            val rv = r.getOrElse(i) { 0 }
            val lv = l.getOrElse(i) { 0 }
            if (rv != lv) return rv > lv
        }
        return false
    }
}
