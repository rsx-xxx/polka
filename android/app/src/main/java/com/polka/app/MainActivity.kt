package com.polka.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.polka.app.data.PolkaApi
import com.polka.app.ui.DeepLink
import com.polka.app.ui.PolkaApp
import com.polka.app.ui.openInCustomTab
import com.polka.app.ui.theme.PolkaTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    companion object {
        const val NOTIF_CHANNEL_ID = "polka_activity"
    }

    private var authEpoch by mutableIntStateOf(0)
    private var deepLinkUsername by mutableStateOf<String?>(null)
    private var deepLink by mutableStateOf<DeepLink?>(null)
    private var pendingInviteLink by mutableStateOf<String?>(null)

    private val requestNotifPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { /* Permission result handled gracefully by system */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        ensureNotificationChannel()
        requestNotificationPermissionIfNeeded()
        handleIncomingIntent(intent)

        setContent {
            val prefs = remember { getSharedPreferences("polka_prefs", MODE_PRIVATE) }
            var appTheme by remember { mutableStateOf(prefs.getString("app_theme", "system") ?: "system") }
            val systemDark = isSystemInDarkTheme()
            val darkTheme = when (appTheme) {
                "dark" -> true
                "light" -> false
                else -> systemDark
            }

            LaunchedEffect(darkTheme) {
                val barStyle = if (darkTheme) {
                    SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                } else {
                    SystemBarStyle.light(
                        android.graphics.Color.TRANSPARENT,
                        android.graphics.Color.TRANSPARENT,
                    )
                }
                enableEdgeToEdge(statusBarStyle = barStyle, navigationBarStyle = barStyle)
            }

            PolkaTheme(darkTheme = darkTheme) {
                PolkaApp(
                    initialUsername = deepLinkUsername,
                    authEpoch = authEpoch,
                    deepLink = deepLink,
                    onConsumeDeepLink = { deepLink = null },
                    appTheme = appTheme,
                    onThemeChange = { next ->
                        appTheme = next
                        prefs.edit().putString("app_theme", next).apply()
                    },
                    pendingInviteLink = pendingInviteLink,
                    onConsumeInviteLink = { pendingInviteLink = null },
                )
            }
        }
    }

    private fun ensureNotificationChannel() {
        val mgr = getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            NOTIF_CHANNEL_ID,
            "Comments & Likes",
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = "Notifications for new comments, replies, and likes on your shelf"
        }
        mgr.createNotificationChannel(channel)
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                requestNotifPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    private fun handleIncomingIntent(intent: Intent?) {
        val uri = intent?.data ?: return
        if (uri.scheme == "polka" && uri.host == "auth") {
            val token = uri.getQueryParameter("token")
            val username = uri.getQueryParameter("username")
            if (!token.isNullOrBlank()) {
                PolkaApi(applicationContext).setSessionToken(token)
                deepLinkUsername = username?.takeIf { it.isNotBlank() }
                authEpoch++
                Toast.makeText(
                    this,
                    if (!username.isNullOrBlank()) "Signed in as @$username" else "Signed in",
                    Toast.LENGTH_SHORT
                ).show()
            }
            return
        }

        val connectLink = PolkaApi.parseConnectLink(uri.toString())
        if (connectLink != null || (uri.scheme == "polka" && uri.host == "connect")) {
            if (connectLink != null) {
                val (server, token) = connectLink
                lifecycleScope.launch {
                    PolkaApi(applicationContext).exchangeConnectToken(server, token)
                        .onSuccess { username ->
                            deepLinkUsername = username.takeIf { it.isNotBlank() }
                            authEpoch++
                            Toast.makeText(
                                this@MainActivity,
                                if (username.isNotBlank()) "Connected as @$username" else "Connected to Polka cloud",
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                        .onFailure { err ->
                            Toast.makeText(
                                this@MainActivity,
                                err.message ?: "Connect link expired",
                                Toast.LENGTH_LONG
                            ).show()
                        }
                }
            }
            return
        }

        if (uri.scheme == "polka" && uri.host == "join") {
            pendingInviteLink = uri.toString()
            return
        }

        val segs = uri.pathSegments
        if (segs.size >= 2 && segs[0] == "join") {
            pendingInviteLink = uri.toString()
            return
        }
        val link = when {
            segs.size < 2 -> null
            segs[0] == "u" -> DeepLink(uri.toString(), username = segs[1], gameSlug = uri.getQueryParameter("game"))
            segs[0] == "night" -> DeepLink(uri.toString(), nightSlug = segs[1])
            else -> null
        } ?: return
        // Without a connected account the app has no shelves to show, but the website does
        if (PolkaApi(applicationContext).isCloudConnected()) deepLink = link else openInCustomTab(this, link.url)
    }
}
