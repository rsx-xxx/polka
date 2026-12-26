package com.polka.app.ui

import android.Manifest
import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.polka.app.MainActivity
import com.polka.app.data.NotificationItem
import kotlinx.coroutines.delay
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Casino
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Comment
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.StickyNote2
import androidx.compose.material.icons.filled.Style
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.ThumbUp
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import coil.compose.AsyncImage
import com.polka.app.BuildConfig
import com.polka.app.data.CommentItem
import com.polka.app.data.EventItem
import com.polka.app.data.ExpansionItem
import com.polka.app.data.FriendGameStatus
import com.polka.app.data.GameItem
import com.polka.app.data.LikeState
import com.polka.app.data.PolkaApi
import com.polka.app.data.PolkaUser
import com.polka.app.data.ReleaseInfo
import com.polka.app.data.Material
import com.polka.app.data.NightTable
import com.polka.app.data.MaterialKind
import com.polka.app.data.RulebookItem
import com.polka.app.data.curateMaterials
import com.polka.app.data.expansionTitle
import com.polka.app.data.splitMaterials
import com.polka.app.data.youTubeVideoId
import com.polka.app.data.SearchCandidate
import com.polka.app.data.ShelfPayload
import com.polka.app.data.ShelfSummary
import com.polka.app.data.computeEffectivePlayers
import com.polka.app.data.SleeveSpec
import com.polka.app.data.aggregateSleeves
import com.polka.app.updater.AppUpdater
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import kotlinx.coroutines.flow.catch
import com.polka.app.data.coverThumb
import kotlinx.coroutines.launch
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import kotlin.math.max

private val LocalAppLang = compositionLocalOf { "en" }

@Composable
private fun tr(en: String, ru: String): String = if (LocalAppLang.current == "ru") ru else en

private val D20Icon: ImageVector by lazy {
    ImageVector.Builder(
        name = "D20",
        defaultWidth = 24.dp,
        defaultHeight = 24.dp,
        viewportWidth = 24f,
        viewportHeight = 24f,
    ).apply {
        val stroke = SolidColor(Color.Black)
        // Outer icosahedron hexagon
        path(
            fill = null,
            stroke = stroke,
            strokeLineWidth = 1.7f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
            pathFillType = PathFillType.NonZero,
        ) {
            moveTo(12f, 2f)
            lineTo(20.6f, 7f)
            lineTo(20.6f, 17f)
            lineTo(12f, 22f)
            lineTo(3.4f, 17f)
            lineTo(3.4f, 7f)
            close()
        }
        // Center D20 triangle
        path(
            fill = null,
            stroke = stroke,
            strokeLineWidth = 1.5f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        ) {
            moveTo(12f, 6.2f)
            lineTo(17.1f, 15.2f)
            lineTo(6.9f, 15.2f)
            close()
        }
        // Facet lines connecting outer vertices to inner triangle
        path(
            fill = null,
            stroke = stroke,
            strokeLineWidth = 1.35f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        ) {
            moveTo(12f, 2f); lineTo(12f, 6.2f)
            moveTo(20.6f, 7f); lineTo(12f, 6.2f)
            moveTo(3.4f, 7f); lineTo(12f, 6.2f)
            moveTo(20.6f, 7f); lineTo(17.1f, 15.2f)
            moveTo(20.6f, 17f); lineTo(17.1f, 15.2f)
            moveTo(12f, 22f); lineTo(17.1f, 15.2f)
            moveTo(12f, 22f); lineTo(6.9f, 15.2f)
            moveTo(3.4f, 17f); lineTo(6.9f, 15.2f)
            moveTo(3.4f, 7f); lineTo(6.9f, 15.2f)
        }
    }.build()
}

private enum class BottomTab(val label: String) {
    Shelf("Shelf"),
    Wishlist("Wishlist"),
    Nights("Nights"),
    Notifications("Alerts"),
    Account("Account"),
}

