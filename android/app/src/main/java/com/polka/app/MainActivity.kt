package com.polka.app

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polka.app.data.PolkaApi
import com.polka.app.ui.PolkaApp
import com.polka.app.ui.theme.PolkaTheme

class MainActivity : ComponentActivity() {
    private var authEpoch by mutableIntStateOf(0)
    private var deepLinkUsername by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        handleIncomingIntent(intent)

        setContent {
            PolkaTheme {
                PolkaApp(
                    initialUsername = deepLinkUsername,
                    authEpoch = authEpoch,
                )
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

        val segs = uri.pathSegments
        if (segs.size >= 2 && segs[0] == "u") {
            deepLinkUsername = segs[1]
        }
    }
}
