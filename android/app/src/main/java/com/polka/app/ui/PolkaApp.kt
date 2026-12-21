package com.polka.app.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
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
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Casino
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Style
import androidx.compose.material.icons.filled.SystemUpdate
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
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import coil.compose.AsyncImage
import com.polka.app.BuildConfig
import com.polka.app.data.EventItem
import com.polka.app.data.GameItem
import com.polka.app.data.PolkaApi
import com.polka.app.data.ReleaseInfo
import com.polka.app.data.RulebookItem
import com.polka.app.data.ShelfPayload
import com.polka.app.data.SleeveSpec
import com.polka.app.data.aggregateSleeves
import com.polka.app.updater.AppUpdater
import kotlinx.coroutines.launch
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PolkaApp(initialUsername: String? = null) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember { PolkaApi(context.applicationContext) }

    var activeTab by remember { mutableStateOf(BottomTab.Shelf) }
    var selectedUsername by remember { mutableStateOf(initialUsername) }
    var payload by remember { mutableStateOf(api.loadCachedShelf(initialUsername)) }
    var loading by remember { mutableStateOf(payload == null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var selectedGame by remember { mutableStateOf<GameItem?>(null) }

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
                }
                .onFailure { err ->
                    errorMsg = err.message ?: "Network error"
                }
            loading = false
        }
    }

    LaunchedEffect(selectedUsername) {
        payload = api.loadCachedShelf(selectedUsername) ?: payload
        refreshShelf(selectedUsername)
    }

    // Automatic background check for newer APK release on launch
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
        )
        return
    }

    var shelfMenuExpanded by remember { mutableStateOf(false) }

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
            // Live in-app update banner whenever a newer semver APK is published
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
                            Text(if (downloadingUpdate) "Downloading..." else "Install")
                        }
                    }
                }
            }

            if (errorMsg != null && payload == null) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(errorMsg!!, color = MaterialTheme.colorScheme.error)
                        Button(onClick = { refreshShelf() }) { Text("Retry") }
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
                    )
                    BottomTab.Account -> AccountTab(
                        payload = payload!!,
                        api = api,
                        availableUpdate = availableUpdate,
                        downloadingUpdate = downloadingUpdate,
                        onAuthChanged = { refreshShelf(null) },
                        onCheckUpdate = {
                            scope.launch {
                                val latest = AppUpdater.fetchLatestRelease()
                                if (latest != null && AppUpdater.isNewerVersion(latest.version, BuildConfig.VERSION_NAME)) {
                                    availableUpdate = latest
                                    Toast.makeText(context, "Found ${latest.tag}", Toast.LENGTH_SHORT).show()
                                } else {
                                    Toast.makeText(context, "You are on the latest version (v${BuildConfig.VERSION_NAME})", Toast.LENGTH_SHORT).show()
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
private fun NightsTab(events: List<EventItem>) {
    val context = LocalContext.current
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
                onClick = {
                    openInCustomTab(context, "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/night/${ev.slug}")
                },
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = ev.title,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.weight(1f),
                        )
                        Icon(
                            Icons.Default.OpenInNew,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text(
                        text = "${ev.scheduledAt.take(16).replace("T", " ")} · ${ev.rsvpCount}/${ev.targetPlayers} players",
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
    onCheckUpdate: () -> Unit,
    onInstallUpdate: (ReleaseInfo) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var authBusy by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Profile / Sign-In Card
        Card(
            shape = RoundedCornerShape(14.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                val viewer = payload.viewer
                if (viewer != null) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        if (viewer.avatarUrl != null) {
                            AsyncImage(
                                model = viewer.avatarUrl,
                                contentDescription = viewer.displayName,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(CircleShape),
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .size(48.dp)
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
                        Column(modifier = Modifier.weight(1f)) {
                            Text(viewer.displayName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text("@${viewer.username}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                openInCustomTab(context, "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/settings")
                            },
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("Web Settings")
                        }
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    api.logout()
                                    onAuthChanged()
                                }
                            },
                        ) {
                            Text("Sign out")
                        }
                    }
                } else {
                    Text("Sign in to Polka", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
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
                    Button(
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
                        Text(if (authBusy) "Signing in..." else "Sign in")
                    }
                }
            }
        }

        // Native App & Auto-Updates Card
        Card(
            shape = RoundedCornerShape(14.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Default.SystemUpdate, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Text("Polka Android App", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                }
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
                        Text("Check for updates")
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun GameDetailScreen(
    game: GameItem,
    ownerUsername: String,
    api: PolkaApi,
    onBack: () -> Unit,
    onGameUpdated: (GameItem) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val ownedExpansions = remember(game.expansions) { game.expansions.filter { it.isOwned } }
    var activeExpIds by remember(game.id) { mutableStateOf(ownedExpansions.map { it.id }.toSet()) }
    var sleevesById by remember(game.id) {
        mutableStateOf(
            buildMap<Int, List<SleeveSpec>> {
                put(game.id, game.sleeves)
                game.expansions.forEach { put(it.id, it.sleeves) }
            }
        )
    }
    var loadingSleeves by remember(game.id) { mutableStateOf(false) }
    var openMarkdownRule by remember { mutableStateOf<RulebookItem?>(null) }

    // Auto-fetch BGG card sleeves on open if missing
    LaunchedEffect(game.id) {
        val needsFetch = (game.bggId != null && game.sleeves.isEmpty()) ||
            game.expansions.any { it.bggId != null && it.sleeves.isEmpty() }
        if (needsFetch) {
            loadingSleeves = true
            api.fetchSleeves(game.id).onSuccess { fresh ->
                sleevesById = sleevesById + fresh
            }
            loadingSleeves = false
        }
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

            // Quick Action Row: Like, +1 Play, Score Calculator
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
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
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(
                        if (game.likedByMe) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                        tint = if (game.likedByMe) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                    )
                    Spacer(Modifier.width(4.dp))
                    Text("${game.likesCount}")
                }

                OutlinedButton(
                    onClick = {
                        scope.launch {
                            api.updatePlayCount(game.id, game.playCount + 1)
                                .onSuccess { next -> onGameUpdated(game.copy(playCount = next)) }
                                .onFailure { Toast.makeText(context, it.message, Toast.LENGTH_SHORT).show() }
                        }
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("+1 Play (${game.playCount})")
                }

                OutlinedButton(
                    onClick = {
                        openInCustomTab(context, "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/games/${game.slug}/score")
                    },
                ) {
                    Text("Score")
                }
            }

            // Expansions Section
            if (ownedExpansions.isNotEmpty()) {
                SectionCard(title = "Expansions (${ownedExpansions.size})", icon = Icons.Default.Layers) {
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

            // Card Sleeves Section (Base + Expansions + Live Combined Total)
            val baseSleeves = sleevesById[game.id].orEmpty()
            val expSleeves = game.expansions.map { it to sleevesById[it.id].orEmpty() }.filter { it.second.isNotEmpty() }
            val activeExpSleeves = expSleeves.filter { it.first.id in activeExpIds }
            if (baseSleeves.isNotEmpty() || expSleeves.isNotEmpty() || loadingSleeves) {
                SectionCard(title = "Card Sleeves", icon = Icons.Default.Style) {
                    if (loadingSleeves && baseSleeves.isEmpty() && expSleeves.isEmpty()) {
                        Text("Loading card sleeve sizes from BGG...", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                                if (expSleeves.isNotEmpty()) {
                                    Text("Base game", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                SleevePillsRow(baseSleeves)
                            }
                            if (expSleeves.isNotEmpty()) {
                                HorizontalDivider()
                                expSleeves.forEach { (exp, list) ->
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

            // Rulebooks Section
            val allRulebooks = game.rulebooks + ownedExpansions.flatMap { it.rulebooks }
            if (allRulebooks.isNotEmpty()) {
                SectionCard(title = "Rules & Reference (${allRulebooks.size})", icon = Icons.AutoMirrored.Filled.MenuBook) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        allRulebooks.forEach { rb ->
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
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(rb.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                        Text(
                                            "${rb.language.uppercase()} · ${rb.category} · ${rb.type.uppercase()}",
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

            // Description
            game.displayDesc()?.let { desc ->
                SectionCard(title = "About", icon = Icons.Default.Casino) {
                    Text(desc, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }

            // Mechanics
            if (game.mechanics.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    game.mechanics.forEach { m ->
                        AssistChip(onClick = {}, label = { Text(m, style = MaterialTheme.typography.labelSmall) })
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }

    openMarkdownRule?.let { rb ->
        AlertDialog(
            onDismissRequest = { openMarkdownRule = null },
            title = { Text(rb.title) },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    Text(rb.content.orEmpty(), style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = {
                TextButton(onClick = { openMarkdownRule = null }) { Text("Close") }
            },
        )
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
