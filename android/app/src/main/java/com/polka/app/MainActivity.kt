package com.polka.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = if (result.resultCode == Activity.RESULT_OK) {
                WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            } else null
            filePathCallback?.onReceiveValue(uris)
            filePathCallback = null
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#0C0C0E")

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0C0C0E"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.mediaPlaybackRequiresUserGesture = false

            val cm = CookieManager.getInstance()
            cm.setAcceptCookie(true)
            cm.setAcceptThirdPartyCookies(this, true)

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    callback: ValueCallback<Array<Uri>>?,
                    params: FileChooserParams?
                ): Boolean {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = callback
                    val intent = params?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    fileChooserLauncher.launch(intent)
                    return true
                }
            }

            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    swipeRefresh.isRefreshing = false
                    CookieManager.getInstance().flush()
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    val appHost = Uri.parse(BuildConfig.POLKA_APP_URL).host
                    if (uri.host != appHost || uri.path?.endsWith(".pdf", ignoreCase = true) == true) {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        return true
                    }
                    return false
                }
            }
            loadUrl(BuildConfig.POLKA_APP_URL)
        }

        swipeRefresh = SwipeRefreshLayout(this).apply {
            setOnRefreshListener { webView.reload() }
            addView(webView)
        }
        setContentView(swipeRefresh)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        checkForGithubUpdate()
    }

    private fun checkForGithubUpdate() {
        thread {
            try {
                // Uses /releases?per_page=1 so prereleases (v0.0.x) also auto-update
                val apiUrl = URL("https://api.github.com/repos/${BuildConfig.POLKA_GITHUB_REPO}/releases?per_page=1")
                val conn = (apiUrl.openConnection() as HttpURLConnection).apply {
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "Polka-Android/${BuildConfig.VERSION_NAME}")
                    connectTimeout = 5000
                    readTimeout = 5000
                }
                if (conn.responseCode != 200) return@thread
                val arr = JSONArray(conn.inputStream.bufferedReader().readText())
                if (arr.length() == 0) return@thread
                val json = arr.getJSONObject(0)
                val latestTag = json.optString("tag_name").removePrefix("v")
                if (latestTag.isBlank() || latestTag == BuildConfig.VERSION_NAME) return@thread

                val assets = json.optJSONArray("assets") ?: return@thread
                var apkUrl: String? = null
                for (i in 0 until assets.length()) {
                    val a = assets.getJSONObject(i)
                    if (a.optString("name").endsWith(".apk")) {
                        apkUrl = a.optString("browser_download_url")
                        break
                    }
                }
                if (apkUrl.isNullOrBlank()) return@thread

                runOnUiThread {
                    AlertDialog.Builder(this)
                        .setTitle("Polka v$latestTag available")
                        .setMessage("Download and install the latest Polka update?")
                        .setPositiveButton("Update") { _, _ -> downloadAndInstallApk(apkUrl) }
                        .setNegativeButton("Later", null)
                        .show()
                }
            } catch (_: Exception) {
                // Silent fallback when offline
            }
        }
    }

    private fun downloadAndInstallApk(apkUrl: String) {
        thread {
            try {
                val dir = File(cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(dir, "polka-update.apk")
                URL(apkUrl).openStream().use { input ->
                    apkFile.outputStream().use { output -> input.copyTo(output) }
                }
                val uri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", apkFile)
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                runOnUiThread { startActivity(installIntent) }
            } catch (_: Exception) {
                // Ignore download errors
            }
        }
    }
}
