package com.polka.app

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import com.google.androidbrowserhelper.trusted.LauncherActivity
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

/**
 * Trusted Web Activity (TWA) launcher powered by Android Browser Helper.
 * Runs Polka fullscreen using the device's modern browser engine (Chrome/Brave/Edge),
 * inheriting DNS-over-HTTPS (DoH), WebAuthn Passkeys, Safe Browsing, and native
 * .ics calendar intent handling.
 *
 * Includes a lightweight background auto-update check against GitHub Releases.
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

    private fun checkForAppUpdateInBackground() {
        val prefs = getSharedPreferences("polka_updates", MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val lastCheck = prefs.getLong("last_check_ms", 0L)
        if (now - lastCheck < 6 * 60 * 60 * 1000L) return
        prefs.edit().putLong("last_check_ms", now).apply()

        Thread {
            try {
                val url = URL("https://api.github.com/repos/${BuildConfig.POLKA_GITHUB_REPO}/releases?per_page=1")
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "polka-android/${BuildConfig.VERSION_NAME}")
                }
                if (conn.responseCode != 200) return@Thread
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val arr = JSONArray(body)
                if (arr.length() == 0) return@Thread

                val latest = arr.getJSONObject(0)
                val tag = latest.optString("tag_name", "")
                val latestVersion = tag.removePrefix("v")
                if (latestVersion.isBlank() || !isNewerVersion(latestVersion, BuildConfig.VERSION_NAME)) {
                    return@Thread
                }

                val promptedTag = prefs.getString("prompted_tag", null)
                if (promptedTag == tag) return@Thread

                val assets = latest.optJSONArray("assets")
                var apkUrl: String? = null
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val a = assets.getJSONObject(i)
                        if (a.optString("name").endsWith(".apk")) {
                            apkUrl = a.optString("browser_download_url")
                            break
                        }
                    }
                }
                val downloadUrl = apkUrl ?: latest.optString("html_url", "").takeIf { it.isNotBlank() } ?: return@Thread
                prefs.edit().putString("prompted_tag", tag).apply()

                runOnUiThread {
                    Toast.makeText(
                        applicationContext,
                        "Polka $tag available — opening update",
                        Toast.LENGTH_LONG
                    ).show()
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(downloadUrl)).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    runCatching { startActivity(intent) }
                }
            } catch (_: Exception) {
                // Silent fail on offline/timeout
            }
        }.start()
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