private fun postPolkaSystemNotification(context: Context, item: NotificationItem) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) return
    }
    val title = when (item.type) {
        "like" -> "${item.actorDisplayName} liked ${item.gameTitle}"
        "reply" -> "${item.actorDisplayName} replied on ${item.gameTitle}"
        else -> "${item.actorDisplayName} commented on ${item.gameTitle}"
    }
    val text = item.body?.take(120) ?: item.gameTitle
    val openIntent = Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pending = PendingIntent.getActivity(
        context,
        item.id.hashCode(),
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val notif = NotificationCompat.Builder(context, MainActivity.NOTIF_CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(title)
        .setContentText(text)
        .setAutoCancel(true)
        .setContentIntent(pending)
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .build()
    runCatching {
        NotificationManagerCompat.from(context).notify(item.id.hashCode(), notif)
    }
}

/** A link to a shelf, one of its games, or a game night. */
data class DeepLink(
    val url: String,
    val username: String? = null,
    val gameSlug: String? = null,
    val nightSlug: String? = null,
)

internal fun openInCustomTab(context: Context, url: String) {
    runCatching {
        val tab = CustomTabsIntent.Builder().setShowTitle(true).build()
        // Names the browser, or Android would hand our own links straight back to this app
        tab.intent.setPackage(CustomTabsClient.getPackageName(context, null))
        tab.launchUrl(context, Uri.parse(url))
    }.onFailure {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }
}

private fun openYouTubeNative(context: Context, videoId: String) {
    val appIntent = Intent(Intent.ACTION_VIEW, Uri.parse("vnd.youtube:$videoId"))
    val webIntent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=$videoId"))
    runCatching {
        context.startActivity(appIntent)
    }.onFailure {
        context.startActivity(webIntent)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PolkaApp(
    initialUsername: String? = null,
    authEpoch: Int = 0,
    deepLink: DeepLink? = null,
    onConsumeDeepLink: () -> Unit = {},
    appTheme: String = "system",
    onThemeChange: (String) -> Unit = {},
    pendingInviteLink: String? = null,
    onConsumeInviteLink: () -> Unit = {},
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember { PolkaApi(context.applicationContext) }
    val prefs = remember { context.getSharedPreferences("polka_prefs", Context.MODE_PRIVATE) }

    var appLang by remember { mutableStateOf(prefs.getString("app_lang", "en") ?: "en") }
    var cloudConnected by remember(authEpoch) { mutableStateOf(api.isCloudConnected()) }

    if (!cloudConnected) {
        CompositionLocalProvider(LocalAppLang provides appLang) {
            LocalModeScreen(
                api = api,
                appLang = appLang,
                pendingInviteLink = pendingInviteLink,
                onConsumeInviteLink = onConsumeInviteLink,
                onCloudConnected = { cloudConnected = true },
            )
        }
        return
    }
    var activeTab by remember { mutableStateOf(BottomTab.Shelf) }
    var selectedUsername by remember(initialUsername) { mutableStateOf(initialUsername) }
    var payload by remember { mutableStateOf(api.loadCachedShelf(initialUsername)) }
    var loading by remember { mutableStateOf(payload == null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var selectedGame by remember { mutableStateOf<GameItem?>(null) }
    var gameToRemove by remember { mutableStateOf<GameItem?>(null) }
    var selectedEvent by remember { mutableStateOf<EventItem?>(null) }
    var showAddGameDialog by remember { mutableStateOf(false) }
    var showCreateNightDialog by remember { mutableStateOf(false) }

    // In-app update state
    var availableUpdate by remember { mutableStateOf<ReleaseInfo?>(null) }
    var downloadingUpdate by remember { mutableStateOf(false) }
    var notifications by remember { mutableStateOf<List<NotificationItem>>(emptyList()) }
    var lastSeenNotifId by remember { mutableStateOf(prefs.getString("last_seen_notif_id", null)) }
    val hasUnreadNotifs = remember(notifications, lastSeenNotifId) {
        val newest = notifications.firstOrNull()?.id
        newest != null && newest != lastSeenNotifId
    }

    LaunchedEffect(payload?.viewer?.id) {
        val viewerId = payload?.viewer?.id ?: return@LaunchedEffect
        while (true) {
            api.fetchNotifications().onSuccess { list ->
                val newest = list.firstOrNull()
                if (newest != null) {
                    val prevNotified = prefs.getString("last_notified_id_$viewerId", null)
                    if (prevNotified != null && prevNotified != newest.id) {
                        val fresh = list.takeWhile { it.id != prevNotified }.take(3)
                        fresh.reversed().forEach { postPolkaSystemNotification(context, it) }
                    }
                    prefs.edit().putString("last_notified_id_$viewerId", newest.id).apply()
                }
                notifications = list
            }
            delay(45_000L)
        }
    }

    fun refreshShelf(username: String? = selectedUsername, openNight: String? = null) {
        val shelfAtStart = selectedUsername
        scope.launch {
            loading = true
            errorMsg = null
            val result = api.fetchShelf(username)
            // Another shelf was opened meanwhile and is loading on its own
            if (selectedUsername != shelfAtStart) return@launch
            result
                .onSuccess { fresh ->
                    payload = fresh
                    selectedGame?.let { cur ->
                        selectedGame = (fresh.games + fresh.wishlist).firstOrNull { it.id == cur.id }
                    }
                    selectedEvent?.let { cur ->
                        selectedEvent = fresh.events.firstOrNull { it.id == cur.id }
                    }
                    if (openNight != null) {
                        selectedEvent = fresh.events.firstOrNull { it.slug == openNight }
                    }
                }
                .onFailure { err ->
                    errorMsg = err.message ?: "Network error"
                }
            loading = false
        }
    }

    LaunchedEffect(selectedUsername, authEpoch) {
        payload = api.loadCachedShelf(selectedUsername) ?: payload
        refreshShelf(selectedUsername)
    }

    LaunchedEffect(deepLink) {
        val link = deepLink ?: return@LaunchedEffect
        val owner = link.username ?: link.nightSlug?.let { api.fetchNightOwner(it).getOrNull() }
        val shelf = owner?.let { api.fetchShelf(it).getOrNull() }
        val game = shelf?.let { s -> (s.games + s.wishlist).firstOrNull { it.slug == link.gameSlug } }
        val night = shelf?.events?.firstOrNull { it.slug == link.nightSlug }
        if (shelf == null || (link.gameSlug != null && game == null) || (link.nightSlug != null && night == null)) {
            openInCustomTab(context, link.url)
        } else {
            selectedUsername = owner
            payload = shelf
            selectedGame = game
            selectedEvent = night
            activeTab = if (night != null) BottomTab.Nights else BottomTab.Shelf
        }
        onConsumeDeepLink()
    }

    LaunchedEffect(Unit) {
        val latest = AppUpdater.fetchLatestRelease()
        if (latest != null && AppUpdater.isNewerVersion(latest.version, BuildConfig.VERSION_NAME)) {
            availableUpdate = latest
        }
    }

    val openGame = selectedGame
    if (openGame != null) {
        BackHandler { selectedGame = null }
        CompositionLocalProvider(LocalAppLang provides appLang) {
            GameDetailScreen(
                game = openGame,
                viewer = payload?.viewer,
                ownerUsername = payload?.owner?.username ?: "",
                api = api,
                appLang = appLang,
                onBack = { selectedGame = null },
                onGameUpdated = { updated ->
                    selectedGame = updated
                    payload = payload?.let { p ->
                        p.copy(
                            games = p.games.map { if (it.id == updated.id) updated else it },
                            wishlist = p.wishlist.map { if (it.id == updated.id) updated else it },
                        )
                    }
                },
                onRefreshNeeded = { refreshShelf() },
                onRemoved = {
                    payload = payload?.let { p ->
                        p.copy(
                            games = p.games.filterNot { it.id == openGame.id },
                            wishlist = p.wishlist.filterNot { it.id == openGame.id },
                        )
                    }
                    selectedGame = null
                    refreshShelf()
                },
            )
        }
        return
    }

    val openEvent = selectedEvent
    if (openEvent != null) {
        BackHandler { selectedEvent = null }
        CompositionLocalProvider(LocalAppLang provides appLang) {
            EventDetailScreen(
                event = openEvent,
                shelfGames = payload?.games.orEmpty(),
                viewer = payload?.viewer,
                api = api,
                onBack = { selectedEvent = null },
                onRefreshNeeded = { refreshShelf() },
                onDeleted = {
                    payload = payload?.let { p -> p.copy(events = p.events.filterNot { it.id == openEvent.id }) }
                    selectedEvent = null
                    refreshShelf()
                },
            )
        }
        return
    }

    BackHandler(enabled = activeTab != BottomTab.Shelf) {
        activeTab = BottomTab.Shelf
    }

    CompositionLocalProvider(LocalAppLang provides appLang) {
    var shelfMenuExpanded by remember { mutableStateOf(false) }
    val viewer = payload?.viewer

    Scaffold(
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                ),
                title = {
                    val owner = payload?.owner
                    val hasMultipleShelves = (payload?.shelves?.size ?: 0) > 1
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable(enabled = hasMultipleShelves) {
                                shelfMenuExpanded = true
                            }
                            .padding(vertical = 2.dp, horizontal = 2.dp),
                    ) {
                        if (activeTab == BottomTab.Shelf && owner != null) {
                            UserAvatar(
                                avatarUrl = owner.avatarUrl,
                                displayName = owner.displayName,
                                avatarColor = owner.avatarColor,
                                size = 32.dp,
                                active = false,
                            )
                        } else {
                            Icon(
                                imageVector = D20Icon,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(22.dp),
                            )
                        }
                        Column {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(
                                    text = when (activeTab) {
                                        BottomTab.Shelf -> owner?.displayName ?: "Polka"
                                        BottomTab.Wishlist -> if (appLang == "ru") "Вишлист" else "Wishlist"
                                        BottomTab.Nights -> if (appLang == "ru") "Игротеки" else "Game Nights"
                                        BottomTab.Notifications -> if (appLang == "ru") "Уведомления" else "Notifications"
                                        BottomTab.Account -> if (appLang == "ru") "Настройки" else "Settings"
                                    },
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (activeTab == BottomTab.Shelf && hasMultipleShelves) {
                                    Icon(
                                        imageVector = Icons.Default.KeyboardArrowDown,
                                        contentDescription = "Switch friend shelf",
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                            if (activeTab == BottomTab.Shelf && payload != null) {
                                Text(
                                    text = "@${payload!!.owner.username} · ${payload!!.games.size} ${tr("games", "игр")}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }

                        DropdownMenu(
                            expanded = shelfMenuExpanded,
                            onDismissRequest = { shelfMenuExpanded = false },
                        ) {
                            payload?.shelves?.forEach { sh ->
                                val isCurrent = sh.username == payload?.owner?.username
                                DropdownMenuItem(
                                    leadingIcon = {
                                        UserAvatar(
                                            avatarUrl = sh.avatarUrl,
                                            displayName = sh.displayName,
                                            avatarColor = sh.avatarColor,
                                            size = 28.dp,
                                            active = isCurrent,
                                        )
                                    },
                                    text = {
                                        Column {
                                            Text(
                                                text = sh.displayName,
                                                fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Medium,
                                                color = if (isCurrent) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                                            )
                                            Text(
                                                text = "@${sh.username} · ${sh.gameCount} ${tr("games", "игр")}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                    },
                                    onClick = {
                                        shelfMenuExpanded = false
                                        selectedUsername = sh.username
                                    },
                                )
                            }
                        }
                    }
                },
                actions = {
                    Surface(
                        onClick = { activeTab = BottomTab.Account },
                        shape = RoundedCornerShape(12.dp),
                        color = if (viewer != null) {
                            MaterialTheme.colorScheme.primaryContainer
                        } else {
                            MaterialTheme.colorScheme.surfaceVariant
                        },
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(
                                if (viewer != null) Icons.Default.VerifiedUser else Icons.Default.Person,
                                contentDescription = null,
                                modifier = Modifier.size(13.dp),
                                tint = if (viewer != null) {
                                    MaterialTheme.colorScheme.onPrimaryContainer
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                            )
                            Text(
                                text = if (viewer != null) "@${viewer.username}" else tr("Sign in", "Войти"),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Medium,
                                color = if (viewer != null) {
                                    MaterialTheme.colorScheme.onPrimaryContainer
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                            )
                        }
                    }
                    IconButton(onClick = { refreshShelf() }) {
                        if (loading) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                            )
                        } else {
                            Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                        }
                    }
                },
            )
        },
        floatingActionButton = {
            if (viewer != null) {
                when (activeTab) {
                    BottomTab.Wishlist -> {
                        ExtendedFloatingActionButton(
                            onClick = { showAddGameDialog = true },
                            containerColor = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary,
                            icon = { Icon(Icons.Default.Bookmark, contentDescription = null) },
                            text = { Text(tr("Add to wishlist", "В вишлист")) },
                        )
                    }
                    BottomTab.Shelf -> {
                        FloatingActionButton(
                            onClick = { showAddGameDialog = true },
                            containerColor = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary,
                        ) {
                            Icon(Icons.Default.Add, contentDescription = "Add game")
                        }
                    }
                    BottomTab.Nights -> {
                        FloatingActionButton(
                            onClick = { showCreateNightDialog = true },
                            containerColor = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary,
                        ) {
                            Icon(Icons.Default.Add, contentDescription = "Create game night")
                        }
                    }
                    BottomTab.Notifications, BottomTab.Account -> Unit
                }
            }
        },
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                NavigationBarItem(
                    selected = activeTab == BottomTab.Shelf,
                    onClick = { activeTab = BottomTab.Shelf },
                    icon = { Icon(D20Icon, contentDescription = null) },
                    label = { Text(tr("Shelf", "Полка")) },
                )
                NavigationBarItem(
                    selected = activeTab == BottomTab.Wishlist,
                    onClick = { activeTab = BottomTab.Wishlist },
                    icon = { Icon(Icons.Default.Bookmark, contentDescription = null) },
                    label = { Text(tr("Wishlist", "Вишлист")) },
                )
                NavigationBarItem(
                    selected = activeTab == BottomTab.Nights,
                    onClick = { activeTab = BottomTab.Nights },
                    icon = { Icon(Icons.Default.CalendarMonth, contentDescription = null) },
                    label = { Text(tr("Nights", "Игротеки")) },
                )
                NavigationBarItem(
                    selected = activeTab == BottomTab.Notifications,
                    onClick = {
                        activeTab = BottomTab.Notifications
                        notifications.firstOrNull()?.id?.let { newestId ->
                            lastSeenNotifId = newestId
                            prefs.edit().putString("last_seen_notif_id", newestId).apply()
                        }
                    },
                    icon = {
                        BadgedBox(
                            badge = {
                                if (hasUnreadNotifs) {
                                    Badge()
                                }
                            },
                        ) {
                            Icon(Icons.Default.Notifications, contentDescription = null)
                        }
                    },
                    label = { Text(tr("Alerts", "События")) },
                )
                NavigationBarItem(
                    selected = activeTab == BottomTab.Account,
                    onClick = { activeTab = BottomTab.Account },
                    icon = { Icon(Icons.Default.Person, contentDescription = null) },
                    label = { Text(tr("Settings", "Настройки")) },
                )
            }
        },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            availableUpdate?.let { rel ->
                Surface(
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(
                                Icons.Default.SystemUpdate,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = tr("Update ${rel.tag} ready", "Доступно обновление ${rel.tag}"),
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                            )
                        }
                        Button(
                            enabled = !downloadingUpdate,
                            onClick = {
                                scope.launch {
                                    downloadingUpdate = true
                                    AppUpdater.downloadAndInstall(context, rel).onFailure { err ->
                                        Toast.makeText(
                                            context,
                                            err.message ?: "Update failed",
                                            Toast.LENGTH_LONG
                                        ).show()
                                    }
                                    downloadingUpdate = false
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                        ) {
                            Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(if (downloadingUpdate) tr("Downloading...", "Загрузка...") else tr("Install", "Установить"))
                        }
                    }
                }
            }

            if (errorMsg != null && payload == null) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(errorMsg!!, color = MaterialTheme.colorScheme.error)
                        Button(onClick = { refreshShelf() }) {
                            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(tr("Retry", "Повторить"))
                        }
                    }
                }
            } else if (payload == null) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            } else {
                when (activeTab) {
                    BottomTab.Shelf -> ShelfTab(
                        games = payload!!.games,
                        isOwnShelf = payload!!.viewer?.username == payload!!.owner.username,
                        appLang = appLang,
                        onOpenGame = { selectedGame = it },
                        onRemoveGame = { gameToRemove = it },
                        onToggleLike = { game ->
                            scope.launch {
                                api.toggleLike(game.id)
                                    .onSuccess { like ->
                                        payload = payload?.let { p ->
                                            p.copy(
                                                games = p.games.map {
                                                    if (it.id == game.id) it.withLike(like) else it
                                                }
                                            )
                                        }
                                    }
                                    .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                            }
                        },
                    )
                    BottomTab.Wishlist -> WishlistTab(
                        wishlist = payload!!.wishlist,
                        onAdd = if (viewer != null) ({ showAddGameDialog = true }) else null,
                        onOpenGame = { selectedGame = it },
                        onRemoveGame = if (viewer != null && viewer.id == payload!!.owner.id) ({ gameToRemove = it }) else null,
                    )
                    BottomTab.Nights -> NightsTab(
                        events = payload!!.events,
                        games = payload!!.games + payload!!.wishlist,
                        onOpenEvent = { selectedEvent = it },
                    )
                    BottomTab.Notifications -> NotificationsTab(
                        viewer = payload!!.viewer,
                        notifications = notifications,
                        games = payload!!.games + payload!!.wishlist,
                        onOpenGame = { selectedGame = it },
                        onRefresh = {
                            scope.launch {
                                api.fetchNotifications().onSuccess { notifications = it }
                            }
                        },
                    )
                    BottomTab.Account -> AccountTab(
                        payload = payload!!,
                        api = api,
                        appLang = appLang,
                        onLanguageChange = { nextLang ->
                            appLang = nextLang
                            prefs.edit().putString("app_lang", nextLang).apply()
                        },
                        appTheme = appTheme,
                        onThemeChange = onThemeChange,
                        availableUpdate = availableUpdate,
                        downloadingUpdate = downloadingUpdate,
                        onAuthChanged = { refreshShelf(null) },
                        onViewerUpdated = { updatedViewer ->
                            payload = payload?.copy(viewer = updatedViewer)
                        },
                        onCheckUpdate = {
                            scope.launch {
                                val latest = AppUpdater.fetchLatestRelease()
                                if (latest != null && AppUpdater.isNewerVersion(latest.version, BuildConfig.VERSION_NAME)) {
                                    availableUpdate = latest
                                    Toast.makeText(context, "Found ${latest.tag}", Toast.LENGTH_SHORT).show()
                                } else {
                                    Toast.makeText(
                                        context,
                                        "You are on the latest version (v${BuildConfig.VERSION_NAME})",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                }
                            }
                        },
                        onInstallUpdate = { rel ->
                            scope.launch {
                                downloadingUpdate = true
                                AppUpdater.downloadAndInstall(context, rel).onFailure { err ->
                                    Toast.makeText(context, err.message ?: "Update failed", Toast.LENGTH_LONG).show()
                                }
                                downloadingUpdate = false
                            }
                        },
                        onDisconnectCloud = {
                            api.disconnectCloud()
                            payload = null
                            cloudConnected = false
                        },
                    )
                }
            }
        }
    }

    if (showAddGameDialog && viewer != null) {
        AddGameDialog(
            api = api,
            defaultWishlist = activeTab == BottomTab.Wishlist,
            onDismiss = { showAddGameDialog = false },
            onImported = {
                showAddGameDialog = false
                refreshShelf()
            },
        )
    }

    gameToRemove?.let { game ->
        RemoveGameDialog(
            title = game.displayTitle(),
            kind = game.removalKind(),
            expansions = game.expansions.count { it.isOwned },
            ru = appLang == "ru",
            remove = { api.removeGame(game) },
            onRemoved = {
                payload = payload?.let { p ->
                    p.copy(
                        games = p.games.filterNot { it.id == game.id },
                        wishlist = p.wishlist.filterNot { it.id == game.id },
                    )
                }
                gameToRemove = null
                refreshShelf()
            },
            onDismiss = { gameToRemove = null },
        )
    }

    if (showCreateNightDialog && viewer != null) {
        CreateNightDialog(
            api = api,
            onDismiss = { showCreateNightDialog = false },
            onCreated = { slug ->
                showCreateNightDialog = false
                // Opens the new night right away, so players can be added
                val own = viewer.username
                if (payload?.owner?.username == own) {
                    refreshShelf(openNight = slug)
                } else {
                    selectedUsername = own
                }
            },
        )
    }
    }
}

private fun GameItem.removalKind(): RemovalKind = when {
    !isOwned -> RemovalKind.WISHLIST
    isExpansion -> RemovalKind.EXPANSION
    else -> RemovalKind.GAME
}

/** Expansions stay linked to their base game, so they are only taken off the shelf. */
private suspend fun PolkaApi.removeGame(game: GameItem): Result<Unit> =
    if (game.isExpansion) setGameOwnership(game.id, isOwned = false, isWishlisted = false) else deleteGame(game.id)

@Composable
private fun CreateNightDialog(
    api: PolkaApi,
    onDismiss: () -> Unit,
    onCreated: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf("Board Game Night") }
    var targetPlayers by remember { mutableIntStateOf(4) }
    var daysAhead by remember { mutableIntStateOf(1) }
    var startHour by remember { mutableIntStateOf(19) }
    var notes by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.CalendarMonth, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
        title = { Text("New Game Night") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Title") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Players", style = MaterialTheme.typography.bodyMedium)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        IconButton(onClick = { if (targetPlayers > 2) targetPlayers-- }) {
                            Icon(Icons.Default.Remove, contentDescription = "Decrease")
                        }
                        Text("${targetPlayers}P", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
                        IconButton(onClick = { if (targetPlayers < 12) targetPlayers++ }) {
                            Icon(Icons.Default.Add, contentDescription = "Increase")
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(0 to "Today", 1 to "Tomorrow", 2 to "+2d", 5 to "+5d").forEach { (d, lbl) ->
                        FilterChip(
                            selected = daysAhead == d,
                            onClick = { daysAhead = d },
                            label = { Text(lbl, style = MaterialTheme.typography.labelSmall) },
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(14, 17, 19, 20).forEach { h ->
                        FilterChip(
                            selected = startHour == h,
                            onClick = { startHour = h },
                            label = { Text("$h:00", style = MaterialTheme.typography.labelSmall) },
                        )
                    }
                }
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Notes (optional)") },
                    maxLines = 2,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            Button(
                enabled = !busy && title.trim().length >= 2,
                onClick = {
                    scope.launch {
                        busy = true
                        val scheduled = ZonedDateTime.now(ZoneId.systemDefault())
                            .plusDays(daysAhead.toLong())
                            .withHour(startHour)
                            .withMinute(0)
                            .withSecond(0)
                            .withNano(0)
                            .toInstant()
                            .toString()
                        api.createEvent(title, scheduled, targetPlayers, notes.ifBlank { null })
                            .onSuccess { slug ->
                                Toast.makeText(context, "Game Night created", Toast.LENGTH_SHORT).show()
                                onCreated(slug)
                            }
                            .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_LONG).show() }
                        busy = false
                    }
                },
            ) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (busy) "Creating..." else "Create")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun EventDetailScreen(
    event: EventItem,
    shelfGames: List<GameItem>,
    viewer: PolkaUser?,
    api: PolkaApi,
    onBack: () -> Unit,
    onRefreshNeeded: () -> Unit,
    onDeleted: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var rsvpBusy by remember { mutableStateOf(false) }
    var comments by remember(event.id) { mutableStateOf<List<CommentItem>>(emptyList()) }
    var commentDraft by remember(event.id) { mutableStateOf("") }
    var postingComment by remember(event.id) { mutableStateOf(false) }

    // Only the host loads the table with people to add
    val isHost = viewer != null && viewer.id == event.ownerId
    var table by remember(event.id) { mutableStateOf<NightTable?>(null) }
    var tableBusy by remember(event.id) { mutableStateOf(false) }
    var eventStatus by remember(event.id, event.status) { mutableStateOf(event.status) }
    var statusBusy by remember(event.id) { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }

    fun updateTable(call: suspend () -> Result<NightTable>) {
        scope.launch {
            tableBusy = true
            call()
                .onSuccess {
                    table = it
                    onRefreshNeeded()
                }
                .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
            tableBusy = false
        }
    }

    // Also runs when the host comes back from Telegram's contact picker
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, event.id, isHost) {
        val observer = LifecycleEventObserver { _, lifecycleEvent ->
            if (isHost && lifecycleEvent == Lifecycle.Event.ON_RESUME) {
                scope.launch { api.fetchNightTable(event.slug).onSuccess { table = it } }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(tr("Delete this game night?", "Удалить игротеку?")) },
            text = { Text(tr("\"${event.title}\" and its votes will be gone for everyone.", "«${event.title}» и голоса пропадут у всех.")) },
            confirmButton = {
                TextButton(
                    enabled = !deleting,
                    onClick = {
                        scope.launch {
                            deleting = true
                            api.deleteEvent(event.slug)
                                .onSuccess { onDeleted() }
                                .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_LONG).show() }
                            deleting = false
                            confirmDelete = false
                        }
                    },
                ) { Text(tr("Delete", "Удалить"), color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = {
                TextButton(onClick = { confirmDelete = false }) { Text(tr("Cancel", "Отмена")) }
            },
        )
    }

    LaunchedEffect(event.id) {
        api.fetchComments(event.id, targetType = "event").onSuccess { comments = it }
    }

    val voteCountByGame = remember(event.votes) {
        event.votes.groupingBy { it.gameId }.eachCount()
    }
    val candidateGames = remember(event.gameIds, shelfGames, voteCountByGame) {
        if (event.gameIds.isNotEmpty()) {
            shelfGames.filter { it.id in event.gameIds }
        } else {
            shelfGames.sortedByDescending { voteCountByGame[it.id] ?: 0 }.take(12)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                title = { Text(event.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                actions = {
                    IconButton(
                        onClick = {
                            val url = "${api.getCloudUrl()}/night/${event.slug}"
                            val share = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, "${event.title} — $url")
                            }
                            context.startActivity(Intent.createChooser(share, "Share Game Night"))
                        }
                    ) {
                        Icon(Icons.Default.Share, contentDescription = "Share")
                    }
                    if (isHost) {
                        IconButton(onClick = { confirmDelete = true }) {
                            Icon(Icons.Default.Delete, contentDescription = tr("Delete game night", "Удалить игротеку"))
                        }
                    }
                },
            )
        },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            SectionCard(title = tr("Details", "Детали"), icon = Icons.Default.CalendarMonth) {
                val confirmed = eventStatus == "locked"
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (confirmed) {
                            Color(0xFF22C55E).copy(alpha = 0.16f)
                        } else {
                            MaterialTheme.colorScheme.surfaceVariant
                        },
                        border = BorderStroke(
                            1.dp,
                            if (confirmed) Color(0xFF22C55E).copy(alpha = 0.45f) else MaterialTheme.colorScheme.outline,
                        ),
                    ) {
                        Text(
                            text = if (confirmed) tr("Confirmed", "Подтверждена") else tr("Not confirmed", "Не подтверждена"),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = if (confirmed) Color(0xFF16A34A) else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        )
                    }
                    Spacer(Modifier.weight(1f))
                    if (isHost) {
                        OutlinedButton(
                            enabled = !statusBusy,
                            onClick = {
                                val next = if (confirmed) "open" else "locked"
                                scope.launch {
                                    statusBusy = true
                                    api.setEventStatus(event.slug, next)
                                        .onSuccess {
                                            eventStatus = next
                                            onRefreshNeeded()
                                        }
                                        .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                    statusBusy = false
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                        ) {
                            Text(
                                if (confirmed) tr("Reopen", "Снять подтв.") else tr("Confirm", "Подтвердить"),
                                style = MaterialTheme.typography.labelMedium,
                            )
                        }
                    }
                }
                Text(
                    text = "${event.scheduledAt.take(16).replace("T", " ")} · Target ${event.targetPlayers}P",
                    style = MaterialTheme.typography.bodyMedium,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.primary,
                )
                event.notes?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                // Native RSVP buttons
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        enabled = !rsvpBusy && viewer != null,
                        onClick = {
                            scope.launch {
                                rsvpBusy = true
                                api.rsvpOrVoteEvent(event.slug, rsvpStatus = "going")
                                    .onSuccess {
                                        if (isHost) api.fetchNightTable(event.slug).onSuccess { table = it }
                                        Toast.makeText(context, "RSVP: Going", Toast.LENGTH_SHORT).show()
                                        onRefreshNeeded()
                                    }
                                    .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                rsvpBusy = false
                            }
                        },
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Going")
                    }
                    OutlinedButton(
                        enabled = !rsvpBusy && viewer != null,
                        onClick = {
                            scope.launch {
                                rsvpBusy = true
                                api.rsvpOrVoteEvent(event.slug, rsvpStatus = "maybe")
                                    .onSuccess {
                                        if (isHost) api.fetchNightTable(event.slug).onSuccess { table = it }
                                        Toast.makeText(context, "RSVP: Maybe", Toast.LENGTH_SHORT).show()
                                        onRefreshNeeded()
                                    }
                                    .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                rsvpBusy = false
                            }
                        },
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(Icons.Default.HelpOutline, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Maybe")
                    }
                }
                if (viewer == null) {
                    Text(
                        "Sign in on the Account tab to RSVP or vote for games.",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            // Players at the table
            val rsvps = table?.rsvps ?: event.rsvps
            SectionCard(title = "${tr("Players", "Игроки")} (${rsvps.size}/${event.targetPlayers})", icon = Icons.Default.Groups) {
                NightPlayers(
                    rsvps = rsvps,
                    table = table,
                    busy = tableBusy,
                    ru = LocalAppLang.current == "ru",
                    onAddCandidate = { key -> updateTable { api.addNightCandidate(event.slug, key) } },
                    onAddName = { name -> updateTable { api.addNightName(event.slug, name) } },
                    onRemove = { id -> updateTable { api.removeNightPlayer(event.slug, id) } },
                    onOpenTelegram = { url ->
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                            .onFailure { openInCustomTab(context, url) }
                    },
                )
            }

            // Native Game Voting
            if (candidateGames.isNotEmpty()) {
                SectionCard(title = tr("Vote for Games", "Голосование за игры"), icon = Icons.Default.ThumbUp) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        candidateGames.forEach { g ->
                            val votes = voteCountByGame[g.id] ?: 0
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    AsyncImage(
                                        model = coverThumb(g.coverUrl),
                                        contentDescription = g.displayTitle(),
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .size(44.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(MaterialTheme.colorScheme.surface),
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        val (eMin, eMax, _) = computeEffectivePlayers(
                                            g.minPlayers,
                                            g.maxPlayers,
                                            g.expansions.filter { it.isOwned },
                                        )
                                        Text(g.displayTitle(), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                        PlayersMeta(eMin, eMax, LocalAppLang.current == "ru", listOf("${g.playTimeMin}m"))
                                    }
                                    OutlinedButton(
                                        enabled = viewer != null,
                                        onClick = {
                                            scope.launch {
                                                api.rsvpOrVoteEvent(event.slug, gameId = g.id)
                                                    .onSuccess { onRefreshNeeded() }
                                                    .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                            }
                                        },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                    ) {
                                        Icon(Icons.Default.ThumbUp, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("$votes")
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Native Event Comments
            SectionCard(title = "${tr("Comments", "Комментарии")} (${comments.size})", icon = Icons.Default.Comment) {
                CommentsSectionBlock(
                    comments = comments,
                    viewer = viewer,
                    commentDraft = commentDraft,
                    postingComment = postingComment,
                    onDraftChange = { commentDraft = it },
                    onDelete = { id ->
                        scope.launch {
                            api.deleteComment(id).onSuccess {
                                comments = comments.filterNot { it.id == id }
                            }
                        }
                    },
                    onPost = { replyToId ->
                        scope.launch {
                            postingComment = true
                            api.postComment(event.id, commentDraft, targetType = "event", replyToCommentId = replyToId)
                                .onSuccess {
                                    commentDraft = ""
                                    api.fetchComments(event.id, targetType = "event").onSuccess { comments = it }
                                }
                                .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                            postingComment = false
                        }
                    },
                )
            }
        }
    }
}

@Composable
private fun AddGameDialog(
    api: PolkaApi,
    defaultWishlist: Boolean,
    onDismiss: () -> Unit,
    onImported: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val focusRequester = remember { FocusRequester() }
    var query by remember { mutableStateOf("") }
    var retries by remember { mutableIntStateOf(0) }
    var searching by remember { mutableStateOf(false) }
    var searchError by remember { mutableStateOf<String?>(null) }
    var results by remember { mutableStateOf<List<SearchCandidate>>(emptyList()) }
    var importingKey by remember { mutableStateOf<String?>(null) }
    var toWishlist by remember { mutableStateOf(defaultWishlist) }
    val trimmed = query.trim()

    LaunchedEffect(Unit) { focusRequester.requestFocus() }

    // Restarts on every keystroke, which also cancels the previous request.
    LaunchedEffect(trimmed, retries) {
        searchError = null
        if (trimmed.length < 2) {
            results = emptyList()
            searching = false
            return@LaunchedEffect
        }
        searching = true
        delay(220)
        var received = false
        api.searchCatalog(trimmed)
            .catch { searchError = it.message ?: "Network error" }
            .collect {
                received = true
                results = it
            }
        if (!received) results = emptyList()
        searching = false
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (toWishlist) tr("Add to wishlist", "Добавить в вишлист") else tr("Add to my shelf", "Добавить на полку")) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = !toWishlist,
                        onClick = { toWishlist = false },
                        leadingIcon = { Icon(D20Icon, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        label = { Text(tr("My shelf", "Моя полка")) },
                    )
                    FilterChip(
                        selected = toWishlist,
                        onClick = { toWishlist = true },
                        leadingIcon = { Icon(Icons.Default.Bookmark, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        label = { Text(tr("Wishlist", "Вишлист")) },
                    )
                }
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text(tr("Title, BGG link or ID", "Название, ссылка или ID BGG")) },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                    trailingIcon = {
                        if (searching) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        } else if (query.isNotEmpty()) {
                            IconButton(onClick = { query = "" }) {
                                Icon(Icons.Default.Close, contentDescription = tr("Clear", "Очистить"))
                            }
                        }
                    },
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .focusRequester(focusRequester),
                )

                LazyColumn(
                    modifier = Modifier.height(340.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    items(results) { item ->
                        SearchResultRow(
                            item = item,
                            wishlist = toWishlist,
                            importing = importingKey == item.key,
                            enabled = importingKey == null,
                            onAdd = {
                                scope.launch {
                                    importingKey = item.key
                                    api.importGame(item, toWishlist)
                                        .onSuccess {
                                            Toast.makeText(
                                                context,
                                                "Added ${item.displayTitle()}",
                                                Toast.LENGTH_SHORT
                                            ).show()
                                            onImported()
                                        }
                                        .onFailure {
                                            Toast.makeText(context, it.message, Toast.LENGTH_LONG).show()
                                        }
                                    importingKey = null
                                }
                            },
                        )
                    }
                    if (searchError != null) {
                        item {
                            TextButton(onClick = { retries++ }) {
                                Text("$searchError. " + tr("Retry", "Повторить"))
                            }
                        }
                    } else if (results.isEmpty() && !searching && trimmed.length >= 2) {
                        item {
                            Text(
                                tr("Nothing found. Try a BGG link or ID.", "Ничего не найдено. Попробуйте ссылку или ID BGG."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(vertical = 12.dp),
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text(tr("Close", "Закрыть")) }
        },
    )
}

@Composable
private fun SearchResultRow(
    item: SearchCandidate,
    wishlist: Boolean,
    importing: Boolean,
    enabled: Boolean,
    onAdd: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        AsyncImage(
            model = coverThumb(item.coverUrl),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .size(52.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(MaterialTheme.colorScheme.surfaceVariant),
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = item.displayTitle(),
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            val details = listOfNotNull(
                item.yearPublished?.toString(),
                if (item.isExpansion) tr("Expansion", "Дополнение") else null,
            )
            if (details.isNotEmpty()) {
                Text(
                    text = details.joinToString(" · "),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        if (item.alreadyOnShelf || (wishlist && item.alreadyWishlisted)) {
            Text(
                text = if (item.alreadyOnShelf) tr("On shelf", "На полке") else tr("In wishlist", "В вишлисте"),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            Button(
                enabled = enabled,
                onClick = onAdd,
                contentPadding = PaddingValues(horizontal = 12.dp),
            ) {
                if (importing) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                } else {
                    Text(tr("Add", "Добавить"))
                }
            }
        }
    }
}

@Composable
private fun ShelfTab(
    games: List<GameItem>,
    isOwnShelf: Boolean,
    appLang: String,
    onOpenGame: (GameItem) -> Unit,
    onRemoveGame: (GameItem) -> Unit,
    onToggleLike: (GameItem) -> Unit,
) {
    var query by remember { mutableStateOf("") }
    var playerFilter by remember { mutableStateOf<Int?>(null) }
    var quickOnly by remember { mutableStateOf(false) }

    val filtered = remember(games, query, playerFilter, quickOnly, isOwnShelf) {
        val q = query.trim().lowercase()
        val list = games.filter { g ->
            val matchesQuery = q.isEmpty() ||
                g.titleEn.lowercase().contains(q) ||
                (g.titleRu?.lowercase()?.contains(q) == true) ||
                g.mechanics.any { it.lowercase().contains(q) }
            val (effMin, effMax, _) = computeEffectivePlayers(g.minPlayers, g.maxPlayers, g.expansions.filter { it.isOwned })
            val pf = playerFilter
            val matchesPlayers = pf == null || (effMax == pf && effMin <= pf) || (pf > 2 && pf in g.bestPlayers)
            val matchesTime = !quickOnly || g.playTimeMin <= 45
            matchesQuery && matchesPlayers && matchesTime
        }
        if (isOwnShelf) list else list.sortedByDescending { it.playCount }
    }

    Column(modifier = Modifier.fillMaxSize()) {

        // Sleek inset pill Search Bar
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(
                1.dp,
                if (query.isNotEmpty()) MaterialTheme.colorScheme.primary.copy(alpha = 0.65f) else MaterialTheme.colorScheme.outline
            ),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 6.dp)
                .height(44.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(
                    Icons.Default.Search,
                    contentDescription = null,
                    tint = if (query.isNotEmpty()) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp),
                )
                Box(
                    modifier = Modifier.weight(1f),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    if (query.isEmpty()) {
                        Text(
                            text = if (appLang == "ru") "Поиск игр и механик..." else "Search games or mechanics...",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
                            maxLines = 1,
                        )
                    }
                    BasicTextField(
                        value = query,
                        onValueChange = { query = it },
                        singleLine = true,
                        textStyle = MaterialTheme.typography.bodyMedium.copy(
                            color = MaterialTheme.colorScheme.onSurface,
                        ),
                        cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                if (query.isNotEmpty()) {
                    Text(
                        text = "${filtered.size}",
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Surface(
                        onClick = { query = "" },
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.size(22.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Default.Close,
                                contentDescription = "Clear",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(13.dp),
                            )
                        }
                    }
                }
            }
        }

        // Compact tactile filter pills
        LazyRow(
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            item {
                CompactFilterPill(
                    label = if (appLang == "ru") "Все (${games.size})" else "All (${games.size})",
                    selected = playerFilter == null && !quickOnly,
                    onClick = { playerFilter = null; quickOnly = false },
                )
            }
            for (p in listOf(2, 3, 4, 5, 6)) {
                item {
                    CompactFilterPill(
                        label = "${p}P",
                        selected = playerFilter == p,
                        onClick = { playerFilter = if (playerFilter == p) null else p },
                    )
                }
            }
            item {
                CompactFilterPill(
                    label = "≤45m",
                    selected = quickOnly,
                    accent = playTimeColor(30),
                    onClick = { quickOnly = !quickOnly },
                )
            }
        }

        if (filtered.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(
                    if (appLang == "ru") "Ничего не найдено" else "No matching games",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            LazyVerticalGrid(
                columns = GridCells.Fixed(2),
                contentPadding = PaddingValues(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                items(filtered, key = { it.id }) { game ->
                    GameGridCard(
                        game = game,
                        onClick = { onOpenGame(game) },
                        onLongClick = if (isOwnShelf) ({ onRemoveGame(game) }) else null,
                        onToggleLike = { onToggleLike(game) },
                    )
                }
            }
        }
    }
}

@Composable
private fun CompactFilterPill(
    label: String,
    selected: Boolean,
    accent: Color = MaterialTheme.colorScheme.primary,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(10.dp),
        color = if (selected) accent.copy(alpha = 0.18f) else MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, if (selected) accent else MaterialTheme.colorScheme.outline),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            fontFamily = FontFamily.Monospace,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) accent else MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
        )
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun GameGridCard(
    game: GameItem,
    onClick: () -> Unit,
    onLongClick: (() -> Unit)?,
    onToggleLike: () -> Unit,
) {
    val ownedExpansions = game.expansions.filter { it.isOwned }
    val ownedExpCount = ownedExpansions.size
    val (effMin, effMax, playersExpanded) = computeEffectivePlayers(game.minPlayers, game.maxPlayers, ownedExpansions)
    val tColor = playTimeColor(game.playTimeMin)
    val wColor = weightColor(game.weight)
    var showLikes by remember { mutableStateOf(false) }
    if (showLikes) LikedByDialog(game) { showLikes = false }

    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .combinedClickable(
                onClick = onClick,
                onLongClick = onLongClick,
                onLongClickLabel = if (onLongClick != null) tr("Delete", "Удалить") else null,
            ),
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(1f)
                    .background(MaterialTheme.colorScheme.surfaceVariant),
            ) {
                Icon(
                    Icons.Default.Casino,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier
                        .size(36.dp)
                        .align(Alignment.Center),
                )
                if (game.coverUrl != null) {
                    AsyncImage(
                        model = game.coverUrl,
                        contentDescription = game.displayTitle(),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(44.dp)
                            .align(Alignment.BottomCenter)
                            .background(
                                Brush.verticalGradient(
                                    listOf(Color.Transparent, Color.Black.copy(alpha = 0.65f))
                                )
                            )
                    )
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally),
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                        .clip(RoundedCornerShape(24.dp))
                        .combinedClickable(
                            onClick = onToggleLike,
                            onLongClick = { showLikes = true },
                            onLongClickLabel = tr("Who liked it", "Кому понравилось"),
                        )
                        .padding(horizontal = 10.dp),
                ) {
                    val heartTint = when {
                        game.likedByMe -> MaterialTheme.colorScheme.primary
                        game.coverUrl != null -> Color.White
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }
                    Icon(
                        if (game.likedByMe) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        contentDescription = tr("Like", "Нравится"),
                        tint = heartTint,
                        modifier = Modifier.size(20.dp),
                    )
                    if (game.likesCount > 0) {
                        Text("${game.likesCount}", style = MaterialTheme.typography.labelMedium, color = heartTint)
                    }
                }
                if (ownedExpCount > 0) {
                    Surface(
                        color = MaterialTheme.colorScheme.primary,
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(6.dp),
                    ) {
                        Text(
                            text = "+$ownedExpCount exp",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onPrimary,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                        )
                    }
                }
            }

            Column(
                modifier = Modifier.padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = game.displayTitle(),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    PlayersMeta(
                        min = effMin,
                        max = effMax,
                        ru = LocalAppLang.current == "ru",
                        color = if (playersExpanded) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = tColor.copy(alpha = 0.14f),
                    ) {
                        Text(
                            text = "${game.playTimeMin}m",
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.SemiBold,
                            color = tColor,
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp),
                        )
                    }
                    if (game.weight > 0) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = wColor.copy(alpha = 0.14f),
                        ) {
                            Text(
                                text = "W %.1f".format(game.weight),
                                style = MaterialTheme.typography.labelSmall,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.SemiBold,
                                color = wColor,
                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp),
                            )
                        }
                    }
                }
                if (game.friendsStatus.isNotEmpty()) {
                    FriendStatusCompactRow(game.friendsStatus)
                }
            }
        }
    }
}

private fun GameItem.withLike(like: LikeState): GameItem =
    copy(likedByMe = like.liked, likesCount = like.count, likedByUsernames = like.usernames)

@Composable
private fun LikedByDialog(game: GameItem, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(tr("Liked by", "Понравилось")) },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.verticalScroll(rememberScrollState()),
            ) {
                if (game.likedByUsernames.isEmpty()) {
                    Text(tr("No likes yet", "Пока никому"))
                }
                game.likedByUsernames.forEach { Text("@$it", style = MaterialTheme.typography.bodyLarge) }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(tr("Close", "Закрыть")) } },
    )
}

