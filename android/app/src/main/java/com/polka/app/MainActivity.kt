package com.polka.app

import android.net.Uri
import com.google.androidbrowserhelper.trusted.LauncherActivity

/**
 * Trusted Web Activity (TWA) launcher powered by Android Browser Helper.
 * Runs Polka fullscreen using the device's modern browser engine (Chrome/Brave/Edge),
 * inheriting DNS-over-HTTPS (DoH), WebAuthn Passkeys, Safe Browsing, and native
 * .ics calendar intent handling.
 */
class MainActivity : LauncherActivity() {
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
}
