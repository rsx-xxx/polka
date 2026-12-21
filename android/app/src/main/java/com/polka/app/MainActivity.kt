package com.polka.app

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import com.google.androidbrowserhelper.trusted.LauncherActivity
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Trusted Web Activity (TWA) launcher powered by Android Browser Helper.
 * Runs Polka fullscreen using the device's modern browser engine (Chrome/Brave/Edge),
 * inheriting DNS-over-HTTPS (DoH), WebAuthn Passkeys, Safe Browsing, and native
 * .ics calendar intent handling.
 *
 * Includes an automatic background self-updater that fetches the highest semver release
 * from Polka's /api/app/latest-release (falling back to GitHub Releases), downloads the
 * signed APK, and invokes Android PackageInstaller via FileProvider.
 */
class MainActivity : LauncherActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        checkForAppUpdateInBackground()
    }

    override fun getLaunchingUrl(): Uri {
        val incoming = intent?.data
        val defaultUri = Uri.parse(BuildConfig.POLKA_APP_URL)
        return if (
            incoming != null &&
            incoming.scheme == "https" &&
            incoming.host.equals(defaultUri.host, ignoreCase = true)
        ) {
            incoming
        } else {
            defaultUri
        }
    }

    private data class ReleaseInfo(val tag: String, val version: String, val apkUrl: String?, val htmlUrl: String)

    private fun fetchLatestRelease(): ReleaseInfo? {
        // 1. Primary: Polka server /api/app/latest-release (semver-sorted, works without VPN)
        runCatching {
            val url = URL("${BuildConfig.POLKA_APP_URL.trimEnd('/')}/api/app/latest-release")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
            }
            if (conn.responseCode == 200) {
                val obj = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
                val tag = obj.optString("tag", "")
                val version = obj.optString("version", tag.removePrefix("v"))
                val apkUrl = obj.optString("apkUrl", "").ifBlank { null }
                val htmlUrl = obj.optString("htmlUrl", "")
                if (tag.isNotBlank() && version.isNotBlank()) {
                    return ReleaseInfo(tag, version, apkUrl, htmlUrl)
                }
            }
        }

        // 2. Fallback: GitHub Releases API (highest semver non-prerelease)
        return runCatching {
            val apiUrl = URL("https://api.github.com/repos/${BuildConfig.POLKA_GITHUB_REPO}/releases?per_page=15")
            val conn = (apiUrl.openConnection() as HttpURLConnection).apply {
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
            }
            if (conn.responseCode != 200) return null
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
                val candidate = ReleaseInfo(tag, ver, apkUrl, r.optString("html_url", ""))
                if (best == null || isNewerVersion(candidate.version, best.version)) {
                    best = candidate
                }
            }
            best
        }.getOrNull()
    }

    private fun checkForAppUpdateInBackground() {
        val prefs = getSharedPreferences("polka_updates", MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val lastCheck = prefs.getLong("last_check_ms", 0L)
        if (now - lastCheck < 15 * 60 * 1000L) return
        prefs.edit().putLong("last_check_ms", now).apply()

        Thread {
            try {
                val latest = fetchLatestRelease() ?: return@Thread
                if (!isNewerVersion(latest.version, BuildConfig.VERSION_NAME)) {
                    return@Thread
                }

                val promptedTag = prefs.getString("prompted_tag", null)
                if (promptedTag == latest.tag) return@Thread

                val apkUrl = latest.apkUrl
                if (apkUrl.isNullOrBlank()) {
                    if (latest.htmlUrl.isNotBlank()) openFallbackUrl(latest.htmlUrl, latest.tag)
                    return@Thread
                }

                runOnUiThread {
                    Toast.makeText(
                        applicationContext,
                        "Downloading Polka ${latest.tag}…",
                        Toast.LENGTH_SHORT
                    ).show()
                }

                val updatesDir = File(cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(updatesDir, "polka-${latest.tag}.apk")
                val dlConn = (URL(apkUrl).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = true
                    connectTimeout = 10000
                    readTimeout = 45000
                    setRequestProperty("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
                }
                if (dlConn.responseCode != 200) {
                    openFallbackUrl(apkUrl, latest.tag)
                    return@Thread
                }
                dlConn.inputStream.use { input ->
                    apkFile.outputStream().use { output -> input.copyTo(output) }
                }

                installDownloadedApk(apkFile, latest.tag, apkUrl, prefs)
            } catch (_: Exception) {
                // Silent fail on offline/timeout
            }
        }.start()
    }

    private fun installDownloadedApk(
        apkFile: File,
        tag: String,
        fallbackUrl: String,
        prefs: android.content.SharedPreferences
    ) {
        runOnUiThread {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
                Toast.makeText(
                    applicationContext,
                    "Polka $tag ready — allow installs for automatic updates",
                    Toast.LENGTH_LONG
                ).show()
                val permIntent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:$packageName")
                ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
                runCatching { startActivity(permIntent) }
                    .onFailure { openFallbackUrl(fallbackUrl, tag) }
                return@runOnUiThread
            }

            prefs.edit().putString("prompted_tag", tag).apply()
            val contentUri = FileProvider.getUriForFile(
                applicationContext,
                "$packageName.fileprovider",
                apkFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            Toast.makeText(
                applicationContext,
                "Installing Polka $tag…",
                Toast.LENGTH_SHORT
            ).show()
            runCatching { startActivity(installIntent) }
                .onFailure { openFallbackUrl(fallbackUrl, tag) }
        }
    }

    private fun openFallbackUrl(url: String, tag: String) {
        runOnUiThread {
            Toast.makeText(
                applicationContext,
                "Polka $tag available — opening update",
                Toast.LENGTH_LONG
            ).show()
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            runCatching { startActivity(intent) }
        }
    }

    private fun isNewerVersion(latest: String, current: String): Boolean {
        val lParts = latest.split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val cParts = current.split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val len = maxOf(lParts.size, cParts.size)
        for (i in 0 until len) {
            val l = lParts.getOrElse(i) { 0 }
            val c = cParts.getOrElse(i) { 0 }
            if (l != c) return l > c
        }
        return false
    }
}
