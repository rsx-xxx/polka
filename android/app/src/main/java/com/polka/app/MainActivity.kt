package com.polka.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.polka.app.ui.PolkaApp
import com.polka.app.ui.theme.PolkaTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val initialUsername = intent?.data?.pathSegments?.let { segs ->
            if (segs.size >= 2 && segs[0] == "u") segs[1] else null
        }

        setContent {
            PolkaTheme {
                PolkaApp(initialUsername = initialUsername)
            }
        }
    }
}
