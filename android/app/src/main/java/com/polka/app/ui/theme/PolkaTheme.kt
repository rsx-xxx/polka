package com.polka.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val AmberAccent = Color(0xFFE5A94C)
private val AmberAccentDark = Color(0xFFB87A1F)

private val PolkaDarkColors = darkColorScheme(
    primary = AmberAccent,
    onPrimary = Color(0xFF14110B),
    primaryContainer = Color(0xFF332613),
    onPrimaryContainer = Color(0xFFFFDFA6),
    secondary = Color(0xFF9CA3AF),
    onSecondary = Color(0xFF111114),
    background = Color(0xFF0E0E10),
    onBackground = Color(0xFFF4F4F5),
    surface = Color(0xFF16161A),
    onSurface = Color(0xFFF4F4F5),
    surfaceVariant = Color(0xFF1F1F24),
    onSurfaceVariant = Color(0xFFA1A1AA),
    outline = Color(0xFF2E2E36),
)

private val PolkaLightColors = lightColorScheme(
    primary = AmberAccentDark,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFFFF1D6),
    onPrimaryContainer = Color(0xFF422905),
    secondary = Color(0xFF52525B),
    onSecondary = Color.White,
    background = Color(0xFFFAF8F5),
    onBackground = Color(0xFF18181B),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF18181B),
    surfaceVariant = Color(0xFFF1ECE4),
    onSurfaceVariant = Color(0xFF52525B),
    outline = Color(0xFFE2DDD5),
)

@Composable
fun PolkaTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) PolkaDarkColors else PolkaLightColors,
        content = content,
    )
}
