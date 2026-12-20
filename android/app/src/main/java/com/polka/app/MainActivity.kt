package com.polka.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.CalendarContract
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val appUri: Uri by lazy { Uri.parse(BuildConfig.POLKA_APP_URL) }
    private val allowedHost: String by lazy { appUri.host.orEmpty().lowercase() }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = if (result.resultCode == Activity.RESULT_OK) {
                WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            } else {
                null
            }
            filePathCallback?.onReceiveValue(uris)
            filePathCallback = null
        }

    /**
     * Scoped JS bridge exposed only to the trusted HTTPS Polka origin.
     * Lets Game Nights open Android's native Calendar app directly via CalendarContract.
     */
    inner class PolkaAndroidBridge {
        @JavascriptInterface
        fun addToCalendar(
            title: String,
            startMs: Long,
            endMs: Long,
            location: String,
            description: String
        ) {
            runOnUiThread {
                val current = webView.url?.let { Uri.parse(it) } ?: return@runOnUiThread
                if (current.scheme != "https" || current.host?.lowercase() != allowedHost) {
                    return@runOnUiThread
                }
                val safeTitle = title.take(200)
                val safeLocation = location.take(200)
                val safeDesc = description.take(1000)
                val safeEnd = if (endMs > startMs) endMs else startMs + 3 * 60 * 60 * 1000L

                val intent = Intent(Intent.ACTION_INSERT).apply {
                    data = CalendarContract.Events.CONTENT_URI
                    putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startMs)
                    putExtra(CalendarContract.EXTRA_EVENT_END_TIME, safeEnd)
                    putExtra(CalendarContract.Events.TITLE, safeTitle)
                    if (safeLocation.isNotBlank()) {
                        putExtra(CalendarContract.Events.EVENT_LOCATION, safeLocation)
                    }
                    if (safeDesc.isNotBlank()) {
                        putExtra(CalendarContract.Events.DESCRIPTION, safeDesc)
                    }
                }
                try {
                    startActivity(intent)
                } catch (_: ActivityNotFoundException) {
                    // No calendar app installed
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.parseColor("#0C0C0E")),
            navigationBarStyle = SystemBarStyle.dark(Color.parseColor("#0C0C0E"))
        )
        super.onCreate(savedInstanceState)

        val bgColor = Color.parseColor("#0C0C0E")

        webView = WebView(this).apply {
            setBackgroundColor(bgColor)
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                // Security hardening: disable local file/content URI access and mixed content
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                safeBrowsingEnabled = true
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
            }

            if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
                WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, true)
            }

            val cm = CookieManager.getInstance()
            cm.setAcceptCookie(true)
            cm.setAcceptThirdPartyCookies(this, false)

            addJavascriptInterface(PolkaAndroidBridge(), "PolkaAndroid")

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
                    return try {
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (_: ActivityNotFoundException) {
                        filePathCallback = null
                        false
                    }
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
                    val scheme = uri.scheme?.lowercase().orEmpty()
                    val host = uri.host?.lowercase().orEmpty()

                    // Keep trusted HTTPS first-party navigation inside WebView (except PDFs / ICS downloads)
                    if (scheme == "https" && host == allowedHost) {
                        val path = uri.path.orEmpty().lowercase()
                        if (path.endsWith(".pdf") || path.endsWith(".ics")) {
                            openExternalSafely(uri)
                            return true
                        }
                        return false
                    }

                    // Strict scheme allowlist for external links (blocks intent://, file://, javascript:)
                    if (scheme == "https" || scheme == "http" || scheme == "mailto") {
                        openExternalSafely(uri)
                    }
                    return true
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame != true) return
                    swipeRefresh.isRefreshing = false
                    val desc = error?.description?.toString().orEmpty()
                    val failingUrl = request.url?.toString().orEmpty()
                    val html = """
                        <!doctype html>
                        <html>
                        <head>
                          <meta name="viewport" content="width=device-width,initial-scale=1"/>
                          <style>
                            body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
                                 background:#0C0C0E;color:#F4F4F5;font-family:system-ui,-apple-system,sans-serif;padding:24px;}
                            .card{max-width:340px;width:100%;background:#18181B;border:1px solid #27272A;
                                  border-radius:16px;padding:24px;text-align:center;}
                            h1{font-size:18px;margin:0 0 8px;color:#E5A94C;}
                            p{font-size:13px;color:#A1A1AA;margin:0 0 16px;line-height:1.5;word-break:break-word;}
                            code{display:block;font-size:11px;color:#71717A;margin-bottom:18px;}
                            button{background:#E5A94C;color:#0C0C0E;border:0;border-radius:10px;
                                   padding:10px 20px;font-weight:600;font-size:14px;cursor:pointer;}
                          </style>
                        </head>
                        <body>
                          <div class="card">
                            <h1>Connection issue</h1>
                            <p>Could not reach Polka server. Check internet or VPN and try again.</p>
                            <code>${android.text.TextUtils.htmlEncode(desc)}<br/>${android.text.TextUtils.htmlEncode(failingUrl)}</code>
                            <button onclick="window.location.href='${BuildConfig.POLKA_APP_URL}'">Retry</button>
                          </div>
                        </body>
                        </html>
                    """.trimIndent()
                    view?.loadDataWithBaseURL(BuildConfig.POLKA_APP_URL, html, "text/html", "UTF-8", null)
                }
            }

            loadUrl(BuildConfig.POLKA_APP_URL)
        }

        swipeRefresh = SwipeRefreshLayout(this).apply {
            setBackgroundColor(bgColor)
            setColorSchemeColors(Color.parseColor("#E5A94C"))
            setProgressBackgroundColorSchemeColor(Color.parseColor("#18181B"))
            setOnRefreshListener {
                if (webView.url.isNullOrBlank() || webView.url == "about:blank") {
                    webView.loadUrl(BuildConfig.POLKA_APP_URL)
                } else {
                    webView.reload()
                }
            }
            addView(webView)
        }

        // Respect Android 15/16 edge-to-edge system bars & keyboard insets
        ViewCompat.setOnApplyWindowInsetsListener(swipeRefresh) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime()
            )
            v.updatePadding(
                left = bars.left,
                top = bars.top,
                right = bars.right,
                bottom = bars.bottom
            )
            insets
        }

        setContentView(swipeRefresh)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        checkForGithubUpdate()
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }

    private fun openExternalSafely(uri: Uri) {
        try {
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                addCategory(Intent.CATEGORY_BROWSABLE)
            }
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            // No handler available
        }
    }

    private fun checkForGithubUpdate() {
        thread {
            try {
                val apiUrl = URL(
                    "https://api.github.com/repos/${BuildConfig.POLKA_GITHUB_REPO}/releases?per_page=1"
                )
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

                val releaseUrl = json.optString("html_url")
                if (!releaseUrl.startsWith("https://github.com/")) return@thread

                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    AlertDialog.Builder(this)
                        .setTitle("Polka v$latestTag available")
                        .setMessage("Open GitHub Releases to download the latest Polka APK?")
                        .setPositiveButton("Download") { _, _ ->
                            openExternalSafely(Uri.parse(releaseUrl))
                        }
                        .setNegativeButton("Later", null)
                        .show()
                }
            } catch (_: Exception) {
                // Silent fallback when offline
            }
        }
    }
}
