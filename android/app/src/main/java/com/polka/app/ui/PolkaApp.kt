package com.polka.app.ui

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.ui.viewinterop.AndroidView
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
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Casino
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Comment
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.StickyNote2
import androidx.compose.material.icons.filled.Style
import androidx.compose.material.icons.filled.SystemUpdate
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
    var showAddGameDialog by remember { mutableStateOf(false) }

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

    var shelfMenuExpanded by remember { mutableStateOf(false) }
    val viewer = payload?.viewer
    val isViewingOwnShelf = viewer != null && payload?.owner?.id == viewer.id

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
                    // Explicit Signed-In vs Guest status chip
                    Surface(
                        onClick = { activeTab = BottomTab.Account },
                        shape = RoundedCornerShape(12.dp),
                        color = if (viewer != null) {
                            MaterialTheme.colorScheme.primaryContainer
                        } else {
                            MaterialTheme.colorScheme.surfaceVariant
                        },
                    ) {
                        Text(
                            text = if (viewer != null) "@${viewer.username}" else "Sign in",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Medium,
                            color = if (viewer != null) {
                                MaterialTheme.colorScheme.onPrimaryContainer
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        )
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
            if ((activeTab == BottomTab.Shelf || activeTab == BottomTab.Wishlist) && viewer != null) {
                FloatingActionButton(
                    onClick = { showAddGameDialog = true },
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Add game")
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

    if (showAddGameDialog && (viewer != null || isViewingOwnShelf)) {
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
    onViewerUpdated: (PolkaUser) -> Unit,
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
        val viewer = payload.viewer

        // Clear Signed-In vs Guest Status Card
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

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                openInCustomTab(context, "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/settings")
                            },
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("Passkeys & TG")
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
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            "Not signed in (Guest mode)",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            "Sign in to add games, log plays, like, and comment.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }

                    // Primary: Passkey (Biometric) & Telegram Login via secure mobile callback
                    Button(
                        onClick = {
                            openInCustomTab(
                                context,
                                "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/api/auth/mobile-callback"
                            )
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Default.Fingerprint, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Sign in with Passkey or Telegram")
                    }

                    HorizontalDivider()

                    Text(
                        "Or sign in with password",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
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
                        Text(if (authBusy) "Signing in..." else "Sign in with password")
                    }
                }
            }
        }

        // Notifications & Comment Privacy Card (when signed in)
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

        // Native App & Auto-Updates Card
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

    // Comments state
    var comments by remember(game.id) { mutableStateOf<List<CommentItem>>(emptyList()) }
    var commentDraft by remember(game.id) { mutableStateOf("") }
    var postingComment by remember(game.id) { mutableStateOf(false) }

    // Auto-fetch BGG card sleeves ONLY for base game + OWNED expansions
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

    // Load comments
    LaunchedEffect(game.id) {
        api.fetchComments(game.id).onSuccess { comments = it }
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

            // Owner Wishlist <-> Shelf Toggle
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

            // Rulebooks & YouTube Video Rules Section
            val allRulebooks = game.rulebooks + ownedExpansions.flatMap { it.rulebooks }
            val hasEnRules = allRulebooks.any { it.language.equals("en", ignoreCase = true) }
            val hasRuRules = allRulebooks.any { it.language.equals("ru", ignoreCase = true) }
            var selectedRuleLang by remember(game.id) {
                mutableStateOf(if (hasRuRules) "ru" else "en")
            }
            val visibleRules = if (hasEnRules && hasRuRules) {
                allRulebooks.filter { it.language.equals(selectedRuleLang, ignoreCase = true) }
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

                        // Inline YouTube Video Rules Snippets
                        ytRulebooks.forEach { (rb, ytId) ->
                            YouTubeSnippetCard(
                                videoId = ytId,
                                title = rb.title,
                                onOpenExternal = { rb.urlOrPath?.let { openInCustomTab(context, it) } },
                            )
                        }

                        // PDF & Markdown Rulebooks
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

            // External Links (BGG, Tesera, Telegram, Custom)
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

            // Mechanics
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
                                        api.postComment(game.id, commentDraft)
                                            .onSuccess {
                                                commentDraft = ""
                                                api.fetchComments(game.id).onSuccess { comments = it }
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
    onOpenExternal: () -> Unit,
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
                    AndroidView(
                        factory = { ctx ->
                            WebView(ctx).apply {
                                settings.javaScriptEnabled = true
                                settings.domStorageEnabled = true
                                settings.mediaPlaybackRequiresUserGesture = false
                                webChromeClient = WebChromeClient()
                                webViewClient = WebViewClient()
                                loadUrl("https://www.youtube-nocookie.com/embed/$videoId?autoplay=1&rel=0")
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
                            .clickable { playingInline = true },
                    )
                    Surface(
                        onClick = { playingInline = true },
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier
                            .size(52.dp)
                            .align(Alignment.Center),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Default.PlayArrow,
                                contentDescription = "Play video",
                                tint = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.size(32.dp),
                            )
                        }
                    }
                }
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                IconButton(onClick = onOpenExternal, modifier = Modifier.size(28.dp)) {
                    Icon(Icons.Default.OpenInNew, contentDescription = "Open in YouTube", modifier = Modifier.size(16.dp))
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
