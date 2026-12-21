package com.polka.app.ui

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ViewColumn
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.polka.app.BuildConfig
import com.polka.app.data.PolkaApi
import com.polka.app.data.RulebookItem
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.interactive.documentnavigation.outline.PDOutlineItem
import com.tom_roush.pdfbox.text.PDFTextStripper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.security.MessageDigest
import kotlin.coroutines.resume
import kotlin.math.roundToInt

private const val PDF_MIN_ZOOM = 1f
private const val PDF_MAX_ZOOM = 3f
private const val PDF_RENDER_BUCKET_PX = 256
private const val PDF_MAX_RENDER_WIDTH_PX = 2048

// A page is treated as a two-page spread when it is at least this much wider than it is tall.
private const val PDF_WIDE_PAGE_RATIO = 1.2f

private data class PdfPageSize(val width: Float, val height: Float)

// One logical page in the list. half: -1 = full page, 0 = left half, 1 = right half.
private data class PdfSlot(val pageIndex: Int, val half: Int)

// A bookmark from the PDF's own outline (table of contents). depth is the nesting level.
private data class PdfTopic(val title: String, val pageIndex: Int, val depth: Int)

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
    var pageSizes by remember(url) { mutableStateOf<List<PdfPageSize>>(emptyList()) }
    var splitWidePages by remember(url) { mutableStateOf(false) }
    var zoom by remember { mutableFloatStateOf(PDF_MIN_ZOOM) }
    var searchOpen by remember(url) { mutableStateOf(false) }
    var searchQuery by remember(url) { mutableStateOf("") }
    var pageTexts by remember(url) { mutableStateOf<Map<Int, String>>(emptyMap()) }
    var indexingPages by remember(url) { mutableStateOf(false) }
    var indexedCount by remember(url) { mutableIntStateOf(0) }
    var ocrFallbackUsed by remember(url) { mutableStateOf(false) }
    var activeMatchIdx by remember(url) { mutableIntStateOf(0) }
    var topicsOpen by remember(url) { mutableStateOf(false) }
    var topics by remember(url) { mutableStateOf<List<PdfTopic>?>(null) }

    val rendererMutex = remember(url) { Mutex() }
    var pfd by remember(url) { mutableStateOf<ParcelFileDescriptor?>(null) }
    var renderer by remember(url) { mutableStateOf<PdfRenderer?>(null) }
    val listState = rememberLazyListState()
    val horizontalScrollState = rememberScrollState()
    val density = LocalDensity.current

    val slots = remember(pageSizes, splitWidePages) { buildPdfSlots(pageSizes, splitWidePages) }

    val matchingPages = remember(pageTexts, searchQuery, pageCount) {
        val q = searchQuery.trim()
        if (q.isEmpty() || pageCount == 0) emptyList()
        else (0 until pageCount).filter { idx ->
            pageTexts[idx]?.contains(q, ignoreCase = true) == true
        }
    }

    LaunchedEffect(matchingPages) {
        if (matchingPages.isEmpty()) {
            activeMatchIdx = 0
        } else {
            activeMatchIdx = activeMatchIdx.coerceIn(0, matchingPages.lastIndex)
            val targetPage = matchingPages[activeMatchIdx]
            val slotIdx = slots.indexOfFirst { it.pageIndex == targetPage }
            if (slotIdx >= 0) listState.scrollToItem(slotIdx)
        }
    }

    // Load the PDF outline once, the first time the topics sheet is opened.
    LaunchedEffect(topicsOpen, pdfFile) {
        val file = pdfFile
        if (!topicsOpen || file == null || topics != null) return@LaunchedEffect
        topics = withContext(Dispatchers.IO) {
            runCatching { PDFBoxResourceLoader.init(context.applicationContext) }
            runCatching { readPdfTopics(file) }.getOrDefault(emptyList())
        }
    }

    // Lazily extract embedded PDF text via PDFBox, falling back to ML Kit OCR for scanned pages.
    LaunchedEffect(searchOpen, pdfFile, renderer, pageCount) {
        val file = pdfFile
        val activeRenderer = renderer
        if (!searchOpen || file == null || activeRenderer == null || pageCount == 0) return@LaunchedEffect
        if (indexedCount >= pageCount) return@LaunchedEffect

        indexingPages = true
        val extracted = HashMap<Int, String>(pageTexts)
        withContext(Dispatchers.IO) {
            runCatching { PDFBoxResourceLoader.init(context.applicationContext) }
            val pdfBoxTexts = runCatching {
                PDDocument.load(file).use { doc ->
                    val stripper = PDFTextStripper()
                    (0 until doc.numberOfPages).associateWith { idx ->
                        stripper.startPage = idx + 1
                        stripper.endPage = idx + 1
                        runCatching { stripper.getText(doc).orEmpty() }.getOrDefault("")
                    }
                }
            }.getOrDefault(emptyMap())

            var recognizer: com.google.mlkit.vision.text.TextRecognizer? = null
            try {
                for (i in 0 until pageCount) {
                    val embedded = pdfBoxTexts[i].orEmpty()
                    val text = if (embedded.isNotBlank()) {
                        embedded
                    } else {
                        withContext(Dispatchers.Main) { ocrFallbackUsed = true }
                        val rec = recognizer ?: TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).also {
                            recognizer = it
                        }
                        val bmp = rendererMutex.withLock {
                            runCatching { renderPdfSlice(activeRenderer, PdfSlot(i, -1), 1024) }.getOrNull()
                        }
                        if (bmp != null) {
                            try {
                                recognizeTextMlKit(rec, bmp)
                            } finally {
                                bmp.recycle()
                            }
                        } else {
                            ""
                        }
                    }
                    extracted[i] = text
                    val snapshot = extracted.toMap()
                    withContext(Dispatchers.Main) {
                        pageTexts = snapshot
                        indexedCount = i + 1
                    }
                }
            } finally {
                runCatching { recognizer?.close() }
            }
        }
        indexingPages = false
    }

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
                        val sizes = List(r.pageCount) { index ->
                            r.openPage(index).use { page ->
                                PdfPageSize(page.width.toFloat(), page.height.toFloat())
                            }
                        }
                        Triple(fd, r, sizes)
                    }
                }
                openAttempt
                    .onSuccess { (fd, r, sizes) ->
                        pfd = fd
                        renderer = r
                        pdfFile = file
                        pageCount = r.pageCount
                        pageSizes = sizes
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
            Column {
                TopAppBar(
                    title = {
                        Column {
                            Text(rulebook.title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleSmall)
                            if (pageCount > 0) {
                                Text(
                                    "Page $currentPage of ${slots.size} · ${(zoom * 100).toInt()}%",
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
                            IconButton(onClick = { topicsOpen = true }) {
                                Icon(Icons.AutoMirrored.Filled.List, contentDescription = "Topics")
                            }
                            IconButton(onClick = { searchOpen = !searchOpen }) {
                                Icon(
                                    Icons.Default.Search,
                                    contentDescription = if (searchOpen) "Close search" else "Search text",
                                    tint = if (searchOpen) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                                )
                            }
                            IconButton(onClick = { splitWidePages = !splitWidePages }) {
                                Icon(
                                    Icons.Default.ViewColumn,
                                    contentDescription = if (splitWidePages) "Show full pages" else "Split two-page spreads",
                                    tint = if (splitWidePages) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                                )
                            }
                            IconButton(onClick = {
                                zoom = (zoom - 0.25f).coerceAtLeast(PDF_MIN_ZOOM)
                            }) {
                                Icon(Icons.Default.ZoomOut, contentDescription = "Zoom out")
                            }
                            IconButton(onClick = {
                                zoom = (zoom + 0.25f).coerceAtMost(PDF_MAX_ZOOM)
                            }) {
                                Icon(Icons.Default.ZoomIn, contentDescription = "Zoom in")
                            }
                        }
                        IconButton(onClick = { onOpenExternal(url) }) {
                            Icon(Icons.Default.OpenInNew, contentDescription = "Open externally")
                        }
                    },
                )
                if (searchOpen && pageCount > 0) {
                    Surface(tonalElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            OutlinedTextField(
                                value = searchQuery,
                                onValueChange = {
                                    searchQuery = it
                                    activeMatchIdx = 0
                                },
                                placeholder = {
                                    Text(
                                        if (indexingPages) {
                                            if (ocrFallbackUsed) "OCR $indexedCount/$pageCount…" else "Indexing $indexedCount/$pageCount…"
                                        } else {
                                            "Search rulebook…"
                                        },
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                                trailingIcon = {
                                    if (searchQuery.isNotEmpty()) {
                                        IconButton(onClick = { searchQuery = "" }) {
                                            Icon(Icons.Default.Close, contentDescription = "Clear search")
                                        }
                                    }
                                },
                            )
                            val statusText = when {
                                indexingPages && searchQuery.isBlank() -> "$indexedCount/$pageCount"
                                searchQuery.isBlank() -> ""
                                matchingPages.isEmpty() -> if (indexingPages) "…" else "0"
                                else -> "${activeMatchIdx + 1}/${matchingPages.size}"
                            }
                            if (statusText.isNotEmpty()) {
                                Text(
                                    statusText,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            IconButton(
                                enabled = matchingPages.isNotEmpty(),
                                onClick = {
                                    val next = (activeMatchIdx - 1 + matchingPages.size) % matchingPages.size
                                    activeMatchIdx = next
                                    val slotIdx = slots.indexOfFirst { it.pageIndex == matchingPages[next] }
                                    if (slotIdx >= 0) scope.launch { listState.scrollToItem(slotIdx) }
                                },
                            ) {
                                Icon(Icons.Default.KeyboardArrowUp, contentDescription = "Previous match")
                            }
                            IconButton(
                                enabled = matchingPages.isNotEmpty(),
                                onClick = {
                                    val next = (activeMatchIdx + 1) % matchingPages.size
                                    activeMatchIdx = next
                                    val slotIdx = slots.indexOfFirst { it.pageIndex == matchingPages[next] }
                                    if (slotIdx >= 0) scope.launch { listState.scrollToItem(slotIdx) }
                                },
                            ) {
                                Icon(Icons.Default.KeyboardArrowDown, contentDescription = "Next match")
                            }
                        }
                    }
                }
            }
        },
        bottomBar = {
            if (topicsOpen) {
                ModalBottomSheet(onDismissRequest = { topicsOpen = false }) {
                    val loaded = topics
                    when {
                        loaded == null -> Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(24.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            CircularProgressIndicator()
                        }
                        loaded.isEmpty() -> Text(
                            "This PDF has no topic outline.",
                            modifier = Modifier.padding(24.dp),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        else -> LazyColumn(
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 520.dp),
                            contentPadding = PaddingValues(bottom = 24.dp),
                        ) {
                            items(loaded.size) { i ->
                                val topic = loaded[i]
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            topicsOpen = false
                                            val slotIdx = slots.indexOfFirst { it.pageIndex == topic.pageIndex }
                                            if (slotIdx >= 0) scope.launch { listState.scrollToItem(slotIdx) }
                                        }
                                        .padding(
                                            start = 16.dp + (topic.depth * 16).dp,
                                            end = 16.dp,
                                            top = 12.dp,
                                            bottom = 12.dp,
                                        ),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        topic.title.ifBlank { "Untitled" },
                                        modifier = Modifier.weight(1f),
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                        style = MaterialTheme.typography.bodyMedium,
                                    )
                                    Text(
                                        "p. ${topic.pageIndex + 1}",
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
            if (slots.size > 1) {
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
                                val idx = (target.toInt() - 1).coerceIn(0, slots.size - 1)
                                scope.launch { listState.scrollToItem(idx) }
                            },
                            valueRange = 1f..slots.size.toFloat(),
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            "${slots.size}",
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
                renderer != null && pageCount > 0 && slots.isNotEmpty() -> {
                    val activeRenderer = renderer!!
                    // Pinch changes zoom. Zoom changes the real layout width of the page list,
                    // so pages get bigger and re-render sharply instead of overlapping.
                    BoxWithConstraints(
                        modifier = Modifier
                            .fillMaxSize()
                            .pointerInput(Unit) {
                                detectTransformGestures(panZoomLock = true) { _, _, gestureZoom, _ ->
                                    if (gestureZoom != 1f) {
                                        zoom = (zoom * gestureZoom).coerceIn(PDF_MIN_ZOOM, PDF_MAX_ZOOM)
                                    }
                                }
                            },
                    ) {
                        val viewportWidth = maxWidth
                        val renderWidthPx = renderBucketWidth(with(density) { (viewportWidth * zoom).roundToPx() })
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .horizontalScroll(horizontalScrollState),
                        ) {
                            LazyColumn(
                                state = listState,
                                contentPadding = PaddingValues(10.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier
                                    .width(viewportWidth * zoom)
                                    .fillMaxHeight(),
                            ) {
                                items(
                                    count = slots.size,
                                    key = { index -> "${slots[index].pageIndex}-${slots[index].half}" },
                                ) { index ->
                                    val slot = slots[index]
                                    val activeMatchPage = matchingPages.getOrNull(activeMatchIdx)
                                    PdfPageCard(
                                        renderer = activeRenderer,
                                        mutex = rendererMutex,
                                        slot = slot,
                                        pageSize = pageSizes[slot.pageIndex],
                                        renderWidthPx = renderWidthPx,
                                        isActiveSearchMatch = searchOpen && activeMatchPage == slot.pageIndex,
                                    )
                                }
                            }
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
    slot: PdfSlot,
    pageSize: PdfPageSize,
    renderWidthPx: Int,
    isActiveSearchMatch: Boolean,
) {
    var bitmap by remember(slot.pageIndex, slot.half) { mutableStateOf<Bitmap?>(null) }

    // Re-render when the zoom level changes. The previous bitmap stays visible until the new one is ready.
    LaunchedEffect(slot, renderWidthPx) {
        val rendered = withContext(Dispatchers.IO) {
            mutex.withLock {
                runCatching { renderPdfSlice(renderer, slot, renderWidthPx) }.getOrNull()
            }
        }
        if (rendered != null) bitmap = rendered
    }

    val sliceWidth = if (slot.half < 0) pageSize.width else pageSize.width / 2f
    val aspect = (sliceWidth / pageSize.height.coerceAtLeast(1f)).coerceIn(0.2f, 5f)
    val description = when (slot.half) {
        0 -> "Page ${slot.pageIndex + 1}, left half"
        1 -> "Page ${slot.pageIndex + 1}, right half"
        else -> "Page ${slot.pageIndex + 1}"
    }

    Surface(
        shape = RoundedCornerShape(6.dp),
        color = Color.White,
        border = if (isActiveSearchMatch) BorderStroke(2.dp, MaterialTheme.colorScheme.primary) else null,
        modifier = Modifier.fillMaxWidth(),
    ) {
        val bmp = bitmap
        if (bmp != null) {
            Image(
                bitmap = bmp.asImageBitmap(),
                contentDescription = description,
                contentScale = ContentScale.FillWidth,
                modifier = Modifier.fillMaxWidth(),
            )
        } else {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(aspect),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(28.dp))
            }
        }
    }
}

private fun buildPdfSlots(sizes: List<PdfPageSize>, splitWide: Boolean): List<PdfSlot> =
    buildList {
        sizes.forEachIndexed { index, size ->
            if (splitWide && size.width > size.height * PDF_WIDE_PAGE_RATIO) {
                add(PdfSlot(index, 0))
                add(PdfSlot(index, 1))
            } else {
                add(PdfSlot(index, -1))
            }
        }
    }

// Round up to a bucket so pinch gestures do not trigger a re-render on every frame.
private fun renderBucketWidth(requestedPx: Int): Int =
    ((requestedPx + PDF_RENDER_BUCKET_PX - 1) / PDF_RENDER_BUCKET_PX * PDF_RENDER_BUCKET_PX)
        .coerceIn(PDF_RENDER_BUCKET_PX, PDF_MAX_RENDER_WIDTH_PX)

// Walks the PDF outline (bookmarks) depth-first and returns every entry that points to a page.
private fun readPdfTopics(file: File): List<PdfTopic> =
    PDDocument.load(file).use { doc ->
        val result = mutableListOf<PdfTopic>()
        fun walk(start: PDOutlineItem?, depth: Int) {
            var current = start
            while (current != null) {
                val item: PDOutlineItem = current
                val page = runCatching { item.findDestinationPage(doc) }.getOrNull()
                val pageIndex = page?.let { doc.pages.indexOf(it) } ?: -1
                if (pageIndex >= 0) {
                    result += PdfTopic(item.title.orEmpty(), pageIndex, depth)
                }
                walk(item.firstChild, depth + 1)
                current = item.nextSibling
            }
        }
        walk(doc.documentCatalog.documentOutline?.firstChild, 0)
        result
    }

// Renders the full page or one half of it so that the slice fills targetWidthPx exactly.
private fun renderPdfSlice(renderer: PdfRenderer, slot: PdfSlot, targetWidthPx: Int): Bitmap =
    renderer.openPage(slot.pageIndex).use { page ->
        val sliceWidthPts = if (slot.half < 0) page.width.toFloat() else page.width / 2f
        val offsetPts = if (slot.half == 1) page.width / 2f else 0f
        val scale = targetWidthPx / sliceWidthPts
        val heightPx = (page.height * scale).roundToInt().coerceAtLeast(1)
        val matrix = Matrix().apply {
            setScale(scale, scale)
            postTranslate(-offsetPts * scale, 0f)
        }
        val bmp = Bitmap.createBitmap(targetWidthPx, heightPx, Bitmap.Config.ARGB_8888)
        bmp.eraseColor(AndroidColor.WHITE)
        page.render(bmp, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        bmp
    }

private suspend fun recognizeTextMlKit(
    recognizer: com.google.mlkit.vision.text.TextRecognizer,
    bitmap: Bitmap,
): String = suspendCancellableCoroutine { cont ->
    val image = InputImage.fromBitmap(bitmap, 0)
    recognizer.process(image)
        .addOnSuccessListener { result ->
            if (cont.isActive) cont.resume(result.text.orEmpty())
        }
        .addOnFailureListener {
            if (cont.isActive) cont.resume("")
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