private fun FriendGameStatus.shortLabel(): String =
    if (username.startsWith("tg_") && displayName.isNotBlank()) displayName else "@$username"

@Composable
private fun FriendStatusCompactRow(friendsStatus: List<FriendGameStatus>) {
    val owned = remember(friendsStatus) { friendsStatus.filter { it.status == "owns" } }
    val wished = remember(friendsStatus) { friendsStatus.filter { it.status == "wishlist" } }
    Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.fillMaxWidth(),
    ) {
        if (owned.isNotEmpty()) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(
                    Icons.Default.Inventory2,
                    contentDescription = tr("Owned by friends", "Есть у друзей"),
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(14.dp),
                )
                owned.take(3).forEach { friend ->
                    UserAvatar(
                        avatarUrl = friend.avatarUrl,
                        displayName = friend.displayName.ifBlank { friend.username },
                        avatarColor = friend.avatarColor,
                        size = 24.dp,
                        active = true,
                    )
                }
                if (owned.size > 3) {
                    Text(
                        text = "+${owned.size - 3}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        if (wished.isNotEmpty()) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(
                    Icons.Default.Bookmark,
                    contentDescription = tr("In friends' wishlist", "В вишлисте у друзей"),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(14.dp),
                )
                wished.take(3).forEach { friend ->
                    UserAvatar(
                        avatarUrl = friend.avatarUrl,
                        displayName = friend.displayName.ifBlank { friend.username },
                        avatarColor = friend.avatarColor,
                        size = 24.dp,
                        active = false,
                    )
                }
                if (wished.size > 3) {
                    Text(
                        text = "+${wished.size - 3}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FriendStatusDetailRow(friendsStatus: List<FriendGameStatus>) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        friendsStatus.forEach { friend ->
            val isOwned = friend.status == "owns"
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(
                    1.dp,
                    if (isOwned) MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)
                    else MaterialTheme.colorScheme.outline,
                ),
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 4.dp),
                ) {
                    Icon(
                        if (isOwned) Icons.Default.Inventory2 else Icons.Default.Bookmark,
                        contentDescription = if (isOwned) tr("Owns", "Есть") else tr("Wishlist", "Вишлист"),
                        tint = if (isOwned) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(14.dp),
                    )
                    UserAvatar(
                        avatarUrl = friend.avatarUrl,
                        displayName = friend.displayName.ifBlank { friend.username },
                        avatarColor = friend.avatarColor,
                        size = 28.dp,
                        active = isOwned,
                    )
                    Text(
                        text = friend.shortLabel(),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun WishlistTab(
    wishlist: List<GameItem>,
    onAdd: (() -> Unit)?,
    onOpenGame: (GameItem) -> Unit,
    onRemoveGame: ((GameItem) -> Unit)?,
) {
    if (wishlist.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(tr("Wishlist is empty", "Вишлист пуст"), color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (onAdd != null) {
                    Button(onClick = onAdd) { Text(tr("Find a game", "Найти игру")) }
                }
            }
        }
        return
    }
    LazyColumn(
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        items(wishlist, key = { it.id }) { game ->
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .combinedClickable(
                        onClick = { onOpenGame(game) },
                        onLongClick = onRemoveGame?.let { remove -> { remove(game) } },
                        onLongClickLabel = if (onRemoveGame != null) tr("Delete", "Удалить") else null,
                    ),
            ) {
                Row(
                    modifier = Modifier.padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    AsyncImage(
                        model = coverThumb(game.coverUrl),
                        contentDescription = game.displayTitle(),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(64.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(MaterialTheme.colorScheme.surfaceVariant),
                    )
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = game.displayTitle(),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        PlayersMeta(
                            min = game.minPlayers,
                            max = game.maxPlayers,
                            ru = LocalAppLang.current == "ru",
                            details = listOfNotNull(
                                "${game.playTimeMin}m",
                                if (game.weight > 0) "W %.1f".format(game.weight) else null,
                            ),
                        )
                        if (game.friendsStatus.isNotEmpty()) {
                            FriendStatusCompactRow(game.friendsStatus)
                        }
                    }
                }
            }
        }
    }
}

private fun isPastEvent(ev: EventItem, nowMs: Long): Boolean {
    val endMs = ev.endsAt?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
        ?: runCatching { Instant.parse(ev.scheduledAt).toEpochMilli() }.getOrNull()
            ?.plus((ev.maxDurationMin ?: 180) * 60_000L)
        ?: return false
    return endMs < nowMs
}

@Composable
private fun NightsTab(
    events: List<EventItem>,
    games: List<GameItem>,
    onOpenEvent: (EventItem) -> Unit,
) {
    val gamesById = remember(games) { games.associateBy { it.id } }
    if (events.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(tr("No upcoming game nights", "Пока нет игротек"), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        return
    }
    val nowMs = remember(events) { System.currentTimeMillis() }
    val upcomingConfirmed = remember(events, nowMs) {
        events.filter { !isPastEvent(it, nowMs) && it.status == "locked" }.sortedBy { it.scheduledAt }
    }
    val upcomingPending = remember(events, nowMs) {
        events.filter { !isPastEvent(it, nowMs) && it.status != "locked" }.sortedBy { it.scheduledAt }
    }
    val pastEvents = remember(events, nowMs) {
        events.filter { isPastEvent(it, nowMs) }.sortedByDescending { it.scheduledAt }
    }

    LazyColumn(
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (upcomingConfirmed.isNotEmpty()) {
            item(key = "hdr-confirmed") {
                Text(
                    text = "${tr("Confirmed", "Подтверждённые")} (${upcomingConfirmed.size})",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = Color(0xFF16A34A),
                    modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp),
                )
            }
            items(upcomingConfirmed, key = { it.id }) { ev ->
                NightCard(ev = ev, gamesById = gamesById, past = false, onClick = { onOpenEvent(ev) })
            }
        }
        if (upcomingPending.isNotEmpty()) {
            item(key = "hdr-pending") {
                Text(
                    text = "${tr("Not confirmed yet", "Не подтверждены")} (${upcomingPending.size})",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(
                        start = 4.dp,
                        end = 4.dp,
                        top = if (upcomingConfirmed.isNotEmpty()) 8.dp else 2.dp,
                        bottom = 2.dp,
                    ),
                )
            }
            items(upcomingPending, key = { it.id }) { ev ->
                NightCard(ev = ev, gamesById = gamesById, past = false, onClick = { onOpenEvent(ev) })
            }
        }
        if (pastEvents.isNotEmpty()) {
            item(key = "hdr-past") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (upcomingConfirmed.isNotEmpty() || upcomingPending.isNotEmpty()) {
                        HorizontalDivider(modifier = Modifier.padding(top = 6.dp))
                    }
                    Text(
                        text = "${tr("Past Game Nights", "Прошедшие игротеки")} (${pastEvents.size})",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp),
                    )
                }
            }
            items(pastEvents, key = { it.id }) { ev ->
                NightCard(ev = ev, gamesById = gamesById, past = true, onClick = { onOpenEvent(ev) })
            }
        }
    }
}

