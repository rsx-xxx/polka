package com.polka.app.ui

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PlayCircle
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
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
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
import com.polka.app.data.GameItem
import com.polka.app.data.PolkaApi
import com.polka.app.data.PolkaUser
import com.polka.app.data.ReleaseInfo
import com.polka.app.data.RulebookItem
import com.polka.app.data.SearchCandidate
import com.polka.app.data.ShelfPayload
import com.polka.app.data.SleeveSpec
import com.polka.app.data.aggregateSleeves
import com.polka.app.updater.AppUpdater
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import kotlin.math.max

private enum class BottomTab(val label: String) {
    Shelf("Shelf"),
    Wishlist("Wishlist"),
    Nights("Nights"),
    Account("Account"),
}

private fun openInCustomTab(context: Context, url: String) {
    runCatching {
        CustomTabsIntent.Builder()
            .setShowTitle(true)
            .build()
            .launchUrl(context, Uri.parse(url))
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
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember { PolkaApi(context.applicationContext) }

    var activeTab by remember { mutableStateOf(BottomTab.Shelf) }
    var selectedUsername by remember(initialUsername) { mutableStateOf(initialUsername) }
    var payload by remember { mutableStateOf(api.loadCachedShelf(initialUsername)) }
    var loading by remember { mutableStateOf(payload == null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var selectedGame by remember { mutableStateOf<GameItem?>(null) }
    var selectedEvent by remember { mutableStateOf<EventItem?>(null) }
    var showAddGameDialog by remember { mutableStateOf(false) }
    var showCreateNightDialog by remember { mutableStateOf(false) }

    // In-app update state
    var availableUpdate by remember { mutableStateOf<ReleaseInfo?>(null) }
    var downloadingUpdate by remember { mutableStateOf(false) }

    fun refreshShelf(username: String? = selectedUsername) {
        scope.launch {
            loading = true
            errorMsg = null
            api.fetchShelf(username)
                .onSuccess { fresh ->
                    payload = fresh
                    selectedGame?.let { cur ->
                        selectedGame = (fresh.games + fresh.wishlist).firstOrNull { it.id == cur.id }
                    }
                    selectedEvent?.let { cur ->
                        selectedEvent = fresh.events.firstOrNull { it.id == cur.id }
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

    LaunchedEffect(Unit) {
        val latest = AppUpdater.fetchLatestRelease()
        if (latest != null && AppUpdater.isNewerVersion(latest.version, BuildConfig.VERSION_NAME)) {
            availableUpdate = latest
        }
    }

    val openGame = selectedGame
    if (openGame != null) {
        GameDetailScreen(
            game = openGame,
            viewer = payload?.viewer,
            ownerUsername = payload?.owner?.username ?: "",
            api = api,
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
        )
        return
    }

    val openEvent = selectedEvent
    if (openEvent != null) {
        EventDetailScreen(
            event = openEvent,
            shelfGames = payload?.games.orEmpty(),
            viewer = payload?.viewer,
            api = api,
            onBack = { selectedEvent = null },
            onRefreshNeeded = { refreshShelf() },
        )
        return
    }

    var shelfMenuExpanded by remember { mutableStateOf(false) }
    val viewer = payload?.viewer

    Scaffold(
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                ),
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.clickable(enabled = (payload?.shelves?.size ?: 0) > 1) {
                            shelfMenuExpanded = true
                        },
                    ) {
                        Icon(
                            imageVector = Icons.Default.Casino,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(22.dp),
                        )
                        Column {
                            Text(
                                text = when (activeTab) {
                                    BottomTab.Shelf -> payload?.owner?.displayName ?: "Polka"
                                    BottomTab.Wishlist -> "Wishlist"
                                    BottomTab.Nights -> "Game Nights"
                                    BottomTab.Account -> "Account"
                                },
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            if (activeTab == BottomTab.Shelf && payload != null) {
                                Text(
                                    text = "@${payload!!.owner.username} · ${payload!!.games.size} games",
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
                                DropdownMenuItem(
                                    text = { Text("${sh.displayName} (@${sh.username}) · ${sh.gameCount}") },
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
                                text = if (viewer != null) "@${viewer.username}" else "Sign in",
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
                    BottomTab.Shelf, BottomTab.Wishlist -> {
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
                    BottomTab.Account -> Unit
                }
            }
        },
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                NavigationBarItem(
                    selected = activeTab == BottomTab.Shelf,
                    onClick = { activeTab = BottomTab.Shelf },
                    icon = { Icon(Icons.Default.Casino, contentDescription = null) },
                    label = { Text("Shelf") },
                )
                NavigationBarItem(
                    selected = activeTab == BottomTab.Wishlist,
                    onClick = { activeTab = BottomTab.Wishlist },
                    icon = { Icon(Icons.Default.Bookmark, contentDescription = null) },
                    label = { Text("Wishlist") },
                )
                NavigationBarItem(
                    selected = activeTab == BottomTab.Nights,
                    onClick = { activeTab = BottomTab.Nights },
                    icon = { Icon(Icons.Default.CalendarMonth, contentDescription = null) },
                    label = { Text("Nights") },
                )
                NavigationBarItem(
                    selected = activeTab == BottomTab.Account,
                    onClick = { activeTab = BottomTab.Account },
                    icon = { Icon(Icons.Default.Person, contentDescription = null) },
                    label = { Text("Account") },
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
                                text = "Update ${rel.tag} ready",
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
                            Text(if (downloadingUpdate) "Downloading..." else "Install")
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
                            Text("Retry")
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
                        onOpenGame = { selectedGame = it },
                    )
                    BottomTab.Wishlist -> WishlistTab(
                        wishlist = payload!!.wishlist,
                        onOpenGame = { selectedGame = it },
                    )
                    BottomTab.Nights -> NightsTab(
                        events = payload!!.events,
                        onOpenEvent = { selectedEvent = it },
                    )
                    BottomTab.Account -> AccountTab(
                        payload = payload!!,
                        api = api,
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

    if (showCreateNightDialog && viewer != null) {
        CreateNightDialog(
            api = api,
            onDismiss = { showCreateNightDialog = false },
            onCreated = {
                showCreateNightDialog = false
                refreshShelf()
            },
        )
    }
}

@Composable
private fun CreateNightDialog(
    api: PolkaApi,
    onDismiss: () -> Unit,
    onCreated: () -> Unit,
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
                            .onSuccess {
                                Toast.makeText(context, "Game Night created", Toast.LENGTH_SHORT).show()
                                onCreated()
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
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var rsvpBusy by remember { mutableStateOf(false) }
    var comments by remember(event.id) { mutableStateOf<List<CommentItem>>(emptyList()) }
    var commentDraft by remember(event.id) { mutableStateOf("") }
    var postingComment by remember(event.id) { mutableStateOf(false) }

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
                            val url = "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/night/${event.slug}"
                            val share = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, "${event.title} — $url")
                            }
                            context.startActivity(Intent.createChooser(share, "Share Game Night"))
                        }
                    ) {
                        Icon(Icons.Default.Share, contentDescription = "Share")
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
            SectionCard(title = "Details", icon = Icons.Default.CalendarMonth) {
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

            // Players RSVP list
            if (event.rsvps.isNotEmpty() || event.invitedPlayers.isNotEmpty()) {
                SectionCard(title = "Players (${event.rsvps.size}/${event.targetPlayers})", icon = Icons.Default.Groups) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        event.rsvps.forEach { r ->
                            AssistChip(
                                onClick = {},
                                leadingIcon = {
                                    Icon(
                                        if (r.status == "going") Icons.Default.CheckCircle else Icons.Default.HelpOutline,
                                        contentDescription = null,
                                        modifier = Modifier.size(14.dp),
                                        tint = MaterialTheme.colorScheme.primary,
                                    )
                                },
                                label = { Text("${r.guestName} (${r.status})", style = MaterialTheme.typography.labelSmall) },
                            )
                        }
                    }
                }
            }

            // Native Game Voting
            if (candidateGames.isNotEmpty()) {
                SectionCard(title = "Vote for Games", icon = Icons.Default.ThumbUp) {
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
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(g.displayTitle(), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                        Text(
                                            "${g.minPlayers}–${g.maxPlayers}P · ${g.playTimeMin}m",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontFamily = FontFamily.Monospace,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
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
            SectionCard(title = "Comments (${comments.size})", icon = Icons.Default.Comment) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (comments.isEmpty()) {
                        Text("No comments yet.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else {
                        comments.forEach { c ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.Top,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            "${c.authorDisplayName} (@${c.authorUsername})",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.primary,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                        Text(c.body, style = MaterialTheme.typography.bodySmall)
                                    }
                                    if (viewer != null && viewer.id == c.authorId) {
                                        IconButton(
                                            onClick = {
                                                scope.launch {
                                                    api.deleteComment(c.id).onSuccess {
                                                        comments = comments.filterNot { it.id == c.id }
                                                    }
                                                }
                                            },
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
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedTextField(
                                value = commentDraft,
                                onValueChange = { commentDraft = it },
                                placeholder = { Text("Add a comment...") },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                            )
                            IconButton(
                                enabled = !postingComment && commentDraft.trim().isNotEmpty(),
                                onClick = {
                                    scope.launch {
                                        postingComment = true
                                        api.postComment(event.id, commentDraft, targetType = "event")
                                            .onSuccess {
                                                commentDraft = ""
                                                api.fetchComments(event.id, targetType = "event").onSuccess { comments = it }
                                            }
                                            .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                        postingComment = false
                                    }
                                },
                            ) {
                                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send")
                            }
                        }
                    }
                }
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
    var query by remember { mutableStateOf("") }
    var searching by remember { mutableStateOf(false) }
    var results by remember { mutableStateOf<List<SearchCandidate>>(emptyList()) }
    var importingKey by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.Add, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
        title = { Text("Add Game (BGG / Tesera)") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = { Text("Search game title...") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    Button(
                        enabled = !searching && query.trim().length >= 2,
                        onClick = {
                            scope.launch {
                                searching = true
                                api.searchCatalog(query)
                                    .onSuccess { results = it }
                                    .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                searching = false
                            }
                        },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    ) {
                        if (searching) {
                            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Default.Search, contentDescription = "Search")
                        }
                    }
                }

                LazyColumn(
                    modifier = Modifier.height(280.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    items(results) { item ->
                        val key = "${item.source}-${item.bggId}-${item.teseraAlias}"
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                AsyncImage(
                                    model = item.coverUrl,
                                    contentDescription = item.displayTitle(),
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(44.dp)
                                        .clip(RoundedCornerShape(6.dp)),
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = item.displayTitle(),
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = "${item.source.uppercase()}" +
                                            (item.yearPublished?.let { " · $it" } ?: ""),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                Button(
                                    enabled = importingKey == null,
                                    onClick = {
                                        scope.launch {
                                            importingKey = key
                                            api.importGame(item, defaultWishlist)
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
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                ) {
                                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(2.dp))
                                    Text(
                                        if (importingKey == key) "..." else if (defaultWishlist) "Wish" else "Add",
                                        style = MaterialTheme.typography.labelSmall,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        },
    )
}

@Composable
private fun ShelfTab(
    games: List<GameItem>,
    onOpenGame: (GameItem) -> Unit,
) {
    var query by remember { mutableStateOf("") }
    var playerFilter by remember { mutableStateOf<Int?>(null) }
    var quickOnly by remember { mutableStateOf(false) }

    val filtered = remember(games, query, playerFilter, quickOnly) {
        val q = query.trim().lowercase()
        games.filter { g ->
            val matchesQuery = q.isEmpty() ||
                g.titleEn.lowercase().contains(q) ||
                (g.titleRu?.lowercase()?.contains(q) == true) ||
                g.mechanics.any { it.lowercase().contains(q) }
            val effMax = max(g.maxPlayers, g.expansions.filter { it.isOwned }.maxOfOrNull { it.maxPlayers } ?: g.maxPlayers)
            val matchesPlayers = playerFilter == null || (g.minPlayers <= playerFilter!! && effMax >= playerFilter!!)
            val matchesTime = !quickOnly || g.playTimeMin <= 45
            matchesQuery && matchesPlayers && matchesTime
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            placeholder = { Text("Search games or mechanics...") },
            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
            trailingIcon = {
                if (query.isNotEmpty()) {
                    IconButton(onClick = { query = "" }) {
                        Icon(Icons.Default.Close, contentDescription = "Clear")
                    }
                }
            },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 6.dp),
        )

        LazyRow(
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item {
                FilterChip(
                    selected = playerFilter == null && !quickOnly,
                    onClick = { playerFilter = null; quickOnly = false },
                    label = { Text("All (${games.size})") },
                )
            }
            for (p in listOf(2, 3, 4, 5, 6)) {
                item {
                    FilterChip(
                        selected = playerFilter == p,
                        onClick = { playerFilter = if (playerFilter == p) null else p },
                        label = { Text("${p}P") },
                    )
                }
            }
            item {
                FilterChip(
                    selected = quickOnly,
                    onClick = { quickOnly = !quickOnly },
                    label = { Text("≤45m") },
                )
            }
        }

        if (filtered.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("No matching games", color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                    GameGridCard(game = game, onClick = { onOpenGame(game) })
                }
            }
        }
    }
}

@Composable
private fun GameGridCard(game: GameItem, onClick: () -> Unit) {
    val ownedExpCount = game.expansions.count { it.isOwned }
    val effMax = max(game.maxPlayers, game.expansions.filter { it.isOwned }.maxOfOrNull { it.maxPlayers } ?: game.maxPlayers)

    Card(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(1f)
                    .background(MaterialTheme.colorScheme.surfaceVariant),
            ) {
                if (game.coverUrl != null) {
                    AsyncImage(
                        model = game.coverUrl,
                        contentDescription = game.displayTitle(),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    Icon(
                        Icons.Default.Casino,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier
                            .size(36.dp)
                            .align(Alignment.Center),
                    )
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
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = game.displayTitle(),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (game.minPlayers == effMax) "${game.minPlayers}P" else "${game.minPlayers}–${effMax}P",
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        text = "${game.playTimeMin}m",
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (game.weight > 0) {
                        Text(
                            text = "W %.1f".format(game.weight),
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun WishlistTab(
    wishlist: List<GameItem>,
    onOpenGame: (GameItem) -> Unit,
) {
    if (wishlist.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("Wishlist is empty", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        return
    }
    LazyColumn(
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        items(wishlist, key = { it.id }) { game ->
            Card(
                onClick = { onOpenGame(game) },
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    AsyncImage(
                        model = game.coverUrl,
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
                        Text(
                            text = "${game.minPlayers}–${game.maxPlayers}P · ${game.playTimeMin}m" +
                                if (game.weight > 0) " · W %.1f".format(game.weight) else "",
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun NightsTab(
    events: List<EventItem>,
    onOpenEvent: (EventItem) -> Unit,
) {
    if (events.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("No upcoming game nights", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        return
    }
    LazyColumn(
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        items(events, key = { it.id }) { ev ->
            Card(
                onClick = { onOpenEvent(ev) },
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(
                            Icons.Default.CalendarMonth,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = ev.title,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Text(
                        text = "${ev.scheduledAt.take(16).replace("T", " ")} · ${ev.rsvpCount}/${ev.targetPlayers} players · ${ev.votes.size} votes",
                        style = MaterialTheme.typography.labelMedium,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.primary,
                    )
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
    }
}

@Composable
private fun AccountTab(
    payload: ShelfPayload,
    api: PolkaApi,
    availableUpdate: ReleaseInfo?,
    downloadingUpdate: Boolean,
    onAuthChanged: () -> Unit,
    onViewerUpdated: (PolkaUser) -> Unit,
    onCheckUpdate: () -> Unit,
    onInstallUpdate: (ReleaseInfo) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember { CredentialManager.create(context) }

    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var authBusy by remember { mutableStateOf(false) }
    var passkeyBusy by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }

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

                    // Native Passkey Registration button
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
                                "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/login?mobile=1"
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

        if (viewer != null) {
            SectionCard(title = "Notifications & Comment Privacy", icon = Icons.Default.Notifications) {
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

        SectionCard(title = "Polka Android App", icon = Icons.Default.SystemUpdate) {
            Text(
                text = "Installed version: v${BuildConfig.VERSION_NAME}",
                style = MaterialTheme.typography.bodySmall,
                fontFamily = FontFamily.Monospace,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (availableUpdate != null) {
                Button(
                    enabled = !downloadingUpdate,
                    onClick = { onInstallUpdate(availableUpdate) },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (downloadingUpdate) "Downloading ${availableUpdate.tag}..." else "Install ${availableUpdate.tag}")
                }
            } else {
                OutlinedButton(onClick = onCheckUpdate, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(17.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Check for updates")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun GameDetailScreen(
    game: GameItem,
    viewer: PolkaUser?,
    ownerUsername: String,
    api: PolkaApi,
    onBack: () -> Unit,
    onGameUpdated: (GameItem) -> Unit,
    onRefreshNeeded: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val isOwner = viewer != null && viewer.id == game.ownerId

    val ownedExpansions = remember(game.expansions) { game.expansions.filter { it.isOwned } }
    var activeExpIds by remember(game.id) { mutableStateOf(ownedExpansions.map { it.id }.toSet()) }
    var sleevesById by remember(game.id) {
        mutableStateOf(
            buildMap<Int, List<SleeveSpec>> {
                put(game.id, game.sleeves)
                ownedExpansions.forEach { put(it.id, it.sleeves) }
            }
        )
    }
    var loadingSleeves by remember(game.id) { mutableStateOf(false) }
    var openMarkdownRule by remember { mutableStateOf<RulebookItem?>(null) }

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

    val effMaxPlayers = max(
        game.maxPlayers,
        ownedExpansions.filter { it.id in activeExpIds }.maxOfOrNull { it.maxPlayers } ?: game.maxPlayers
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
                            val shareUrl = "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/u/$ownerUsername?game=${game.slug}"
                            val intent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, "${game.displayTitle()} — $shareUrl")
                            }
                            context.startActivity(Intent.createChooser(intent, "Share game"))
                        }
                    ) {
                        Icon(Icons.Default.Share, contentDescription = "Share")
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
                        StatBadge(icon = Icons.Default.Groups, text = "${game.minPlayers}–${effMaxPlayers}P")
                        StatBadge(icon = Icons.Default.Schedule, text = "${game.playTimeMin}m")
                        if (game.weight > 0) {
                            StatBadge(icon = Icons.Default.Casino, text = "W %.1f".format(game.weight))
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
                OutlinedButton(
                    onClick = {
                        scope.launch {
                            api.toggleLike(game.id)
                                .onSuccess { (liked, count) ->
                                    onGameUpdated(game.copy(likedByMe = liked, likesCount = count))
                                }
                                .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                        }
                    },
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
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
                        openInCustomTab(context, "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/games/${game.slug}/score")
                    },
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Icon(Icons.Default.Calculate, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Score")
                }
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
                    Text("Move from Wishlist to Shelf")
                }
            }

            // Photo Gallery Strip
            if (game.galleryUrls.isNotEmpty()) {
                SectionCard(title = "Photos (${game.galleryUrls.size})", icon = Icons.Default.PhotoLibrary) {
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

            // Owned Expansions Section
            if (ownedExpansions.isNotEmpty()) {
                SectionCard(title = "Owned Expansions (${ownedExpansions.size})", icon = Icons.Default.Layers) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ownedExpansions.forEach { exp ->
                            val isActive = exp.id in activeExpIds
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (isActive) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f) else MaterialTheme.colorScheme.surfaceVariant,
                                border = BorderStroke(
                                    1.dp,
                                    if (isActive) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        activeExpIds = if (isActive) activeExpIds - exp.id else activeExpIds + exp.id
                                    },
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(20.dp)
                                            .clip(RoundedCornerShape(5.dp))
                                            .background(if (isActive) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        if (isActive) {
                                            Icon(
                                                Icons.Default.Check,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onPrimary,
                                                modifier = Modifier.size(14.dp),
                                            )
                                        }
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(exp.displayTitle(), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                        Text(
                                            "${exp.minPlayers}–${exp.maxPlayers}P · ${exp.playTimeMin}m",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontFamily = FontFamily.Monospace,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Rulebooks & Native YouTube Video Rules Section
            val allRulebooks = game.rulebooks + ownedExpansions.flatMap { it.rulebooks }
            val hasEnRules = allRulebooks.any { it.effectiveLanguage() == "en" }
            val hasRuRules = allRulebooks.any { it.effectiveLanguage() == "ru" }
            var selectedRuleLang by remember(game.id) {
                mutableStateOf(if (hasRuRules) "ru" else "en")
            }
            val visibleRules = if (hasEnRules && hasRuRules) {
                allRulebooks.filter { it.effectiveLanguage() == selectedRuleLang }
            } else {
                allRulebooks
            }
            val ytRulebooks = visibleRules.mapNotNull { rb ->
                extractYouTubeId(rb.urlOrPath)?.let { id -> rb to id }
            }
            val docRulebooks = visibleRules.filter { extractYouTubeId(it.urlOrPath) == null }

            if (allRulebooks.isNotEmpty()) {
                SectionCard(title = "Rules & Reference (${allRulebooks.size})", icon = Icons.AutoMirrored.Filled.MenuBook) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (hasEnRules && hasRuRules) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(
                                    selected = selectedRuleLang == "ru",
                                    onClick = { selectedRuleLang = "ru" },
                                    label = { Text("RU") },
                                )
                                FilterChip(
                                    selected = selectedRuleLang == "en",
                                    onClick = { selectedRuleLang = "en" },
                                    label = { Text("EN") },
                                )
                            }
                        }

                        ytRulebooks.forEach { (rb, ytId) ->
                            YouTubeSnippetCard(
                                videoId = ytId,
                                title = rb.title,
                                onPlayNative = { openYouTubeNative(context, ytId) },
                            )
                        }

                        docRulebooks.forEach { rb ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        if (rb.type == "markdown" && !rb.content.isNullOrBlank()) {
                                            openMarkdownRule = rb
                                        } else if (!rb.urlOrPath.isNullOrBlank()) {
                                            openInCustomTab(context, rb.urlOrPath)
                                        }
                                    },
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Icon(
                                        if (rb.type == "markdown") Icons.Default.Description else Icons.Default.PictureAsPdf,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(20.dp),
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(rb.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                        Text(
                                            "${rb.effectiveLanguage().uppercase()} · ${rb.category} · ${rb.type.uppercase()}",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontFamily = FontFamily.Monospace,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Icon(Icons.Default.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }
                }
            }

            // Host Notes
            game.displayNotes()?.let { notes ->
                SectionCard(title = "Host Notes", icon = Icons.Default.StickyNote2) {
                    Text(notes, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }

            // Description
            game.displayDesc()?.let { desc ->
                SectionCard(title = "About", icon = Icons.Default.Casino) {
                    Text(desc, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }

            // Card Sleeves Section (lower part of card) — STRICTLY Base Game + OWNED Expansions ONLY
            val baseSleeves = sleevesById[game.id].orEmpty()
            val ownedExpSleeves = ownedExpansions.map { it to sleevesById[it.id].orEmpty() }.filter { it.second.isNotEmpty() }
            val activeExpSleeves = ownedExpSleeves.filter { it.first.id in activeExpIds }
            if (baseSleeves.isNotEmpty() || ownedExpSleeves.isNotEmpty() || loadingSleeves) {
                SectionCard(title = "Card Sleeves", icon = Icons.Default.Style) {
                    if (loadingSleeves && baseSleeves.isEmpty() && ownedExpSleeves.isEmpty()) {
                        Text(
                            "Loading card sleeve sizes from BGG...",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (activeExpSleeves.isNotEmpty()) {
                                val combined = aggregateSleeves(listOf(baseSleeves) + activeExpSleeves.map { it.second })
                                Surface(
                                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(
                                            "TOTAL (BASE + ${activeExpSleeves.size} ACTIVE EXP.)",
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
                                    Text("Base game", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                SleevePillsRow(baseSleeves)
                            }
                            if (ownedExpSleeves.isNotEmpty()) {
                                HorizontalDivider()
                                ownedExpSleeves.forEach { (exp, list) ->
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(exp.displayTitle(), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Medium)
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
                SectionCard(title = "Links", icon = Icons.Default.Link) {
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
            SectionCard(title = "Comments (${comments.size})", icon = Icons.Default.Comment) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (comments.isEmpty()) {
                        Text(
                            "No comments yet.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        comments.forEach { c ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.Top,
                                ) {
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(
                                            text = "${c.authorDisplayName} (@${c.authorUsername})",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.primary,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                        Text(c.body, style = MaterialTheme.typography.bodySmall)
                                    }
                                    if (viewer != null && viewer.id == c.authorId) {
                                        IconButton(
                                            onClick = {
                                                scope.launch {
                                                    api.deleteComment(c.id).onSuccess {
                                                        comments = comments.filterNot { it.id == c.id }
                                                    }
                                                }
                                            },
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
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            OutlinedTextField(
                                value = commentDraft,
                                onValueChange = { commentDraft = it },
                                placeholder = { Text("Add a comment...") },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                            )
                            IconButton(
                                enabled = !postingComment && commentDraft.trim().isNotEmpty(),
                                onClick = {
                                    scope.launch {
                                        postingComment = true
                                        api.postComment(game.id, commentDraft, targetType = "game")
                                            .onSuccess {
                                                commentDraft = ""
                                                api.fetchComments(game.id, targetType = "game").onSuccess { comments = it }
                                            }
                                            .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                                        postingComment = false
                                    }
                                },
                            ) {
                                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send")
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }

    openMarkdownRule?.let { rb ->
        AlertDialog(
            onDismissRequest = { openMarkdownRule = null },
            title = { Text(rb.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FormattedMarkdownText(rb.content.orEmpty())
                }
            },
            confirmButton = {
                TextButton(onClick = { openMarkdownRule = null }) { Text("Close") }
            },
        )
    }
}

private fun extractYouTubeId(url: String?): String? {
    if (url.isNullOrBlank()) return null
    val regex = Regex("""(?:youtube\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)([a-zA-Z0-9_-]{11})""")
    return regex.find(url)?.groupValues?.getOrNull(1)
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun YouTubeSnippetCard(
    videoId: String,
    title: String,
    onPlayNative: () -> Unit,
) {
    var playingInline by remember(videoId) { mutableStateOf(false) }
    val thumbUrl = "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(16f / 9f)
                    .background(MaterialTheme.colorScheme.background),
            ) {
                if (playingInline) {
                    val iframeHtml = """
                        <!doctype html>
                        <html><body style="margin:0;padding:0;background:#000;overflow:hidden;">
                        <iframe width="100%" height="100%"
                          style="position:fixed;inset:0;width:100vw;height:100vh;border:0;"
                          src="https://www.youtube-nocookie.com/embed/$videoId?autoplay=1&playsinline=1&rel=0"
                          referrerpolicy="strict-origin-when-cross-origin"
                          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                          allowfullscreen></iframe>
                        </body></html>
                    """.trimIndent()
                    AndroidView(
                        factory = { ctx ->
                            WebView(ctx).apply {
                                settings.javaScriptEnabled = true
                                settings.domStorageEnabled = true
                                settings.mediaPlaybackRequiresUserGesture = false
                                webChromeClient = WebChromeClient()
                                webViewClient = WebViewClient()
                                // Supplying baseUrl sends a valid Referer header, preventing YouTube Error 153
                                loadDataWithBaseURL(
                                    BuildConfig.POLKA_APP_URL,
                                    iframeHtml,
                                    "text/html",
                                    "utf-8",
                                    null
                                )
                            }
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    AsyncImage(
                        model = thumbUrl,
                        contentDescription = title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxSize()
                            .clickable { onPlayNative() },
                    )
                    Surface(
                        onClick = onPlayNative,
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier
                            .size(54.dp)
                            .align(Alignment.Center),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Default.PlayArrow,
                                contentDescription = "Play in YouTube",
                                tint = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.size(34.dp),
                            )
                        }
                    }
                }
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    Icons.Default.PlayCircle,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    text = title,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                TextButton(
                    onClick = { playingInline = !playingInline },
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                ) {
                    Text(if (playingInline) "Close" else "Inline", style = MaterialTheme.typography.labelSmall)
                }
                IconButton(onClick = onPlayNative, modifier = Modifier.size(28.dp)) {
                    Icon(Icons.Default.OpenInNew, contentDescription = "Open in YouTube app", modifier = Modifier.size(16.dp))
                }
            }
        }
    }
}

@Composable
private fun FormattedMarkdownText(markdown: String) {
    val lines = remember(markdown) { markdown.lines() }
    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        lines.forEach { raw ->
            val line = raw.trim()
            when {
                line.isEmpty() -> Spacer(Modifier.height(2.dp))
                line.startsWith("### ") -> Text(
                    text = line.removePrefix("### ").replace("**", ""),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.primary,
                )
                line.startsWith("## ") -> Text(
                    text = line.removePrefix("## ").replace("**", ""),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                )
                line.startsWith("# ") -> Text(
                    text = line.removePrefix("# ").replace("**", ""),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                line.startsWith("- ") || line.startsWith("* ") -> Text(
                    text = "• " + line.drop(2).replace("**", ""),
                    style = MaterialTheme.typography.bodySmall,
                )
                else -> Text(
                    text = line.replace("**", ""),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun StatBadge(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(13.dp), tint = MaterialTheme.colorScheme.primary)
            Text(text, style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace)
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
