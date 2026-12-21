package com.polka.app.ui

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.polka.app.BuildConfig
import com.polka.app.data.PolkaApi
import com.polka.app.data.RulebookItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.security.MessageDigest

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RulebookReaderDialog(
    rulebook: RulebookItem,
    api: PolkaApi,
    onDismiss: () -> Unit,
    onOpenExternal: (String) -> Unit,
) {
    val isMarkdown = rulebook.type == "markdown" && !rulebook.content.isNullOrBlank()
    val url = rulebook.urlOrPath.orEmpty()
    val isPdf = !isMarkdown && (
        rulebook.type.equals("pdf", ignoreCase = true) ||
            url.contains(".pdf", ignoreCase = true) ||
            url.contains("/api/rulebooks/files/", ignoreCase = true)
        )

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = MaterialTheme.colorScheme.background,
        ) {
            when {
                isMarkdown -> MarkdownRulesReader(rulebook = rulebook, onDismiss = onDismiss)
                isPdf && url.isNotBlank() -> NativePdfRulesReader(
                    rulebook = rulebook,
                    url = url,
                    api = api,
                    onDismiss = onDismiss,
                    onOpenExternal = onOpenExternal,
                )
                url.isNotBlank() -> WebRulesReader(
                    rulebook = rulebook,
                    url = url,
                    onDismiss = onDismiss,
                    onOpenExternal = onOpenExternal,
                )
                else -> {
                    Scaffold(
                        topBar = {
                            TopAppBar(
                                title = { Text(rulebook.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                                navigationIcon = {
                                    IconButton(onClick = onDismiss) {
                                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Close")
                                    }
                                },
                            )
                        },
                    ) { inner ->
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(inner),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text("No rulebook content available.")
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NativePdfRulesReader(
    rulebook: RulebookItem,
    url: String,
    api: PolkaApi,
    onDismiss: () -> Unit,
    onOpenExternal: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var loading by remember(url) { mutableStateOf(true) }
    var errorMsg by remember(url) { mutableStateOf<String?>(null) }
    var fallbackToWebViewer by remember(url) { mutableStateOf(false) }
    var pdfFile by remember(url) { mutableStateOf<File?>(null) }
    var pageCount by remember(url) { mutableIntStateOf(0) }
    var zoom by remember { mutableFloatStateOf(1f) }
    var offsetX by remember { mutableFloatStateOf(0f) }

    val rendererMutex = remember(url) { Mutex() }
    var pfd by remember(url) { mutableStateOf<ParcelFileDescriptor?>(null) }
    var renderer by remember(url) { mutableStateOf<PdfRenderer?>(null) }
    val listState = rememberLazyListState()

    val currentPage by remember {
        derivedStateOf { (listState.firstVisibleItemIndex + 1).coerceAtLeast(1) }
    }

    LaunchedEffect(url) {
        loading = true
        errorMsg = null
        fallbackToWebViewer = false
        val hash = MessageDigest.getInstance("SHA-256")
            .digest(url.toByteArray())
            .joinToString("") { "%02x".format(it) }
            .take(24)
        val cacheFile = File(File(context.cacheDir, "rulebooks"), "$hash.pdf")

        // Verify cached file starts with %PDF- before reusing it
        val validCache = cacheFile.exists() && cacheFile.length() > 100 && runCatching {
            val h = ByteArray(4)
            cacheFile.inputStream().use { it.read(h) == 4 && String(h) == "%PDF" }
        }.getOrDefault(false)

        if (!validCache && cacheFile.exists()) cacheFile.delete()

        val fileResult = if (validCache) {
            Result.success(cacheFile)
        } else {
            api.downloadToFile(url, cacheFile)
        }

        fileResult
            .onSuccess { file ->
                val openAttempt = runCatching {
                    withContext(Dispatchers.IO) {
                        val fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
                        val r = PdfRenderer(fd)
                        fd to r
                    }
                }
                openAttempt
                    .onSuccess { (fd, r) ->
                        pfd = fd
                        renderer = r
                        pdfFile = file
                        pageCount = r.pageCount
                    }
                    .onFailure {
                        file.delete()
                        fallbackToWebViewer = true
                    }
            }
            .onFailure {
                // Seamlessly fall back to in-app embedded viewer (handles ddos-guard / Drive / encrypted PDFs)
                fallbackToWebViewer = true
            }
        loading = false
    }

    if (fallbackToWebViewer) {
        val fullUrl = remember(url) {
            val base = if (url.startsWith("http://") || url.startsWith("https://")) url
            else "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/${url.trimStart('/')}"
            val encoded = java.net.URLEncoder.encode(base, "UTF-8")
            "https://docs.google.com/gview?embedded=true&url=$encoded"
        }
        WebRulesReader(
            rulebook = rulebook,
            url = fullUrl,
            onDismiss = onDismiss,
            onOpenExternal = { onOpenExternal(url) },
        )
        return
    }

    DisposableEffect(url) {
        onDispose {
            runCatching { renderer?.close() }
            runCatching { pfd?.close() }
            renderer = null
            pfd = null
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(rulebook.title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleSmall)
                        if (pageCount > 0) {
                            Text(
                                "Page $currentPage of $pageCount · ${(zoom * 100).toInt()}%",
                                style = MaterialTheme.typography.labelSmall,
                                fontFamily = FontFamily.Monospace,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Close")
                    }
                },
                actions = {
                    if (pageCount > 0) {
                        IconButton(onClick = {
                            zoom = (zoom - 0.25f).coerceAtLeast(1f)
                            if (zoom <= 1f) offsetX = 0f
                        }) {
                            Icon(Icons.Default.ZoomOut, contentDescription = "Zoom out")
                        }
                        IconButton(onClick = { zoom = (zoom + 0.25f).coerceAtMost(2.5f) }) {
                            Icon(Icons.Default.ZoomIn, contentDescription = "Zoom in")
                        }
                    }
                    IconButton(onClick = { onOpenExternal(url) }) {
                        Icon(Icons.Default.OpenInNew, contentDescription = "Open externally")
                    }
                },
            )
        },
        bottomBar = {
            if (pageCount > 1) {
                Surface(
                    tonalElevation = 3.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .navigationBarsPadding()
                            .padding(horizontal = 16.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Text(
                            "$currentPage",
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                        )
                        Slider(
                            value = currentPage.toFloat(),
                            onValueChange = { target ->
                                val idx = (target.toInt() - 1).coerceIn(0, pageCount - 1)
                                scope.launch { listState.scrollToItem(idx) }
                            },
                            valueRange = 1f..pageCount.toFloat(),
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            "$pageCount",
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                        )
                    }
                }
            }
        },
    ) { inner ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(inner)
                .background(Color(0xFF141311)),
        ) {
            when {
                loading -> {
                    Column(
                        modifier = Modifier.align(Alignment.Center),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        CircularProgressIndicator()
                        Text(
                            "Loading rulebook PDF...",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                errorMsg != null -> {
                    Column(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Text(errorMsg!!, color = MaterialTheme.colorScheme.error)
                        Button(onClick = { onOpenExternal(url) }) {
                            Icon(Icons.Default.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Open in browser")
                        }
                    }
                }
                renderer != null && pageCount > 0 -> {
                    LazyColumn(
                        state = listState,
                        contentPadding = PaddingValues(10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier
                            .fillMaxSize()
                            .pointerInput(Unit) {
                                detectTransformGestures { _, pan, gestureZoom, _ ->
                                    if (gestureZoom != 1f) {
                                        zoom = (zoom * gestureZoom).coerceIn(1f, 2.5f)
                                        if (zoom <= 1.02f) offsetX = 0f
                                    } else if (zoom > 1.05f) {
                                        offsetX = (offsetX + pan.x).coerceIn(-600f * (zoom - 1f), 600f * (zoom - 1f))
                                    }
                                }
                            },
                    ) {
                        items(count = pageCount, key = { it }) { pageIndex ->
                            PdfPageCard(
                                renderer = renderer!!,
                                mutex = rendererMutex,
                                pageIndex = pageIndex,
                                zoom = zoom,
                                offsetX = offsetX,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PdfPageCard(
    renderer: PdfRenderer,
    mutex: Mutex,
    pageIndex: Int,
    zoom: Float,
    offsetX: Float,
) {
    var bitmap by remember(pageIndex) { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(pageIndex) {
        bitmap = withContext(Dispatchers.IO) {
            mutex.withLock {
                runCatching {
                    renderer.openPage(pageIndex).use { page ->
                        val targetWidth = 1440
                        val scale = targetWidth.toFloat() / page.width.coerceAtLeast(1)
                        val targetHeight = (page.height * scale).toInt().coerceIn(200, 3200)
                        val bmp = Bitmap.createBitmap(targetWidth, targetHeight, Bitmap.Config.ARGB_8888)
                        bmp.eraseColor(AndroidColor.WHITE)
                        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        bmp
                    }
                }.getOrNull()
            }
        }
    }

    Surface(
        shape = RoundedCornerShape(6.dp),
        color = Color.White,
        modifier = Modifier
            .fillMaxWidth()
            .graphicsLayer {
                scaleX = zoom
                scaleY = zoom
                translationX = offsetX
            },
    ) {
        val bmp = bitmap
        if (bmp != null) {
            Image(
                bitmap = bmp.asImageBitmap(),
                contentDescription = "Page ${pageIndex + 1}",
                contentScale = ContentScale.FillWidth,
                modifier = Modifier.fillMaxWidth(),
            )
        } else {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(420.dp),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(28.dp))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MarkdownRulesReader(
    rulebook: RulebookItem,
    onDismiss: () -> Unit,
) {
    var fontScale by remember { mutableFloatStateOf(1f) }
    val lines = remember(rulebook.content) { rulebook.content.orEmpty().lines() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(rulebook.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Close")
                    }
                },
                actions = {
                    IconButton(onClick = { fontScale = (fontScale - 0.1f).coerceAtLeast(0.8f) }) {
                        Icon(Icons.Default.Remove, contentDescription = "Smaller text")
                    }
                    IconButton(onClick = { fontScale = (fontScale + 0.1f).coerceAtMost(1.6f) }) {
                        Icon(Icons.Default.Add, contentDescription = "Larger text")
                    }
                },
            )
        },
    ) { inner ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(inner)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            lines.forEach { rawLine ->
                val line = rawLine.trim()
                when {
                    line.isEmpty() -> Spacer(Modifier.height(4.dp))
                    line.startsWith("### ") -> Text(
                        text = line.removePrefix("### ").replace("**", ""),
                        fontSize = (16 * fontScale).sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                    line.startsWith("## ") -> Text(
                        text = line.removePrefix("## ").replace("**", ""),
                        fontSize = (18 * fontScale).sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(top = 10.dp),
                    )
                    line.startsWith("# ") -> Text(
                        text = line.removePrefix("# ").replace("**", ""),
                        fontSize = (21 * fontScale).sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onBackground,
                        modifier = Modifier.padding(top = 12.dp),
                    )
                    line.startsWith("- ") || line.startsWith("* ") -> Text(
                        text = "•  " + line.drop(2).replace("**", ""),
                        fontSize = (14 * fontScale).sp,
                        lineHeight = (20 * fontScale).sp,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(start = 8.dp),
                    )
                    line == "---" || line == "***" -> HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    else -> Text(
                        text = line.replace("**", ""),
                        fontSize = (14 * fontScale).sp,
                        lineHeight = (21 * fontScale).sp,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WebRulesReader(
    rulebook: RulebookItem,
    url: String,
    onDismiss: () -> Unit,
    onOpenExternal: (String) -> Unit,
) {
    val fullUrl = remember(url) {
        if (url.startsWith("http://") || url.startsWith("https://")) url
        else "${BuildConfig.POLKA_APP_URL.trimEnd('/')}/${url.trimStart('/')}"
    }
    var progress by remember { mutableIntStateOf(0) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(rulebook.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Close")
                    }
                },
                actions = {
                    IconButton(onClick = { onOpenExternal(fullUrl) }) {
                        Icon(Icons.Default.OpenInNew, contentDescription = "Open externally")
                    }
                },
            )
        },
    ) { inner ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(inner),
        ) {
            if (progress in 1..99) {
                LinearProgressIndicator(
                    progress = { progress / 100f },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            AndroidView(
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.builtInZoomControls = true
                        settings.displayZoomControls = false
                        webViewClient = WebViewClient()
                        webChromeClient = object : WebChromeClient() {
                            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                                progress = newProgress
                            }
                        }
                        loadUrl(fullUrl)
                    }
                },
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}