@Composable
private fun NightCard(
    ev: EventItem,
    gamesById: Map<Int, GameItem>,
    past: Boolean,
    onClick: () -> Unit,
) {
    val confirmed = ev.status == "locked"
    val nightGames = remember(ev, gamesById) {
        val ids = LinkedHashSet<Int>()
        ids.addAll(ev.gameIds)
        ev.votes.forEach { ids.add(it.gameId) }
        ids.mapNotNull { gamesById[it] }
    }
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (past) {
                MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)
            } else {
                MaterialTheme.colorScheme.surface
            },
        ),
        border = BorderStroke(
            width = if (!past && confirmed) 1.5.dp else 1.dp,
            color = when {
                past -> MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)
                confirmed -> Color(0xFF22C55E).copy(alpha = 0.6f)
                else -> MaterialTheme.colorScheme.outline
            },
        ),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Icon(
                    Icons.Default.CalendarMonth,
                    contentDescription = null,
                    tint = when {
                        past -> MaterialTheme.colorScheme.onSurfaceVariant
                        confirmed -> Color(0xFF16A34A)
                        else -> MaterialTheme.colorScheme.primary
                    },
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    text = ev.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = if (past) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f),
                )
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = when {
                        past -> MaterialTheme.colorScheme.surface
                        confirmed -> Color(0xFF22C55E).copy(alpha = 0.16f)
                        else -> MaterialTheme.colorScheme.surfaceVariant
                    },
                ) {
                    Text(
                        text = when {
                            past -> tr("Past", "Прошла")
                            confirmed -> tr("Confirmed", "Подтв.")
                            else -> tr("Draft", "Черновик")
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = when {
                            past -> MaterialTheme.colorScheme.onSurfaceVariant
                            confirmed -> Color(0xFF16A34A)
                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                    )
                }
            }
            Text(
                text = "${ev.scheduledAt.take(16).replace("T", " ")} · ${ev.rsvpCount}/${ev.targetPlayers} ${tr("players", "игроков")} · ${ev.votes.size} ${tr("votes", "голосов")}",
                style = MaterialTheme.typography.labelMedium,
                fontFamily = FontFamily.Monospace,
                color = if (past) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.primary,
            )
            if (nightGames.isNotEmpty()) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    nightGames.take(5).forEach { g ->
                        AsyncImage(
                            model = coverThumb(g.coverUrl),
                            contentDescription = g.displayTitle(),
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(46.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant),
                        )
                    }
                    if (nightGames.size > 5) {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.size(46.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(
                                    text = "+${nightGames.size - 5}",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontFamily = FontFamily.Monospace,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
            if (!ev.notes.isNullOrBlank()) {
                Text(
                    text = ev.notes,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun NotificationsTab(
    viewer: PolkaUser?,
    notifications: List<NotificationItem>,
    games: List<GameItem>,
    onOpenGame: (GameItem) -> Unit,
    onRefresh: () -> Unit,
) {
    val gamesById = remember(games) { games.associateBy { it.id } }
    if (viewer == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(
                tr("Sign in to see comments & likes", "Войдите, чтобы видеть комментарии и лайки"),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        return
    }
    if (notifications.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    tr("No notifications yet", "Пока нет уведомлений"),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedButton(onClick = onRefresh) {
                    Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(tr("Refresh", "Обновить"))
                }
            }
        }
        return
    }

    LazyColumn(
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items(notifications, key = { it.id }) { n ->
            val targetGame = n.gameId?.let { gamesById[it] }
            Card(
                onClick = { if (targetGame != null) onOpenGame(targetGame) },
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    UserAvatar(
                        avatarUrl = n.actorAvatarUrl,
                        displayName = n.actorDisplayName,
                        avatarColor = n.actorAvatarColor,
                        size = 36.dp,
                        active = false,
                    )
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        val actionText = when (n.type) {
                            "like" -> tr("liked", "лайкнул(а)")
                            "reply" -> tr("replied on", "ответил(а) в")
                            else -> tr("commented on", "прокомментировал(а)")
                        }
                        Text(
                            text = "${n.actorDisplayName} $actionText ${n.gameTitle}",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        if (!n.body.isNullOrBlank()) {
                            Text(
                                text = n.body,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        if (n.createdAt.length >= 16) {
                            Text(
                                text = n.createdAt.take(16).replace("T", " "),
                                style = MaterialTheme.typography.labelSmall,
                                fontFamily = FontFamily.Monospace,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    if (n.gameCoverUrl != null) {
                        AsyncImage(
                            model = coverThumb(n.gameCoverUrl),
                            contentDescription = n.gameTitle,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(42.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant),
                        )
                    } else if (n.type == "like") {
                        Icon(
                            Icons.Default.Favorite,
                            contentDescription = null,
                            tint = Color(0xFFF43F5E),
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CommentsSectionBlock(
    comments: List<CommentItem>,
    viewer: PolkaUser?,
    commentDraft: String,
    postingComment: Boolean,
    onDraftChange: (String) -> Unit,
    onDelete: (Int) -> Unit,
    onPost: (replyToCommentId: Int?) -> Unit,
) {
    var replyTo by remember { mutableStateOf<CommentItem?>(null) }
    val byId = remember(comments) { comments.associateBy { it.id } }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (comments.isEmpty()) {
            Text(
                tr("No comments yet.", "Пока нет комментариев."),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            comments.forEach { c ->
                val parent = c.replyToCommentId?.let { byId[it] }
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(10.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        UserAvatar(
                            avatarUrl = c.authorAvatarUrl,
                            displayName = c.authorDisplayName,
                            avatarColor = c.authorAvatarColor,
                            size = 30.dp,
                            active = false,
                        )
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            Text(
                                text = "${c.authorDisplayName} (@${c.authorUsername})",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.SemiBold,
                            )
                            if (parent != null) {
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                ) {
                                    Text(
                                        text = "↳ ${parent.authorDisplayName}: ${parent.body.take(60)}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                    )
                                }
                            }
                            Text(c.body, style = MaterialTheme.typography.bodySmall)
                            if (viewer != null) {
                                Text(
                                    text = tr("Reply", "Ответить"),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier
                                        .padding(top = 2.dp)
                                        .clickable { replyTo = c },
                                )
                            }
                        }
                        if (viewer != null && viewer.id == c.authorId) {
                            IconButton(
                                onClick = { onDelete(c.id) },
                                modifier = Modifier.size(28.dp),
                            ) {
                                Icon(Icons.Default.Delete, contentDescription = "Delete", modifier = Modifier.size(16.dp))
                            }
                        }
                    }
                }
            }
        }

        if (viewer != null) {
            replyTo?.let { target ->
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "${tr("Replying to", "Ответ для")} @${target.authorUsername}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.weight(1f),
                        )
                        IconButton(
                            onClick = { replyTo = null },
                            modifier = Modifier.size(22.dp),
                        ) {
                            Icon(Icons.Default.Close, contentDescription = "Cancel reply", modifier = Modifier.size(14.dp))
                        }
                    }
                }
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                OutlinedTextField(
                    value = commentDraft,
                    onValueChange = onDraftChange,
                    placeholder = {
                        Text(
                            if (replyTo != null) tr("Write a reply...", "Напишите ответ...")
                            else tr("Add a comment...", "Добавить комментарий..."),
                        )
                    },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                )
                IconButton(
                    enabled = !postingComment && commentDraft.trim().isNotEmpty(),
                    onClick = {
                        val targetId = replyTo?.id
                        replyTo = null
                        onPost(targetId)
                    },
                ) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send")
                }
            }
        }
    }
}

@Composable
private fun AccountTab(
    payload: ShelfPayload,
    api: PolkaApi,
    appLang: String,
    onLanguageChange: (String) -> Unit,
    appTheme: String,
    onThemeChange: (String) -> Unit,
    availableUpdate: ReleaseInfo?,
    downloadingUpdate: Boolean,
    onAuthChanged: () -> Unit,
    onViewerUpdated: (PolkaUser) -> Unit,
    onCheckUpdate: () -> Unit,
    onInstallUpdate: (ReleaseInfo) -> Unit,
    onDisconnectCloud: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember { CredentialManager.create(context) }

    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var authBusy by remember { mutableStateOf(false) }
    var passkeyBusy by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }
    var existingPasskeys by remember(payload.viewer?.id) { mutableStateOf<List<Pair<String, String>>?>(null) }

    LaunchedEffect(payload.viewer?.id) {
        if (payload.viewer != null) {
            api.fetchPasskeys()
                .onSuccess { existingPasskeys = it }
                .onFailure { existingPasskeys = emptyList() }
        } else {
            existingPasskeys = null
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        val viewer = payload.viewer

        Card(
            shape = RoundedCornerShape(14.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            border = BorderStroke(
                1.dp,
                if (viewer != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline
            ),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (viewer != null) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        if (viewer.avatarUrl != null) {
                            AsyncImage(
                                model = viewer.avatarUrl,
                                contentDescription = viewer.displayName,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(50.dp)
                                    .clip(CircleShape),
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .size(50.dp)
                                    .clip(CircleShape)
                                    .background(MaterialTheme.colorScheme.primaryContainer),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = viewer.displayName.take(1).uppercase(),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                )
                            }
                        }
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Icon(
                                    Icons.Default.VerifiedUser,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(16.dp),
                                )
                                Text(
                                    "Signed in",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.primary,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                            Text(viewer.displayName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text(
                                text = "@${viewer.username}" +
                                    if (viewer.telegramLinked) " · Telegram linked" else " · Telegram not linked",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }

                    // Only offer to add a passkey when none exists yet on this account/Android
                    val passkeysLoaded = existingPasskeys
                    if (passkeysLoaded != null && passkeysLoaded.isNotEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    Icons.Default.Fingerprint,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp),
                                )
                                Text(
                                    text = "Passkey active (${passkeysLoaded.first().second})",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    fontWeight = FontWeight.Medium,
                                )
                            }
                        }
                    } else if (passkeysLoaded != null) {
                        OutlinedButton(
                            enabled = !passkeyBusy,
                            onClick = {
                                scope.launch {
                                    passkeyBusy = true
                                    api.passkeyRegisterOptions()
                                        .onSuccess { (optionsJson, challengeId) ->
                                            runCatching {
                                                val req = CreatePublicKeyCredentialRequest(optionsJson)
                                                val resp = credentialManager.createCredential(context, req)
                                                val regJson = (resp as CreatePublicKeyCredentialResponse).registrationResponseJson
                                                api.passkeyRegisterVerify(regJson, challengeId, Build.MODEL ?: "Android")
                                                    .onSuccess {
                                                        Toast.makeText(context, "Passkey added on this device", Toast.LENGTH_SHORT).show()
                                                        api.fetchPasskeys().onSuccess { existingPasskeys = it }
                                                    }
                                                    .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_LONG).show() }
                                            }.onFailure { err ->
                                                Toast.makeText(context, err.message ?: "Passkey setup cancelled", Toast.LENGTH_SHORT).show()
                                            }
                                        }
                                        .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_LONG).show() }
                                    passkeyBusy = false
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Icon(Icons.Default.Fingerprint, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(if (passkeyBusy) "Setting up Passkey..." else "Add Passkey on this device")
                        }
                    }

                    OutlinedButton(
                        onClick = {
                            scope.launch {
                                api.logout()
                                onAuthChanged()
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Sign out")
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            "Not signed in (Guest mode)",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            "Sign in to add games, log plays, RSVP to game nights, like, and comment.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }

                    // 100% Native Android Biometric Passkey Sign-In (Credential Manager)
                    Button(
                        enabled = !passkeyBusy && !authBusy,
                        onClick = {
                            scope.launch {
                                passkeyBusy = true
                                authError = null
                                api.passkeyLoginOptions(username.ifBlank { null })
                                    .onSuccess { (optionsJson, challengeId) ->
                                        runCatching {
                                            val option = GetPublicKeyCredentialOption(optionsJson)
                                            val req = GetCredentialRequest(listOf(option))
                                            val result = credentialManager.getCredential(context, req)
                                            val cred = result.credential as? PublicKeyCredential
                                                ?: error("No Passkey credential returned")
                                            api.passkeyLoginVerify(cred.authenticationResponseJson, challengeId)
                                                .onSuccess {
                                                    Toast.makeText(context, "Signed in as @${it.username}", Toast.LENGTH_SHORT).show()
                                                    onAuthChanged()
                                                }
                                                .onFailure { authError = it.message }
                                        }.onFailure { err ->
                                            authError = err.message ?: "Passkey sign-in cancelled"
                                        }
                                    }
                                    .onFailure { authError = it.message }
                                passkeyBusy = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Default.Fingerprint, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(if (passkeyBusy) "Waiting for biometric..." else "Sign in with Passkey")
                    }

                    // Dedicated Telegram OAuth Sign-In button
                    OutlinedButton(
                        onClick = {
                            openInCustomTab(
                                context,
                                "${api.getCloudUrl()}/login?mobile=1"
                            )
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Sign in with Telegram")
                    }

                    HorizontalDivider()

                    OutlinedTextField(
                        value = username,
                        onValueChange = { username = it },
                        label = { Text("Username") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Password") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (authError != null) {
                        Text(authError!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    }
                    OutlinedButton(
                        enabled = !authBusy && username.isNotBlank() && password.length >= 6,
                        onClick = {
                            scope.launch {
                                authBusy = true
                                authError = null
                                api.login(username, password)
                                    .onSuccess {
                                        password = ""
                                        onAuthChanged()
                                    }
                                    .onFailure { authError = it.message }
                                authBusy = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Default.Key, contentDescription = null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(if (authBusy) "Signing in..." else "Sign in with password")
                    }
                }
            }
        }

        var inviteBusy by remember { mutableStateOf(false) }
        SectionCard(title = tr("Cloud & Invites", "Облако и приглашения"), icon = Icons.Default.Share) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = api.getCloudUrl().removePrefix("https://").removePrefix("http://"),
                    style = MaterialTheme.typography.bodySmall,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (viewer != null) {
                    Button(
                        enabled = !inviteBusy,
                        onClick = {
                            scope.launch {
                                inviteBusy = true
                                api.createInvite()
                                    .onSuccess { inviteUrl ->
                                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_SUBJECT, "Polka Cloud Invite")
                                            putExtra(Intent.EXTRA_TEXT, inviteUrl)
                                        }
                                        context.startActivity(
                                            Intent.createChooser(
                                                shareIntent,
                                                if (appLang == "ru") "Поделиться приглашением" else "Share invite link",
                                            )
                                        )
                                    }
                                    .onFailure { err ->
                                        Toast.makeText(context, err.message ?: "Failed to create invite", Toast.LENGTH_SHORT).show()
                                    }
                                inviteBusy = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            if (inviteBusy) tr("Creating invite...", "Создаём ссылку...")
                            else tr("Create & Share Invite Link", "Создать ссылку-приглашение")
                        )
                    }
                }
                OutlinedButton(
                    onClick = onDisconnectCloud,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(tr("Disconnect (Switch to Local Mode)", "Отключиться (локальный режим)"))
                }
            }
        }

        SectionCard(title = tr("Appearance", "Тема оформления"), icon = Icons.Default.Style) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf(
                    "system" to tr("System", "Система"),
                    "light" to tr("Light", "Светлая"),
                    "dark" to tr("Dark", "Тёмная"),
                ).forEach { (code, label) ->
                    val active = appTheme == code
                    Surface(
                        onClick = { onThemeChange(code) },
                        shape = RoundedCornerShape(10.dp),
                        color = if (active) {
                            MaterialTheme.colorScheme.primary.copy(alpha = 0.18f)
                        } else {
                            MaterialTheme.colorScheme.surfaceVariant
                        },
                        border = BorderStroke(
                            1.dp,
                            if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                        ),
                        modifier = Modifier.weight(1f),
                    ) {
                        Box(
                            modifier = Modifier.padding(vertical = 10.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                                color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }
            }
        }

        SectionCard(title = tr("Language", "Язык"), icon = Icons.Default.Language) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf("en" to "${langFlag("en")} English", "ru" to "${langFlag("ru")} Русский").forEach { (code, label) ->
                    val active = appLang == code
                    Surface(
                        onClick = { onLanguageChange(code) },
                        shape = RoundedCornerShape(10.dp),
                        color = if (active) {
                            MaterialTheme.colorScheme.primary.copy(alpha = 0.18f)
                        } else {
                            MaterialTheme.colorScheme.surfaceVariant
                        },
                        border = BorderStroke(
                            1.dp,
                            if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline
                        ),
                        modifier = Modifier.weight(1f),
                    ) {
                        Box(
                            modifier = Modifier.padding(vertical = 10.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }
            }
        }

        if (viewer != null) {
            SectionCard(title = tr("Notifications & Comment Privacy", "Уведомления и приватность"), icon = Icons.Default.Notifications) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Telegram comment alerts", style = MaterialTheme.typography.bodyMedium)
                        Text(
                            "Notify on replies & new comments",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(
                        checked = viewer.notifyTelegramComments,
                        onCheckedChange = { checked ->
                            scope.launch {
                                api.updateAccountPreferences(notifyTelegramComments = checked)
                                    .onSuccess { onViewerUpdated(it) }
                                    .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                            }
                        },
                    )
                }
                HorizontalDivider()
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Hide other people's comments", style = MaterialTheme.typography.bodyMedium)
                        Text(
                            "Only show your own notes on games",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(
                        checked = viewer.hideOtherComments,
                        onCheckedChange = { checked ->
                            scope.launch {
                                api.updateAccountPreferences(hideOtherComments = checked)
                                    .onSuccess { onViewerUpdated(it) }
                                    .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                            }
                        },
                    )
                }
            }
        }

        SectionCard(title = "Polka", icon = D20Icon) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "${tr("Version", "Версия")}: v${BuildConfig.VERSION_NAME}",
                    style = MaterialTheme.typography.bodySmall,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Surface(
                    onClick = {
                        openInCustomTab(context, "https://github.com/${BuildConfig.POLKA_GITHUB_REPO}")
                    },
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Icon(
                            Icons.Default.OpenInNew,
                            contentDescription = "GitHub",
                            modifier = Modifier.size(14.dp),
                            tint = MaterialTheme.colorScheme.primary,
                        )
                        Text(
                            text = "GitHub",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }
            }
            if (availableUpdate != null) {
                Button(
                    enabled = !downloadingUpdate,
                    onClick = { onInstallUpdate(availableUpdate) },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(
                        if (downloadingUpdate) tr("Downloading ${availableUpdate.tag}...", "Загрузка ${availableUpdate.tag}...")
                        else tr("Install ${availableUpdate.tag}", "Установить ${availableUpdate.tag}")
                    )
                }
            } else {
                OutlinedButton(onClick = onCheckUpdate, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(17.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(tr("Check for updates", "Проверить обновления"))
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
private fun GameDetailScreen(
    game: GameItem,
    viewer: PolkaUser?,
    ownerUsername: String,
    api: PolkaApi,
    appLang: String,
    onBack: () -> Unit,
    onGameUpdated: (GameItem) -> Unit,
    onRefreshNeeded: () -> Unit,
    onRemoved: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val isOwner = viewer != null && viewer.id == game.ownerId

    val ownedExpansions = remember(game.expansions) { game.expansions.filter { it.isOwned } }
    var inspectedExpId by remember(game.id) { mutableStateOf<Int?>(null) }
    var expansionsExpanded by remember(game.id) { mutableStateOf(false) }
    var sleevesExpanded by remember(game.id) { mutableStateOf(false) }
    var confirmRemove by remember(game.id) { mutableStateOf(false) }
    var expToRemove by remember(game.id) { mutableStateOf<ExpansionItem?>(null) }

    if (confirmRemove) {
        RemoveGameDialog(
            title = game.displayTitle(),
            kind = game.removalKind(),
            expansions = ownedExpansions.size,
            ru = appLang == "ru",
            remove = { api.removeGame(game) },
            onRemoved = onRemoved,
            onDismiss = { confirmRemove = false },
        )
    }
    expToRemove?.let { exp ->
        RemoveGameDialog(
            title = expansionTitle(exp.displayTitle(), listOf(game.titleEn, game.titleRu)),
            kind = RemovalKind.EXPANSION,
            expansions = 0,
            ru = appLang == "ru",
            remove = { api.setGameOwnership(exp.id, isOwned = false, isWishlisted = false) },
            onRemoved = {
                expToRemove = null
                inspectedExpId = null
                onGameUpdated(
                    game.copy(expansions = game.expansions.map { if (it.id == exp.id) it.copy(isOwned = false) else it })
                )
                onRefreshNeeded()
            },
            onDismiss = { expToRemove = null },
        )
    }
    var sleevesById by remember(game.id) {
        mutableStateOf(
            buildMap<Int, List<SleeveSpec>> {
                put(game.id, game.sleeves)
                ownedExpansions.forEach { put(it.id, it.sleeves) }
            }
        )
    }
    var loadingSleeves by remember(game.id) { mutableStateOf(false) }
    var openRulebook by remember { mutableStateOf<RulebookItem?>(null) }
    val openMaterial: (Material) -> Unit = { material ->
        val url = material.rulebook.urlOrPath
        val videoId = youTubeVideoId(url)
        when {
            videoId != null -> openYouTubeNative(context, videoId)
            material.kind == MaterialKind.VIDEO && url != null -> openInCustomTab(context, url)
            else -> {
                openRulebook = material.rulebook.copy(title = material.title)
            }
        }
    }

    var comments by remember(game.id) { mutableStateOf<List<CommentItem>>(emptyList()) }
    var commentDraft by remember(game.id) { mutableStateOf("") }
    var postingComment by remember(game.id) { mutableStateOf(false) }

    LaunchedEffect(game.id) {
        val needsFetch = (game.bggId != null && game.sleeves.isEmpty()) ||
            ownedExpansions.any { it.bggId != null && it.sleeves.isEmpty() }
        if (needsFetch) {
            loadingSleeves = true
            api.fetchSleeves(game.id).onSuccess { fresh ->
                sleevesById = sleevesById + fresh
            }
            loadingSleeves = false
        }
    }

    LaunchedEffect(game.id) {
        api.fetchComments(game.id, targetType = "game").onSuccess { comments = it }
    }

    val (effMinPlayers, effMaxPlayers, playersExpanded) = computeEffectivePlayers(
        game.minPlayers,
        game.maxPlayers,
        ownedExpansions,
    )

    Scaffold(
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                title = {
                    Text(
                        text = game.displayTitle(),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                },
                actions = {
                    IconButton(
                        onClick = {
                            val shareUrl = "${api.getCloudUrl()}/u/$ownerUsername?game=${game.slug}"
                            val intent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, "${game.displayTitle()} — $shareUrl")
                            }
                            context.startActivity(Intent.createChooser(intent, "Share game"))
                        }
                    ) {
                        Icon(Icons.Default.Share, contentDescription = "Share")
                    }
                    if (isOwner) {
                        IconButton(onClick = { confirmRemove = true }) {
                            Icon(Icons.Default.Delete, contentDescription = tr("Delete game", "Удалить игру"))
                        }
                    }
                },
            )
        },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Hero Cover + Core Meta
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.Top) {
                AsyncImage(
                    model = game.coverUrl,
                    contentDescription = game.displayTitle(),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(116.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant),
                )
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = game.displayTitle(),
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                    game.displayTagline()?.let {
                        Text(
                            text = it,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        StatBadge(
                            icon = if (isDuel(effMaxPlayers)) SwordsIcon else Icons.Default.Groups,
                            text = playersText(effMinPlayers, effMaxPlayers, appLang == "ru"),
                            accent = if (playersExpanded) MaterialTheme.colorScheme.primary else null,
                        )
                        StatBadge(
                            icon = Icons.Default.Schedule,
                            text = "${game.playTimeMin}m",
                            accent = playTimeColor(game.playTimeMin),
                        )
                        if (game.weight > 0) {
                            StatBadge(
                                icon = Icons.Default.Casino,
                                text = "W %.1f".format(game.weight),
                                accent = weightColor(game.weight),
                            )
                        }
                    }
                }
            }

            // Quick Action Row: Like, Play Counter Stepper (- / N / +), Score Calculator
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth(),
            ) {
                var showLikes by remember { mutableStateOf(false) }
                if (showLikes) LikedByDialog(game) { showLikes = false }
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    color = MaterialTheme.colorScheme.surface,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center,
                        modifier = Modifier
                            .defaultMinSize(minWidth = 56.dp, minHeight = 48.dp)
                            .combinedClickable(
                                onClick = {
                                    scope.launch {
                                        api.toggleLike(game.id)
                                            .onSuccess { like -> onGameUpdated(game.withLike(like)) }
                                            .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                    }
                                },
                                onLongClick = { showLikes = true },
                                onLongClickLabel = tr("Who liked it", "Кому понравилось"),
                            )
                            .padding(horizontal = 12.dp),
                    ) {
                        Icon(
                            if (game.likedByMe) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                            contentDescription = "Like",
                            modifier = Modifier.size(16.dp),
                            tint = if (game.likedByMe) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        )
                        Spacer(Modifier.width(4.dp))
                        Text("${game.likesCount}")
                    }
                }

                // Proper Play Count Stepper with Decrement & Increment!
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.weight(1f),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.padding(horizontal = 4.dp),
                    ) {
                        IconButton(
                            enabled = game.playCount > 0,
                            onClick = {
                                val next = max(0, game.playCount - 1)
                                scope.launch {
                                    api.updatePlayCount(game.id, next)
                                        .onSuccess { onGameUpdated(game.copy(playCount = it)) }
                                        .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                }
                            },
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(Icons.Default.Remove, contentDescription = "Decrement plays", modifier = Modifier.size(16.dp))
                        }
                        Text(
                            text = "${game.playCount} plays",
                            style = MaterialTheme.typography.labelMedium,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.SemiBold,
                        )
                        IconButton(
                            onClick = {
                                val next = game.playCount + 1
                                scope.launch {
                                    api.updatePlayCount(game.id, next)
                                        .onSuccess { onGameUpdated(game.copy(playCount = it)) }
                                        .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                }
                            },
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(Icons.Default.Add, contentDescription = "Increment plays", modifier = Modifier.size(16.dp))
                        }
                    }
                }

                OutlinedButton(
                    onClick = {
                        openInCustomTab(context, "${api.getCloudUrl()}/games/${game.slug}/score")
                    },
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Icon(Icons.Default.Calculate, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Score")
                }
            }

            if (game.friendsStatus.isNotEmpty()) {
                FriendStatusDetailRow(game.friendsStatus)
            }

            if (isOwner && game.isWishlisted && !game.isOwned) {
                Button(
                    onClick = {
                        scope.launch {
                            api.setGameOwnership(game.id, isOwned = true, isWishlisted = false)
                                .onSuccess {
                                    Toast.makeText(context, "Moved to Shelf", Toast.LENGTH_SHORT).show()
                                    onRefreshNeeded()
                                    onBack()
                                }
                                .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Default.Inventory2, contentDescription = null, modifier = Modifier.size(17.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(tr("Move from Wishlist to Shelf", "Перенести из вишлиста на полку"))
                }
            }

            // Photo Gallery Strip
            if (game.galleryUrls.isNotEmpty()) {
                SectionCard(title = "${tr("Photos", "Фото")} (${game.galleryUrls.size})", icon = Icons.Default.PhotoLibrary) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(game.galleryUrls) { photoUrl ->
                            AsyncImage(
                                model = photoUrl,
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(110.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { openInCustomTab(context, photoUrl) },
                            )
                        }
                    }
                }
            }

            // Expansions keep only their own materials; shared ones belong to the base game
            val splitRules = remember(game) {
                splitMaterials(game.rulebooks, game.expansions.map { it.id to it.rulebooks })
            }

            // Owned Expansions Section
            if (ownedExpansions.isNotEmpty()) {
                CollapsibleSectionCard(
                    title = "${tr("Owned Expansions", "Дополнения")} (${ownedExpansions.size})",
                    icon = Icons.Default.Layers,
                    expanded = expansionsExpanded,
                    onToggle = { expansionsExpanded = !expansionsExpanded },
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ownedExpansions.forEach { exp ->
                            val isInspected = inspectedExpId == exp.id
                            val expName = expansionTitle(exp.displayTitle(), listOf(game.titleEn, game.titleRu))
                            val expMaterials = remember(game, exp.id, appLang) {
                                curateMaterials(
                                    splitRules.byExpansion[exp.id].orEmpty(),
                                    listOf(exp.titleEn, exp.titleRu, game.titleEn, game.titleRu),
                                    appLang,
                                )
                            }
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (isInspected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f) else MaterialTheme.colorScheme.surfaceVariant,
                                border = BorderStroke(
                                    1.dp,
                                    if (isInspected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .combinedClickable(
                                        onClick = { inspectedExpId = if (isInspected) null else exp.id },
                                        onLongClick = if (isOwner) ({ expToRemove = exp }) else null,
                                        onLongClickLabel = if (isOwner) tr("Delete", "Удалить") else null,
                                    ),
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    AsyncImage(
                                        model = coverThumb(exp.coverUrl),
                                        contentDescription = exp.displayTitle(),
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .size(44.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(MaterialTheme.colorScheme.surface),
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(expName, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                        PlayersMeta(exp.minPlayers, exp.maxPlayers, appLang == "ru", listOf("${exp.playTimeMin}m"))
                                    }
                                }
                            }

                            if (isInspected) {
                                val expSleeves = sleevesById[exp.id].orEmpty()
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.Top,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        ) {
                                            if (exp.coverUrl != null) {
                                                AsyncImage(
                                                    model = exp.coverUrl,
                                                    contentDescription = exp.displayTitle(),
                                                    contentScale = ContentScale.Crop,
                                                    modifier = Modifier
                                                        .size(64.dp)
                                                        .clip(RoundedCornerShape(8.dp))
                                                        .background(MaterialTheme.colorScheme.surfaceVariant),
                                                )
                                            }
                                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                Text(
                                                    expName,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    fontWeight = FontWeight.SemiBold,
                                                )
                                                val metaParts = buildList {
                                                    add("${exp.playTimeMin}m")
                                                    if (exp.weight > 0.0) add("W ${"%.1f".format(exp.weight)}")
                                                    exp.yearPublished?.let { add(it.toString()) }
                                                }
                                                PlayersMeta(exp.minPlayers, exp.maxPlayers, appLang == "ru", metaParts)
                                            }
                                            if (isOwner) {
                                                IconButton(
                                                    onClick = { expToRemove = exp },
                                                    modifier = Modifier.size(28.dp),
                                                ) {
                                                    Icon(
                                                        Icons.Default.Delete,
                                                        contentDescription = tr("Delete expansion", "Удалить дополнение"),
                                                        modifier = Modifier.size(16.dp),
                                                    )
                                                }
                                            }
                                            IconButton(
                                                onClick = { inspectedExpId = null },
                                                modifier = Modifier.size(28.dp),
                                            ) {
                                                Icon(
                                                    Icons.Default.Close,
                                                    contentDescription = tr("Close", "Закрыть"),
                                                    modifier = Modifier.size(16.dp),
                                                )
                                            }
                                        }

                                        if (expSleeves.isNotEmpty()) {
                                            SleevePillsRow(expSleeves)
                                        }

                                        if (expMaterials.size > 0) {
                                            MaterialsList(
                                                materials = expMaterials,
                                                ru = appLang == "ru",
                                                onOpen = openMaterial,
                                            )
                                        }

                                        if (exp.bggId != null) {
                                            OutlinedButton(
                                                onClick = {
                                                    openInCustomTab(context, "https://boardgamegeek.com/boardgameexpansion/${exp.bggId}")
                                                },
                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                            ) {
                                                Text("BoardGameGeek", style = MaterialTheme.typography.labelMedium)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Rulebooks & Native YouTube Video Rules Section
            val allRulebooks = splitRules.base
            val hasEnRules = allRulebooks.any { it.effectiveLanguage() == "en" }
            val hasRuRules = allRulebooks.any { it.effectiveLanguage() == "ru" }
            var selectedRuleLang by remember(game.id, appLang) {
                mutableStateOf(
                    when {
                        appLang == "ru" && hasRuRules -> "ru"
                        appLang == "en" && hasEnRules -> "en"
                        hasRuRules -> "ru"
                        else -> "en"
                    }
                )
            }
            val activeRuleLang = if (hasEnRules && hasRuRules) selectedRuleLang else if (hasRuRules) "ru" else "en"
            val baseMaterials = remember(game, activeRuleLang) {
                curateMaterials(
                    allRulebooks.filter { it.effectiveLanguage() == activeRuleLang },
                    listOf(game.titleEn, game.titleRu),
                    activeRuleLang,
                )
            }

            if (allRulebooks.isNotEmpty()) {
                SectionCard(title = "${tr("Rules & Reference", "Правила и памятки")} (${baseMaterials.size})", icon = Icons.AutoMirrored.Filled.MenuBook) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (hasEnRules && hasRuRules) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(
                                    selected = selectedRuleLang == "ru",
                                    onClick = { selectedRuleLang = "ru" },
                                    label = { Text("${langFlag("ru")} RU") },
                                )
                                FilterChip(
                                    selected = selectedRuleLang == "en",
                                    onClick = { selectedRuleLang = "en" },
                                    label = { Text("${langFlag("en")} EN") },
                                )
                            }
                        }

                        // The single best base-game video gets a preview card instead of a row
                        val bestVideo = baseMaterials.featured.firstOrNull { youTubeVideoId(it.rulebook.urlOrPath) != null }
                        if (bestVideo != null) {
                            NativeYouTubePlayerCard(
                                videoId = youTubeVideoId(bestVideo.rulebook.urlOrPath).orEmpty(),
                                title = bestVideo.title,
                                onOpenExternal = { openMaterial(bestVideo) },
                            )
                        }

                        val baseRows = baseMaterials.copy(featured = baseMaterials.featured.filter { it != bestVideo })
                        if (baseRows.size > 0) {
                            MaterialsList(baseRows, ru = appLang == "ru", onOpen = openMaterial)
                        }
                    }
                }
            }

            // Host Notes
            game.displayNotes()?.let { notes ->
                SectionCard(title = tr("Host Notes", "Заметки"), icon = Icons.Default.StickyNote2) {
                    Text(notes, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }

            // Description
            val fullDesc = remember(game.descRu, game.descEn, appLang) {
                val raw = if (appLang == "ru") game.descRu ?: game.descEn else game.descEn ?: game.descRu
                raw?.replace(Regex("<br\\s*/?>", RegexOption.IGNORE_CASE), "\n")
                    ?.replace(Regex("</p\\s*>", RegexOption.IGNORE_CASE), "\n\n")
                    ?.replace(Regex("<[^>]+>"), "")
                    ?.replace("&amp;", "&")
                    ?.replace("&quot;", "\"")
                    ?.replace("&#39;", "'")
                    ?.replace("&nbsp;", " ")
                    ?.replace("&#10;", "\n")
                    ?.replace(Regex("\\n{3,}"), "\n\n")
                    ?.trim()
                    ?.takeIf { it.isNotBlank() }
            }
            fullDesc?.let { desc ->
                SectionCard(title = tr("About", "Об игре"), icon = D20Icon) {
                    Text(
                        text = desc,
                        style = MaterialTheme.typography.bodyMedium,
                        lineHeight = 20.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        softWrap = true,
                        maxLines = Int.MAX_VALUE,
                    )
                }
            }

            // Card Sleeves Section (lower part of card) — STRICTLY Base Game + OWNED Expansions ONLY
            val baseSleeves = sleevesById[game.id].orEmpty()
            val ownedExpSleeves = ownedExpansions.map { it to sleevesById[it.id].orEmpty() }.filter { it.second.isNotEmpty() }
            val allCombinedSleeves = aggregateSleeves(listOf(baseSleeves) + ownedExpSleeves.map { it.second })
            if (allCombinedSleeves.size == 1 && !loadingSleeves) {
                val single = allCombinedSleeves.first()
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                    ) {
                        Icon(
                            Icons.Default.Style,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            tr("Card Sleeves", "Протекторы"),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            text = single.formatSize(),
                            style = MaterialTheme.typography.labelMedium,
                            fontFamily = FontFamily.Monospace,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            text = "×${single.count}",
                            style = MaterialTheme.typography.labelMedium,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }
            } else if (baseSleeves.isNotEmpty() || ownedExpSleeves.isNotEmpty() || loadingSleeves) {
                CollapsibleSectionCard(
                    title = tr("Card Sleeves", "Протекторы"),
                    icon = Icons.Default.Style,
                    expanded = sleevesExpanded,
                    onToggle = { sleevesExpanded = !sleevesExpanded },
                ) {
                    if (loadingSleeves && baseSleeves.isEmpty() && ownedExpSleeves.isEmpty()) {
                        Text(
                            "Loading card sleeve sizes from BGG...",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (ownedExpSleeves.isNotEmpty()) {
                                val combined = aggregateSleeves(listOf(baseSleeves) + ownedExpSleeves.map { it.second })
                                Surface(
                                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(
                                            "TOTAL (BASE + ${ownedExpSleeves.size} EXP.)",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontFamily = FontFamily.Monospace,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                        SleevePillsRow(combined)
                                    }
                                }
                            }
                            if (baseSleeves.isNotEmpty()) {
                                if (ownedExpSleeves.isNotEmpty()) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        AsyncImage(
                                            model = coverThumb(game.coverUrl),
                                            contentDescription = game.displayTitle(),
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier
                                                .size(28.dp)
                                                .clip(RoundedCornerShape(6.dp))
                                                .background(MaterialTheme.colorScheme.surfaceVariant),
                                        )
                                        Text(
                                            tr("Base game", "Базовая игра"),
                                            style = MaterialTheme.typography.labelMedium,
                                            fontWeight = FontWeight.SemiBold,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                                SleevePillsRow(baseSleeves)
                            }
                            if (ownedExpSleeves.isNotEmpty()) {
                                HorizontalDivider()
                                ownedExpSleeves.forEach { (exp, list) ->
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            AsyncImage(
                                                model = coverThumb(exp.coverUrl),
                                                contentDescription = exp.displayTitle(),
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier
                                                    .size(32.dp)
                                                    .clip(RoundedCornerShape(6.dp))
                                                    .background(MaterialTheme.colorScheme.surfaceVariant),
                                            )
                                            Text(
                                                expansionTitle(exp.displayTitle(), listOf(game.titleEn, game.titleRu)),
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.SemiBold,
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                        SleevePillsRow(list)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // External Links
            val links = buildList {
                game.bggId?.let { add("BGG" to "https://boardgamegeek.com/boardgame/$it") }
                game.teseraAlias?.let { add("Tesera" to "https://tesera.ru/game/$it") }
                game.telegramUrl?.let { add("Telegram" to it) }
                game.externalLinks.forEach { add(it.label to it.url) }
            }
            if (links.isNotEmpty()) {
                SectionCard(title = tr("Links", "Ссылки"), icon = Icons.Default.Link) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        links.forEach { (label, url) ->
                            AssistChip(
                                onClick = { openInCustomTab(context, url) },
                                label = { Text(label) },
                                trailingIcon = { Icon(Icons.Default.OpenInNew, contentDescription = null, modifier = Modifier.size(14.dp)) },
                            )
                        }
                    }
                }
            }

            if (game.mechanics.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    game.mechanics.forEach { m ->
                        AssistChip(onClick = {}, label = { Text(m, style = MaterialTheme.typography.labelSmall) })
                    }
                }
            }

            // Comments Section
            SectionCard(title = "${tr("Comments", "Комментарии")} (${comments.size})", icon = Icons.Default.Comment) {
                CommentsSectionBlock(
                    comments = comments,
                    viewer = viewer,
                    commentDraft = commentDraft,
                    postingComment = postingComment,
                    onDraftChange = { commentDraft = it },
                    onDelete = { id ->
                        scope.launch {
                            api.deleteComment(id).onSuccess {
                                comments = comments.filterNot { it.id == id }
                            }
                        }
                    },
                    onPost = { replyToId ->
                        scope.launch {
                            postingComment = true
                            api.postComment(game.id, commentDraft, targetType = "game", replyToCommentId = replyToId)
                                .onSuccess {
                                    commentDraft = ""
                                    api.fetchComments(game.id, targetType = "game").onSuccess { comments = it }
                                }
                                .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                            postingComment = false
                        }
                    },
                )
            }

            Spacer(Modifier.height(16.dp))
        }
    }

    openRulebook?.let { rb ->
        RulebookReaderDialog(
            rulebook = rb,
            api = api,
            onDismiss = { openRulebook = null },
            onOpenExternal = { url -> openInCustomTab(context, url) },
        )
    }
}

@Composable
private fun StatBadge(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    text: String,
    accent: Color? = null,
) {
    val tint = accent ?: MaterialTheme.colorScheme.primary
    val bg = accent?.copy(alpha = 0.14f) ?: MaterialTheme.colorScheme.surfaceVariant
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = bg,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(13.dp), tint = tint)
            Text(
                text = text,
                style = MaterialTheme.typography.labelSmall,
                fontFamily = FontFamily.Monospace,
                fontWeight = if (accent != null) FontWeight.SemiBold else FontWeight.Normal,
                color = if (accent != null) tint else MaterialTheme.colorScheme.onSurface,
            )
        }
    }
}

private fun weightColor(weight: Double): Color = when {
    weight <= 0.0 -> Color(0xFF9E988E)
    weight < 2.0 -> Color(0xFF4ADE80)  // Light: emerald
    weight < 3.0 -> Color(0xFFFBBF24)  // Medium-light: amber
    weight < 3.8 -> Color(0xFFFB923C)  // Medium-heavy: orange
    else -> Color(0xFFF87171)          // Heavy: coral red
}

private fun playTimeColor(minutes: Int): Color = when {
    minutes <= 30 -> Color(0xFF4ADE80)  // Quick: emerald
    minutes <= 60 -> Color(0xFF38BDF8)  // Short: sky blue
    minutes <= 120 -> Color(0xFFFBBF24) // Medium: amber
    else -> Color(0xFFF87171)           // Epic: rose red
}

private fun parseHexColor(hex: String?, fallback: Color): Color {
    if (hex.isNullOrBlank()) return fallback
    return runCatching {
        Color(android.graphics.Color.parseColor(hex.trim()))
    }.getOrDefault(fallback)
}

@Composable
private fun UserAvatar(
    avatarUrl: String?,
    displayName: String,
    avatarColor: String?,
    size: androidx.compose.ui.unit.Dp,
    active: Boolean,
) {
    val bgColor = parseHexColor(avatarColor, MaterialTheme.colorScheme.primary)
    val initial = displayName.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "?"
    val ctx = LocalContext.current
    val resolvedUrl = remember(avatarUrl) {
        val cloudBase = ctx.getSharedPreferences("polka_cloud", Context.MODE_PRIVATE)
            .getString("cloud_url", "").orEmpty().trimEnd('/')
        when {
            avatarUrl.isNullOrBlank() -> null
            avatarUrl.startsWith("http://") || avatarUrl.startsWith("https://") -> avatarUrl
            cloudBase.isNotBlank() -> "$cloudBase/${avatarUrl.trimStart('/')}"
            else -> null
        }
    }
    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(bgColor.copy(alpha = 0.28f))
            .then(
                if (active) Modifier.border(1.5.dp, MaterialTheme.colorScheme.primary, CircleShape)
                else Modifier.border(1.dp, MaterialTheme.colorScheme.outline, CircleShape)
            ),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = initial,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.Bold,
            color = bgColor,
        )
        if (resolvedUrl != null) {
            AsyncImage(
                model = resolvedUrl,
                contentDescription = displayName,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

@Composable
private fun CollapsibleSectionCard(
    title: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    expanded: Boolean,
    onToggle: () -> Unit,
    content: @Composable () -> Unit,
) {
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(onClick = onToggle),
            ) {
                Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                Text(
                    title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.weight(1f),
                )
                Icon(
                    if (expanded) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(20.dp),
                )
            }
            if (expanded) {
                content()
            }
        }
    }
}

@Composable
private fun SectionCard(
    title: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    content: @Composable () -> Unit,
) {
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            }
            content()
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SleevePillsRow(sleeves: List<SleeveSpec>) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        sleeves.forEach { s ->
            val lbl = s.standardLabel()
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = s.formatSize() + (if (lbl != null) " · $lbl" else ""),
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                    )
                    Text(
                        text = "×${s.count}",
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
            }
        }
    }
}
