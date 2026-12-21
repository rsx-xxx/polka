package com.polka.app.ui

import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.polka.app.data.InviteInfo
import com.polka.app.data.LocalGame
import com.polka.app.data.LocalShelfStore
import com.polka.app.data.PolkaApi
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LocalModeScreen(
    api: PolkaApi,
    appLang: String,
    pendingInviteLink: String?,
    onConsumeInviteLink: () -> Unit,
    onCloudConnected: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val store = remember { LocalShelfStore(context.applicationContext) }
    var games by remember { mutableStateOf(store.load()) }
    var showAddDialog by remember { mutableStateOf(false) }
    var showImportDialog by remember { mutableStateOf(false) }
    var showShareDialog by remember { mutableStateOf(false) }
    var showInviteDialog by remember { mutableStateOf(false) }
    var initialInviteInput by remember { mutableStateOf("") }
    var connectingQr by remember { mutableStateOf(false) }

    val ru = appLang == "ru"

    fun handleScannedOrPastedLink(raw: String) {
        val connectParsed = PolkaApi.parseConnectLink(raw)
        if (connectParsed != null) {
            connectingQr = true
            scope.launch {
                api.exchangeConnectToken(connectParsed.first, connectParsed.second)
                    .onSuccess { username ->
                        connectingQr = false
                        Toast.makeText(
                            context,
                            if (username.isNotBlank()) "Connected as @$username" else "Connected to Polka cloud",
                            Toast.LENGTH_SHORT,
                        ).show()
                        onCloudConnected()
                    }
                    .onFailure { err ->
                        connectingQr = false
                        Toast.makeText(
                            context,
                            err.message ?: if (ru) "Ссылка устарела" else "Connect link expired",
                            Toast.LENGTH_LONG,
                        ).show()
                    }
            }
            return
        }
        initialInviteInput = raw
        showInviteDialog = true
    }

    fun launchQrScanner() {
        val options = GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .enableAutoZoom()
            .build()
        val scanner = GmsBarcodeScanning.getClient(context, options)
        scanner.startScan()
            .addOnSuccessListener { barcode ->
                val raw = barcode.rawValue?.trim()
                if (!raw.isNullOrBlank()) {
                    handleScannedOrPastedLink(raw)
                }
            }
            .addOnFailureListener { err ->
                Toast.makeText(
                    context,
                    err.message ?: if (ru) "Не удалось открыть сканер QR" else "Could not open QR scanner",
                    Toast.LENGTH_SHORT,
                ).show()
            }
    }

    LaunchedEffect(pendingInviteLink) {
        if (!pendingInviteLink.isNullOrBlank()) {
            initialInviteInput = pendingInviteLink
            showInviteDialog = true
            onConsumeInviteLink()
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "Polka",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            text = if (ru) "Локальная полка · на устройстве" else "Local shelf · on device",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { showImportDialog = true }) {
                        Icon(
                            Icons.Default.Download,
                            contentDescription = if (ru) "Импорт" else "Import",
                        )
                    }
                    IconButton(onClick = { showShareDialog = true }) {
                        Icon(
                            Icons.Default.Share,
                            contentDescription = if (ru) "Поделиться" else "Share",
                        )
                    }
                    IconButton(onClick = { launchQrScanner() }) {
                        Icon(
                            Icons.Default.QrCodeScanner,
                            contentDescription = if (ru) "Сканировать QR" else "Scan QR",
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.surface,
                ),
            )
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { showAddDialog = true }) {
                Icon(Icons.Default.Add, contentDescription = if (ru) "Добавить игру" else "Add game")
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                Icons.Default.Cloud,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = if (ru) "Войти в облако" else "Sign in to Cloud",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        Text(
                            text = if (ru) {
                                "Отсканируйте QR из Настроек на сайте или из Telegram-бота (/app), либо вставьте ссылку-приглашение от друга."
                            } else {
                                "Scan the QR code from Web Settings or the Telegram bot (/app) to sign in instantly, or paste a friend's invite link."
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Button(
                            enabled = !connectingQr,
                            onClick = { launchQrScanner() },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            if (connectingQr) {
                                CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                                Spacer(Modifier.width(8.dp))
                                Text(if (ru) "Подключение..." else "Connecting...")
                            } else {
                                Icon(Icons.Default.QrCodeScanner, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(if (ru) "Сканировать QR-код" else "Scan QR code")
                            }
                        }
                        OutlinedButton(
                            enabled = !connectingQr,
                            onClick = {
                                initialInviteInput = ""
                                showInviteDialog = true
                            },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Icon(Icons.Default.Link, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(if (ru) "Вставить ссылку входа / приглашения" else "Paste connect or invite link")
                        }
                    }
                }
            }

            if (games.isEmpty()) {
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 36.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(
                                text = if (ru) "Локальная полка пуста" else "Your local shelf is empty",
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                text = if (ru) "Нажмите + чтобы добавить первую игру" else "Tap + to add your first board game",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            } else {
                items(games, key = { it.id }) { game ->
                    LocalGameCard(
                        game = game,
                        ru = ru,
                        onIncrementPlay = { games = store.incrementPlay(game.id) },
                        onDelete = { games = store.deleteGame(game.id) },
                    )
                }
            }
        }
    }

    if (showAddDialog) {
        AddLocalGameDialog(
            ru = ru,
            onDismiss = { showAddDialog = false },
            onAdd = { title, minP, maxP, time, cat, notes ->
                games = store.addGame(title, minP, maxP, time, cat, notes)
                showAddDialog = false
            },
        )
    }

    if (showShareDialog) {
        AlertDialog(
            onDismissRequest = { showShareDialog = false },
            title = { Text(if (ru) "Поделиться полкой" else "Share local shelf") },
            text = {
                Text(
                    if (ru) {
                        "Отправьте список игр текстом или экспортируйте JSON, который друг сможет импортировать в Polka."
                    } else {
                        "Share your shelf as a readable list or export JSON that a friend can import into Polka."
                    }
                )
            },
            confirmButton = {
                Button(onClick = {
                    showShareDialog = false
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, "Polka Shelf")
                        putExtra(Intent.EXTRA_TEXT, store.exportText())
                    }
                    context.startActivity(Intent.createChooser(intent, if (ru) "Поделиться списком" else "Share list"))
                }) {
                    Text(if (ru) "Текст" else "Text list")
                }
            },
            dismissButton = {
                OutlinedButton(onClick = {
                    showShareDialog = false
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "application/json"
                        putExtra(Intent.EXTRA_SUBJECT, "polka-shelf.json")
                        putExtra(Intent.EXTRA_TEXT, store.exportJson())
                    }
                    context.startActivity(Intent.createChooser(intent, if (ru) "Экспорт JSON" else "Export JSON"))
                }) {
                    Text("JSON")
                }
            },
        )
    }

    if (showImportDialog) {
        var rawJson by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showImportDialog = false },
            title = { Text(if (ru) "Импорт JSON" else "Import shelf JSON") },
            text = {
                OutlinedTextField(
                    value = rawJson,
                    onValueChange = { rawJson = it },
                    label = { Text(if (ru) "Вставьте JSON полки" else "Paste exported JSON") },
                    minLines = 4,
                    maxLines = 8,
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                Button(onClick = {
                    store.importJson(rawJson)
                        .onSuccess { count ->
                            games = store.load()
                            showImportDialog = false
                            Toast.makeText(
                                context,
                                if (ru) "Импортировано игр: $count" else "Imported $count games",
                                Toast.LENGTH_SHORT,
                            ).show()
                        }
                        .onFailure { err ->
                            Toast.makeText(
                                context,
                                err.message ?: if (ru) "Неверный JSON" else "Invalid JSON",
                                Toast.LENGTH_SHORT,
                            ).show()
                        }
                }) {
                    Text(if (ru) "Импортировать" else "Import")
                }
            },
            dismissButton = {
                TextButton(onClick = { showImportDialog = false }) {
                    Text(if (ru) "Отмена" else "Cancel")
                }
            },
        )
    }

    if (showInviteDialog) {
        InviteConnectDialog(
            api = api,
            ru = ru,
            initialLink = initialInviteInput,
            onDismiss = { showInviteDialog = false },
            onConnected = {
                showInviteDialog = false
                onCloudConnected()
            },
        )
    }
}

@Composable
private fun LocalGameCard(
    game: LocalGame,
    ru: Boolean,
    onIncrementPlay: () -> Unit,
    onDelete: () -> Unit,
) {
    Card(
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = game.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                val meta = buildList {
                    if (game.minPlayers != null && game.maxPlayers != null) {
                        add(if (game.minPlayers == game.maxPlayers) "${game.minPlayers}p" else "${game.minPlayers}–${game.maxPlayers}p")
                    }
                    if (game.playingTime != null) add("${game.playingTime}m")
                    if (game.category.isNotBlank()) add(game.category)
                    add(if (ru) "Партий: ${game.playCount}" else "Plays: ${game.playCount}")
                }
                Text(
                    text = meta.joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (game.notes.isNotBlank()) {
                    Text(
                        text = game.notes,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            IconButton(onClick = onIncrementPlay) {
                Icon(
                    Icons.Default.PlayArrow,
                    contentDescription = if (ru) "+1 партия" else "+1 play",
                    tint = MaterialTheme.colorScheme.primary,
                )
            }
            IconButton(onClick = onDelete) {
                Icon(
                    Icons.Default.Delete,
                    contentDescription = if (ru) "Удалить" else "Delete",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun AddLocalGameDialog(
    ru: Boolean,
    onDismiss: () -> Unit,
    onAdd: (String, Int?, Int?, Int?, String, String) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var minP by remember { mutableStateOf("") }
    var maxP by remember { mutableStateOf("") }
    var time by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (ru) "Добавить игру локально" else "Add local game") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text(if (ru) "Название *" else "Title *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = minP,
                        onValueChange = { minP = it.filter(Char::isDigit) },
                        label = { Text(if (ru) "От игр." else "Min p") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = maxP,
                        onValueChange = { maxP = it.filter(Char::isDigit) },
                        label = { Text(if (ru) "До игр." else "Max p") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = time,
                        onValueChange = { time = it.filter(Char::isDigit) },
                        label = { Text(if (ru) "Мин" else "Min") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                }
                OutlinedTextField(
                    value = category,
                    onValueChange = { category = it },
                    label = { Text(if (ru) "Категория" else "Category") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text(if (ru) "Заметки" else "Notes") },
                    maxLines = 3,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            Button(
                enabled = title.trim().isNotEmpty(),
                onClick = {
                    onAdd(
                        title,
                        minP.toIntOrNull(),
                        maxP.toIntOrNull(),
                        time.toIntOrNull(),
                        category,
                        notes,
                    )
                },
            ) {
                Text(if (ru) "Добавить" else "Add")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(if (ru) "Отмена" else "Cancel")
            }
        },
    )
}

@Composable
fun InviteConnectDialog(
    api: PolkaApi,
    ru: Boolean,
    initialLink: String = "",
    onDismiss: () -> Unit,
    onConnected: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var inviteLink by remember { mutableStateOf(initialLink) }
    var validated by remember { mutableStateOf<InviteInfo?>(null) }
    var existingAccountMode by remember { mutableStateOf(false) }
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    fun verifyLink() {
        val connectParsed = PolkaApi.parseConnectLink(inviteLink)
        if (connectParsed != null) {
            busy = true
            error = null
            scope.launch {
                api.exchangeConnectToken(connectParsed.first, connectParsed.second)
                    .onSuccess {
                        busy = false
                        onConnected()
                    }
                    .onFailure { err ->
                        error = err.message ?: if (ru) "Ссылка входа устарела" else "Connect link expired"
                        busy = false
                    }
            }
            return
        }

        val parsed = PolkaApi.parseInviteLink(inviteLink)
        if (parsed == null) {
            error = if (ru) {
                "Нужна ссылка входа (/app/connect/...) или приглашения (/join/...)"
            } else {
                "Enter a valid connect link (/app/connect/...) or invite link (/join/...)"
            }
            return
        }
        busy = true
        error = null
        scope.launch {
            api.validateInvite(parsed.first, parsed.second)
                .onSuccess { info ->
                    validated = info
                    busy = false
                }
                .onFailure { err ->
                    error = err.message ?: if (ru) "Недействительное приглашение" else "Invalid invite link"
                    busy = false
                }
        }
    }

    LaunchedEffect(initialLink) {
        if (initialLink.isNotBlank() && validated == null) {
            verifyLink()
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                if (validated == null) {
                    if (ru) "Подключение по приглашению" else "Connect via invite link"
                } else if (existingAccountMode) {
                    if (ru) "Вход в облако" else "Sign in to cloud"
                } else {
                    if (ru) "Создать аккаунт в облаке" else "Create cloud account"
                }
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                val info = validated
                if (info == null) {
                    Text(
                        text = if (ru) {
                            "Вставьте ссылку-приглашение от друга. Без приглашения подключиться к облаку нельзя."
                        } else {
                            "Paste an invite link from a friend. Connecting to a cloud requires a valid invite."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    OutlinedTextField(
                        value = inviteLink,
                        onValueChange = {
                            inviteLink = it
                            error = null
                        },
                        label = { Text(if (ru) "Ссылка-приглашение" else "Invite link") },
                        placeholder = { Text("https://.../join/...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                } else {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(
                                text = info.serverUrl.removePrefix("https://").removePrefix("http://"),
                                style = MaterialTheme.typography.labelMedium,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.SemiBold,
                            )
                            if (!info.inviter.isNullOrBlank()) {
                                Text(
                                    text = if (ru) "Приглашение от ${info.inviter}" else "Invited by ${info.inviter}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = username,
                        onValueChange = { username = it.lowercase().filter { c -> c.isLetterOrDigit() || c == '_' || c == '-' } },
                        label = { Text(if (ru) "Логин" else "Username") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text(if (ru) "Пароль (от 8 символов)" else "Password (8+ chars)") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    TextButton(
                        onClick = {
                            existingAccountMode = !existingAccountMode
                            error = null
                        },
                    ) {
                        Text(
                            if (existingAccountMode) {
                                if (ru) "Нет аккаунта? Создать по приглашению" else "New here? Create account with invite"
                            } else {
                                if (ru) "Уже есть аккаунт? Войти" else "Already have an account? Sign in"
                            }
                        )
                    }
                }

                if (!error.isNullOrBlank()) {
                    Text(
                        text = error!!,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }
        },
        confirmButton = {
            val info = validated
            if (info == null) {
                Button(
                    enabled = !busy && inviteLink.isNotBlank(),
                    onClick = { verifyLink() },
                ) {
                    if (busy) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                    }
                    Text(if (ru) "Проверить" else "Verify")
                }
            } else {
                Button(
                    enabled = !busy && username.isNotBlank() && password.length >= 8,
                    onClick = {
                        busy = true
                        error = null
                        scope.launch {
                            api.connectCloud(info.serverUrl, info.code)
                            val res = if (existingAccountMode) {
                                api.login(username, password)
                            } else {
                                api.registerWithInvite(username, password, info.code)
                            }
                            res.onSuccess {
                                busy = false
                                onConnected()
                            }.onFailure { err ->
                                api.disconnectCloud()
                                error = err.message ?: if (ru) "Ошибка подключения" else "Connection failed"
                                busy = false
                            }
                        }
                    },
                ) {
                    if (busy) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                    }
                    Text(
                        if (existingAccountMode) {
                            if (ru) "Войти" else "Sign in"
                        } else {
                            if (ru) "Подключиться" else "Join cloud"
                        }
                    )
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(if (ru) "Отмена" else "Cancel")
            }
        },
    )
}
