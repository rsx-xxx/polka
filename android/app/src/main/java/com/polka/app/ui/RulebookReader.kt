package com.polka.app.ui

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.ViewColumn
import androidx.compose.material.icons.filled.ViewDay
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.polka.app.BuildConfig
import com.polka.app.data.PolkaServer
import com.polka.app.data.PolkaApi
import com.polka.app.data.RulebookItem
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.interactive.documentnavigation.outline.PDOutlineItem
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.security.MessageDigest
import kotlin.coroutines.resume
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private const val PDF_MIN_ZOOM = 1f
private const val PDF_MAX_ZOOM = 4f
private const val PDF_DOUBLE_TAP_ZOOM = 2.25f
private const val PDF_RENDER_BUCKET_PX = 256
private const val PDF_MAX_RENDER_WIDTH_PX = 2880

// A page is treated as a two-page album spread when it is at least this much wider than it is tall.
private const val PDF_WIDE_PAGE_RATIO = 1.18f

private val ReaderCanvasBg = Color(0xFF0E0E11)
private val ReaderChromeBg = Color(0xEB18181D)
private val ReaderChromeBorder = Color(0x26FFFFFF)
private val ReaderChipBg = Color(0xFF26262E)
private val ReaderMutedText = Color(0xFFA1A1AA)
private val HighlightFill = Color(0x66FFEB3B)
private val ActiveHighlightFill = Color(0x99FF9800)
private val ActiveHighlightStroke = Color(0xFFFF6D00)

private data class PdfPageSize(val width: Float, val height: Float)

// One logical page in the viewer. half: -1 = full page, 0 = left half, 1 = right half.
private data class PdfSlot(val pageIndex: Int, val half: Int)

// Normalized [0f..1f] rectangle on a full PDF page (origin top-left).
private data class PdfNormRect(val left: Float, val top: Float, val right: Float, val bottom: Float) {
    val centerX: Float get() = (left + right) / 2f
}

private data class PdfPageTextIndex(
    val text: String,
    val charBoxes: List<PdfNormRect?>,
)

private data class PdfSearchMatch(
    val pageIndex: Int,
    val rects: List<PdfNormRect>,
) {
    val preferredHalf: Int
        get() {
            val first = rects.firstOrNull() ?: return -1
            return if (first.centerX < 0.5f) 0 else 1
        }
}

private enum class TopicSource(val badge: String) {
    OUTLINE("PDF Outline"),
    AUTO_DETECTED("Auto-detected"),
    OCR_DETECTED("OCR Headings"),
}

private data class PdfTopic(val title: String, val pageIndex: Int, val depth: Int)
private data class PdfTopicsResult(val topics: List<PdfTopic>, val source: TopicSource)

private fun resolveRulebookFullUrl(url: String): String =
    if (url.startsWith("http://") || url.startsWith("https://")) url
    else "${PolkaServer.baseUrl}/${url.trimStart('/')}"

private fun sharePdfRulebook(context: Context, title: String, pdfFile: File?, url: String) {
    val fullUrl = resolveRulebookFullUrl(url)
    if (pdfFile != null && pdfFile.exists()) {
        val shared = runCatching {
            val uri = FileProvider.getUriForFile(
                context,
                "${BuildConfig.APPLICATION_ID}.fileprovider",
                pdfFile,
            )
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "application/pdf"
                putExtra(Intent.EXTRA_SUBJECT, title)
                putExtra(Intent.EXTRA_TEXT, "$title — $fullUrl")
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(Intent.createChooser(intent, "Share rules"))
        }.isSuccess
        if (shared) return
    }
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_SUBJECT, title)
        putExtra(Intent.EXTRA_TEXT, "$title — $fullUrl")
    }
    context.startActivity(Intent.createChooser(intent, "Share rules"))
}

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
    val density = LocalDensity.current

    var loading by remember(url) { mutableStateOf(true) }
    var errorMsg by remember(url) { mutableStateOf<String?>(null) }
    var fallbackToWebViewer by remember(url) { mutableStateOf(false) }
    var pdfFile by remember(url) { mutableStateOf<File?>(null) }
    var pageCount by remember(url) { mutableIntStateOf(0) }
    var pageSizes by remember(url) { mutableStateOf<List<PdfPageSize>>(emptyList()) }

    var splitWidePages by remember(url) { mutableStateOf(false) }
    var bookMode by remember(url) { mutableStateOf(true) }
    var chromeVisible by remember(url) { mutableStateOf(true) }

    var scrollZoom by remember(url) { mutableFloatStateOf(PDF_MIN_ZOOM) }
    var bookPageZoom by remember(url) { mutableFloatStateOf(PDF_MIN_ZOOM) }
    var resetZoomNonce by remember(url) { mutableIntStateOf(0) }

    // Coordinate-aware search state
    var searchOpen by remember(url) { mutableStateOf(false) }
    var searchQuery by remember(url) { mutableStateOf("") }
    var pageIndexes by remember(url) { mutableStateOf<Map<Int, PdfPageTextIndex>>(emptyMap()) }
    var indexingPages by remember(url) { mutableStateOf(false) }
    var indexedCount by remember(url) { mutableIntStateOf(0) }
    var ocrFallbackUsed by remember(url) { mutableStateOf(false) }
    var activeMatchIdx by remember(url) { mutableIntStateOf(0) }

    // Topics state
    var topicsOpen by remember(url) { mutableStateOf(false) }
    var topicsResult by remember(url) { mutableStateOf<PdfTopicsResult?>(null) }
    var loadingTopics by remember(url) { mutableStateOf(false) }

    val rendererMutex = remember(url) { Mutex() }
    var pfd by remember(url) { mutableStateOf<ParcelFileDescriptor?>(null) }
    var renderer by remember(url) { mutableStateOf<PdfRenderer?>(null) }

    val slots = remember(pageSizes, splitWidePages) { buildPdfSlots(pageSizes, splitWidePages) }
    val hasWidePages = remember(pageSizes) {
        pageSizes.any { it.width > it.height * PDF_WIDE_PAGE_RATIO }
    }

    val listState = rememberLazyListState()
    val horizontalScrollState = rememberScrollState()
    val pagerState = rememberPagerState(initialPage = 0, pageCount = { slots.size.coerceAtLeast(1) })

    LaunchedEffect(pagerState.currentPage) {
        bookPageZoom = PDF_MIN_ZOOM
    }

    val currentSlotIndex by remember(bookMode, slots.size) {
        derivedStateOf {
            val raw = if (bookMode) pagerState.currentPage else listState.firstVisibleItemIndex
            raw.coerceIn(0, (slots.size - 1).coerceAtLeast(0))
        }
    }
    val currentSlot = slots.getOrNull(currentSlotIndex)
    val currentPageNumber = currentSlotIndex + 1
    val displayedZoom = if (bookMode) bookPageZoom else scrollZoom

    fun jumpToSlot(slotIdx: Int) {
        if (slots.isEmpty()) return
        val clamped = slotIdx.coerceIn(0, slots.lastIndex)
        scope.launch {
            if (bookMode) {
                pagerState.scrollToPage(clamped)
            } else {
                listState.scrollToItem(clamped)
            }
        }
    }

    fun jumpToPdfPage(pageIndex: Int, preferredHalf: Int = -1) {
        val exact = if (preferredHalf >= 0) {
            slots.indexOfFirst { it.pageIndex == pageIndex && it.half == preferredHalf }
        } else {
            -1
        }
        val slotIdx = if (exact >= 0) exact else slots.indexOfFirst { it.pageIndex == pageIndex }
        if (slotIdx >= 0) jumpToSlot(slotIdx)
    }

    val searchMatches = remember(pageIndexes, searchQuery, pageCount) {
        findPdfSearchMatches(pageIndexes, searchQuery, pageCount)
    }

    val matchesByPage = remember(searchMatches) {
        searchMatches.withIndex().groupBy({ it.value.pageIndex }, { it })
    }

    LaunchedEffect(searchMatches) {
        if (searchMatches.isEmpty()) {
            activeMatchIdx = 0
        } else {
            activeMatchIdx = activeMatchIdx.coerceIn(0, searchMatches.lastIndex)
            val hit = searchMatches[activeMatchIdx]
            jumpToPdfPage(hit.pageIndex, hit.preferredHalf)
        }
    }

    // Load PDF file & page geometry
    LaunchedEffect(url) {
        loading = true
        errorMsg = null
        fallbackToWebViewer = false
        val hash = MessageDigest.getInstance("SHA-256")
            .digest(url.toByteArray())
            .joinToString("") { "%02x".format(it) }
            .take(24)
        val cacheFile = File(File(context.cacheDir, "rulebooks"), "$hash.pdf")

        val validCache = cacheFile.exists() && cacheFile.length() > 100 && runCatching {
            val h = ByteArray(1024)
            val n = cacheFile.inputStream().use { it.read(h) }
            n >= 4 && String(h, 0, n, Charsets.ISO_8859_1).contains("%PDF-")
        }.getOrDefault(false)

        if (!validCache && cacheFile.exists()) cacheFile.delete()

        val fileResult = if (validCache) {
            Result.success(cacheFile)
        } else {
            val first = api.downloadToFile(url, cacheFile)
            if (first.isSuccess) first else api.downloadToFile(url, cacheFile)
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
                        val detectedWide = sizes.any { it.width > it.height * PDF_WIDE_PAGE_RATIO }
                        splitWidePages = detectedWide
                        bookMode = true
                    }
                    .onFailure {
                        file.delete()
                        fallbackToWebViewer = true
                    }
            }
            .onFailure {
                fallbackToWebViewer = true
            }
        loading = false
    }

    // Load topics: PDF outline first, then high-accuracy visual-line heading detection, then OCR headings.
    LaunchedEffect(topicsOpen, pdfFile, renderer, pageCount) {
        val file = pdfFile
        val activeRenderer = renderer
        if (!topicsOpen || file == null || activeRenderer == null || pageCount == 0) return@LaunchedEffect
        if (topicsResult != null || loadingTopics) return@LaunchedEffect

        loadingTopics = true
        topicsResult = withContext(Dispatchers.IO) {
            runCatching { PDFBoxResourceLoader.init(context.applicationContext) }
            val outline = runCatching { readPdfOutlineTopics(file) }.getOrDefault(emptyList())
            if (outline.isNotEmpty()) {
                PdfTopicsResult(outline, TopicSource.OUTLINE)
            } else {
                val detected = runCatching { detectPdfHeadingTopics(file) }.getOrDefault(emptyList())
                if (detected.isNotEmpty()) {
                    PdfTopicsResult(detected, TopicSource.AUTO_DETECTED)
                } else {
                    val ocrTopics = runCatching {
                        detectOcrHeadingTopics(activeRenderer, rendererMutex, pageCount)
                    }.getOrDefault(emptyList())
                    PdfTopicsResult(ocrTopics, TopicSource.OCR_DETECTED)
                }
            }
        }
        loadingTopics = false
    }

    // Coordinate-aware text indexing (PDFBox TextPosition boxes + ML Kit OCR bounding boxes fallback)
    LaunchedEffect(searchOpen, pdfFile, renderer, pageCount) {
        val file = pdfFile
        val activeRenderer = renderer
        if (!searchOpen || file == null || activeRenderer == null || pageCount == 0) return@LaunchedEffect
        if (indexedCount >= pageCount) return@LaunchedEffect

        indexingPages = true
        val extracted = HashMap<Int, PdfPageTextIndex>(pageIndexes)
        withContext(Dispatchers.IO) {
            runCatching { PDFBoxResourceLoader.init(context.applicationContext) }
            val pdfBoxIndexes = runCatching { extractPdfTextWithBoxes(file) }.getOrDefault(emptyMap())

            var recognizer: TextRecognizer? = null
            try {
                for (i in 0 until pageCount) {
                    val embedded = pdfBoxIndexes[i]
                    val pageIdx = if (embedded != null && embedded.text.isNotBlank()) {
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
                                recognizeTextWithBoxesMlKit(rec, bmp)
                            } finally {
                                bmp.recycle()
                            }
                        } else {
                            PdfPageTextIndex("", emptyList())
                        }
                    }
                    extracted[i] = pageIdx
                    val snapshot = extracted.toMap()
                    withContext(Dispatchers.Main) {
                        pageIndexes = snapshot
                        indexedCount = i + 1
                    }
                }
            } finally {
                runCatching { recognizer?.close() }
            }
        }
        indexingPages = false
    }

    if (fallbackToWebViewer) {
        val directUrl = remember(url) { resolveRulebookFullUrl(url) }
        WebRulesReader(
            rulebook = rulebook,
            url = directUrl,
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

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(ReaderCanvasBg),
    ) {
        when {
            loading -> {
                Column(
                    modifier = Modifier.align(Alignment.Center),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    CircularProgressIndicator(strokeWidth = 2.5.dp)
                    Text(
                        "Opening rulebook…",
                        style = MaterialTheme.typography.bodyMedium,
                        color = ReaderMutedText,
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

                if (bookMode) {
                    HorizontalPager(
                        state = pagerState,
                        userScrollEnabled = bookPageZoom <= 1.02f,
                        key = { idx ->
                            val s = slots.getOrNull(idx)
                            if (s != null) "${s.pageIndex}-${s.half}" else "slot-$idx"
                        },
                        modifier = Modifier.fillMaxSize(),
                    ) { pageIdx ->
                        val slot = slots[pageIdx]
                        val isCurrent = pagerState.currentPage == pageIdx
                        val pageHits = if (searchOpen) matchesByPage[slot.pageIndex].orEmpty() else emptyList()
                        ZoomablePdfPage(
                            renderer = activeRenderer,
                            mutex = rendererMutex,
                            slot = slot,
                            pageSize = pageSizes[slot.pageIndex],
                            pageMatches = pageHits,
                            activeMatchGlobalIdx = activeMatchIdx,
                            resetNonce = if (isCurrent) resetZoomNonce else 0,
                            onZoomChanged = { z ->
                                if (isCurrent) bookPageZoom = z
                            },
                            onSingleTap = { chromeVisible = !chromeVisible },
                        )
                    }
                } else {
                    BoxWithConstraints(
                        modifier = Modifier
                            .fillMaxSize()
                            .pointerInput(Unit) {
                                detectTapGestures(
                                    onTap = { chromeVisible = !chromeVisible },
                                    onDoubleTap = {
                                        scrollZoom = if (scrollZoom > 1.2f) PDF_MIN_ZOOM else 2f
                                    },
                                )
                            }
                            .pointerInput(Unit) {
                                awaitEachGesture {
                                    awaitFirstDown(requireUnconsumed = false)
                                    do {
                                        val event = awaitPointerEvent()
                                        val pressedCount = event.changes.count { it.pressed }
                                        if (pressedCount >= 2) {
                                            val zoomChange = event.calculateZoom()
                                            if (zoomChange != 1f) {
                                                scrollZoom = (scrollZoom * zoomChange)
                                                    .coerceIn(PDF_MIN_ZOOM, PDF_MAX_ZOOM)
                                                event.changes.forEach { it.consume() }
                                            }
                                        }
                                    } while (event.changes.any { it.pressed })
                                }
                            },
                    ) {
                        val viewportWidth = maxWidth
                        var settledZoom by remember { mutableFloatStateOf(scrollZoom) }
                        LaunchedEffect(scrollZoom) {
                            delay(120)
                            settledZoom = scrollZoom
                        }
                        val renderWidthPx = renderBucketWidth(
                            with(density) { (viewportWidth * settledZoom).roundToPx() },
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .horizontalScroll(horizontalScrollState, enabled = scrollZoom > 1.02f),
                        ) {
                            LazyColumn(
                                state = listState,
                                contentPadding = PaddingValues(
                                    top = 92.dp,
                                    bottom = 136.dp,
                                    start = 12.dp,
                                    end = 12.dp,
                                ),
                                verticalArrangement = Arrangement.spacedBy(12.dp),
                                modifier = Modifier
                                    .width(viewportWidth * scrollZoom)
                                    .fillMaxHeight(),
                            ) {
                                items(
                                    count = slots.size,
                                    key = { index -> "${slots[index].pageIndex}-${slots[index].half}" },
                                ) { index ->
                                    val slot = slots[index]
                                    val pageHits = if (searchOpen) matchesByPage[slot.pageIndex].orEmpty() else emptyList()
                                    PdfScrollPageCard(
                                        renderer = activeRenderer,
                                        mutex = rendererMutex,
                                        slot = slot,
                                        pageSize = pageSizes[slot.pageIndex],
                                        renderWidthPx = renderWidthPx,
                                        pageMatches = pageHits,
                                        activeMatchGlobalIdx = activeMatchIdx,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Floating top chrome (bar + optional search pill)
        AnimatedVisibility(
            visible = chromeVisible || searchOpen || loading,
            enter = fadeIn() + slideInVertically { -it },
            exit = fadeOut() + slideOutVertically { -it },
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = ReaderChromeBg,
                    border = BorderStroke(1.dp, ReaderChromeBorder),
                    shadowElevation = 8.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 4.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        IconButton(onClick = onDismiss) {
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = "Close",
                                tint = Color.White,
                            )
                        }
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .padding(horizontal = 4.dp),
                        ) {
                            Text(
                                rulebook.title,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = Color.White,
                            )
                            if (slots.isNotEmpty()) {
                                val halfBadge = when (currentSlot?.half) {
                                    0 -> " · Left"
                                    1 -> " · Right"
                                    else -> ""
                                }
                                Text(
                                    "Page $currentPageNumber / ${slots.size}$halfBadge",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = ReaderMutedText,
                                )
                            }
                        }
                        if (pageCount > 0) {
                            IconButton(onClick = { topicsOpen = true }) {
                                Icon(
                                    Icons.AutoMirrored.Filled.List,
                                    contentDescription = "Topics",
                                    tint = Color.White,
                                )
                            }
                            IconButton(onClick = { searchOpen = !searchOpen }) {
                                Icon(
                                    Icons.Default.Search,
                                    contentDescription = if (searchOpen) "Close search" else "Search text",
                                    tint = if (searchOpen) MaterialTheme.colorScheme.primary else Color.White,
                                )
                            }
                        }
                        IconButton(onClick = { sharePdfRulebook(context, rulebook.title, pdfFile, url) }) {
                            Icon(
                                Icons.Default.Share,
                                contentDescription = "Share rules",
                                tint = Color.White,
                            )
                        }
                        IconButton(onClick = { onOpenExternal(url) }) {
                            Icon(
                                Icons.Default.OpenInNew,
                                contentDescription = "Open externally",
                                tint = ReaderMutedText,
                            )
                        }
                    }
                }

                // Floating Search Bar
                AnimatedVisibility(visible = searchOpen && pageCount > 0) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = ReaderChromeBg,
                        border = BorderStroke(1.dp, ReaderChromeBorder),
                        shadowElevation = 6.dp,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Icon(
                                    Icons.Default.Search,
                                    contentDescription = null,
                                    tint = ReaderMutedText,
                                    modifier = Modifier.size(18.dp),
                                )
                                Box(modifier = Modifier.weight(1f)) {
                                    if (searchQuery.isEmpty()) {
                                        Text(
                                            if (indexingPages) {
                                                if (ocrFallbackUsed) "OCR scanning $indexedCount/$pageCount…"
                                                else "Indexing text $indexedCount/$pageCount…"
                                            } else {
                                                "Search rulebook text…"
                                            },
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = ReaderMutedText,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                    BasicTextField(
                                        value = searchQuery,
                                        onValueChange = {
                                            searchQuery = it
                                            activeMatchIdx = 0
                                        },
                                        singleLine = true,
                                        textStyle = TextStyle(
                                            color = Color.White,
                                            fontSize = 15.sp,
                                        ),
                                        cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                                val statusText = when {
                                    indexingPages && searchQuery.isBlank() -> "$indexedCount/$pageCount"
                                    searchQuery.isBlank() -> ""
                                    searchMatches.isEmpty() -> if (indexingPages) "…" else "0"
                                    else -> "${activeMatchIdx + 1}/${searchMatches.size}"
                                }
                                if (statusText.isNotEmpty()) {
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = ReaderChipBg,
                                    ) {
                                        Text(
                                            statusText,
                                            style = MaterialTheme.typography.labelSmall,
                                            fontFamily = FontFamily.Monospace,
                                            color = Color.White,
                                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
                                        )
                                    }
                                }
                                IconButton(
                                    enabled = searchMatches.isNotEmpty(),
                                    onClick = {
                                        val next = (activeMatchIdx - 1 + searchMatches.size) % searchMatches.size
                                        activeMatchIdx = next
                                        val hit = searchMatches[next]
                                        jumpToPdfPage(hit.pageIndex, hit.preferredHalf)
                                    },
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    Icon(
                                        Icons.Default.KeyboardArrowUp,
                                        contentDescription = "Previous match",
                                        tint = if (searchMatches.isNotEmpty()) Color.White else ReaderMutedText.copy(alpha = 0.4f),
                                    )
                                }
                                IconButton(
                                    enabled = searchMatches.isNotEmpty(),
                                    onClick = {
                                        val next = (activeMatchIdx + 1) % searchMatches.size
                                        activeMatchIdx = next
                                        val hit = searchMatches[next]
                                        jumpToPdfPage(hit.pageIndex, hit.preferredHalf)
                                    },
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    Icon(
                                        Icons.Default.KeyboardArrowDown,
                                        contentDescription = "Next match",
                                        tint = if (searchMatches.isNotEmpty()) Color.White else ReaderMutedText.copy(alpha = 0.4f),
                                    )
                                }
                                IconButton(
                                    onClick = {
                                        if (searchQuery.isNotEmpty()) searchQuery = ""
                                        else searchOpen = false
                                    },
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    Icon(
                                        Icons.Default.Close,
                                        contentDescription = "Clear or close search",
                                        tint = ReaderMutedText,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                            if (indexingPages && pageCount > 0) {
                                LinearProgressIndicator(
                                    progress = { (indexedCount.toFloat() / pageCount.toFloat()).coerceIn(0f, 1f) },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(2.dp),
                                    trackColor = Color.Transparent,
                                )
                            }
                        }
                    }
                }
            }
        }

        // Floating Bottom HUD Dock
        AnimatedVisibility(
            visible = chromeVisible && !loading && slots.isNotEmpty(),
            enter = fadeIn() + slideInVertically { it },
            exit = fadeOut() + slideOutVertically { it },
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth(),
        ) {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = ReaderChromeBg,
                border = BorderStroke(1.dp, ReaderChromeBorder),
                shadowElevation = 10.dp,
                modifier = Modifier
                    .navigationBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 10.dp)
                    .fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    if (slots.size > 1) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text(
                                "$currentPageNumber",
                                style = MaterialTheme.typography.labelSmall,
                                fontFamily = FontFamily.Monospace,
                                color = Color.White,
                            )
                            Slider(
                                value = currentPageNumber.toFloat(),
                                onValueChange = { target ->
                                    jumpToSlot(target.roundToInt() - 1)
                                },
                                valueRange = 1f..slots.size.toFloat(),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(28.dp),
                            )
                            Text(
                                "${slots.size}",
                                style = MaterialTheme.typography.labelSmall,
                                fontFamily = FontFamily.Monospace,
                                color = ReaderMutedText,
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ReaderPillToggle(
                                active = bookMode,
                                icon = if (bookMode) Icons.AutoMirrored.Filled.MenuBook else Icons.Default.ViewDay,
                                label = if (bookMode) "Book" else "Scroll",
                                onClick = {
                                    val anchorPage = currentSlot?.pageIndex ?: 0
                                    bookMode = !bookMode
                                    bookPageZoom = PDF_MIN_ZOOM
                                    scrollZoom = PDF_MIN_ZOOM
                                    scope.launch {
                                        val target = slots.indexOfFirst { it.pageIndex == anchorPage }.coerceAtLeast(0)
                                        if (bookMode) pagerState.scrollToPage(target)
                                        else listState.scrollToItem(target)
                                    }
                                },
                            )
                            if (hasWidePages || splitWidePages) {
                                ReaderPillToggle(
                                    active = splitWidePages,
                                    icon = Icons.Default.ViewColumn,
                                    label = "Split 2-in-1",
                                    onClick = {
                                        val anchorPage = currentSlot?.pageIndex ?: 0
                                        val nextSplit = !splitWidePages
                                        val nextSlots = buildPdfSlots(pageSizes, nextSplit)
                                        splitWidePages = nextSplit
                                        val target = nextSlots.indexOfFirst { it.pageIndex == anchorPage }.coerceAtLeast(0)
                                        scope.launch {
                                            if (bookMode) pagerState.scrollToPage(target)
                                            else listState.scrollToItem(target)
                                        }
                                    },
                                )
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            if (!bookMode) {
                                IconButton(
                                    onClick = { scrollZoom = (scrollZoom - 0.35f).coerceAtLeast(PDF_MIN_ZOOM) },
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    Icon(Icons.Default.ZoomOut, contentDescription = "Zoom out", tint = Color.White, modifier = Modifier.size(18.dp))
                                }
                            }
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = if (displayedZoom > 1.05f) MaterialTheme.colorScheme.primary.copy(alpha = 0.22f) else ReaderChipBg,
                                border = if (displayedZoom > 1.05f) BorderStroke(1.dp, MaterialTheme.colorScheme.primary) else null,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(12.dp))
                                    .clickable {
                                        if (bookMode) {
                                            resetZoomNonce++
                                            bookPageZoom = PDF_MIN_ZOOM
                                        } else {
                                            scrollZoom = if (scrollZoom > 1.05f) PDF_MIN_ZOOM else 2f
                                        }
                                    },
                            ) {
                                Text(
                                    "${(displayedZoom * 100).roundToInt()}%",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = Color.White,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                )
                            }
                            if (!bookMode) {
                                IconButton(
                                    onClick = { scrollZoom = (scrollZoom + 0.35f).coerceAtMost(PDF_MAX_ZOOM) },
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    Icon(Icons.Default.ZoomIn, contentDescription = "Zoom in", tint = Color.White, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }
                }
            }
        }

        // Topics Bottom Sheet
        if (topicsOpen) {
            ModalBottomSheet(
                onDismissRequest = { topicsOpen = false },
                containerColor = Color(0xFF1A1A20),
                contentColor = Color.White,
            ) {
                val res = topicsResult
                val activePageIdx = currentSlot?.pageIndex ?: 0
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            "Topics",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = Color.White,
                        )
                        if (res != null && res.topics.isNotEmpty()) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = ReaderChipBg,
                            ) {
                                Text(
                                    res.source.badge,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = ReaderMutedText,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    HorizontalDivider(color = ReaderChromeBorder)

                    when {
                        loadingTopics || res == null -> {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(32.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                CircularProgressIndicator(strokeWidth = 2.5.dp)
                                Text(
                                    "Analyzing rulebook sections…",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = ReaderMutedText,
                                )
                            }
                        }
                        res.topics.isEmpty() -> {
                            Text(
                                "No headings or table of contents found in this PDF.",
                                modifier = Modifier.padding(24.dp),
                                style = MaterialTheme.typography.bodyMedium,
                                color = ReaderMutedText,
                            )
                        }
                        else -> {
                            val activeTopicIdx = res.topics.indexOfLast { it.pageIndex <= activePageIdx }
                            LazyColumn(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 480.dp),
                                contentPadding = PaddingValues(vertical = 8.dp),
                            ) {
                                items(res.topics.size) { i ->
                                    val topic = res.topics[i]
                                    val isCurrentTopic = i == activeTopicIdx
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .background(
                                                if (isCurrentTopic) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                                                else Color.Transparent,
                                            )
                                            .clickable {
                                                topicsOpen = false
                                                jumpToPdfPage(topic.pageIndex)
                                            }
                                            .padding(
                                                start = 20.dp + (topic.depth.coerceAtMost(3) * 16).dp,
                                                end = 20.dp,
                                                top = 12.dp,
                                                bottom = 12.dp,
                                            ),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(if (topic.depth == 0) 7.dp else 5.dp)
                                                .clip(CircleShape)
                                                .background(
                                                    if (isCurrentTopic) MaterialTheme.colorScheme.primary
                                                    else ReaderMutedText.copy(alpha = 0.45f),
                                                ),
                                        )
                                        Text(
                                            topic.title.ifBlank { "Untitled" },
                                            modifier = Modifier.weight(1f),
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                            style = if (topic.depth == 0) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.bodySmall,
                                            fontWeight = if (isCurrentTopic || topic.depth == 0) FontWeight.SemiBold else FontWeight.Normal,
                                            color = if (isCurrentTopic) MaterialTheme.colorScheme.primary else Color.White,
                                        )
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = ReaderChipBg,
                                        ) {
                                            Text(
                                                "p. ${topic.pageIndex + 1}",
                                                style = MaterialTheme.typography.labelSmall,
                                                fontFamily = FontFamily.Monospace,
                                                color = ReaderMutedText,
                                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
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
    }
}

@Composable
private fun ReaderPillToggle(
    active: Boolean,
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = if (active) MaterialTheme.colorScheme.primary.copy(alpha = 0.22f) else ReaderChipBg,
        border = if (active) BorderStroke(1.dp, MaterialTheme.colorScheme.primary) else null,
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Icon(
                icon,
                contentDescription = label,
                tint = if (active) MaterialTheme.colorScheme.primary else Color.White,
                modifier = Modifier.size(16.dp),
            )
            Text(
                label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Medium,
                color = if (active) MaterialTheme.colorScheme.primary else Color.White,
            )
        }
    }
}

@Composable
private fun PdfHighlightsOverlay(
    slot: PdfSlot,
    pageMatches: List<IndexedValue<PdfSearchMatch>>,
    activeMatchGlobalIdx: Int,
    modifier: Modifier = Modifier,
) {
    if (pageMatches.isEmpty()) return
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        if (w <= 0f || h <= 0f) return@Canvas
        val pad = 2.dp.toPx()
        val corner = CornerRadius(3.dp.toPx(), 3.dp.toPx())

        for ((globalIdx, match) in pageMatches) {
            val isActive = globalIdx == activeMatchGlobalIdx
            for (r in match.rects) {
                val (normL, normR) = when (slot.half) {
                    0 -> {
                        if (r.left >= 0.5f) continue
                        (r.left * 2f).coerceIn(0f, 1f) to (r.right * 2f).coerceIn(0f, 1f)
                    }
                    1 -> {
                        if (r.right <= 0.5f) continue
                        ((r.left - 0.5f) * 2f).coerceIn(0f, 1f) to ((r.right - 0.5f) * 2f).coerceIn(0f, 1f)
                    }
                    else -> r.left to r.right
                }
                if (normR <= normL) continue
                val left = (normL * w - pad).coerceAtLeast(0f)
                val top = (r.top * h - pad).coerceAtLeast(0f)
                val right = (normR * w + pad).coerceAtMost(w)
                val bottom = (r.bottom * h + pad).coerceAtMost(h)
                val rectSize = Size((right - left).coerceAtLeast(2f), (bottom - top).coerceAtLeast(2f))
                drawRoundRect(
                    color = if (isActive) ActiveHighlightFill else HighlightFill,
                    topLeft = Offset(left, top),
                    size = rectSize,
                    cornerRadius = corner,
                )
                if (isActive) {
                    drawRoundRect(
                        color = ActiveHighlightStroke,
                        topLeft = Offset(left, top),
                        size = rectSize,
                        cornerRadius = corner,
                        style = Stroke(width = 1.5.dp.toPx()),
                    )
                }
            }
        }
    }
}

@Composable
private fun ZoomablePdfPage(
    renderer: PdfRenderer,
    mutex: Mutex,
    slot: PdfSlot,
    pageSize: PdfPageSize,
    pageMatches: List<IndexedValue<PdfSearchMatch>>,
    activeMatchGlobalIdx: Int,
    resetNonce: Int,
    onZoomChanged: (Float) -> Unit,
    onSingleTap: () -> Unit,
) {
    var scale by remember(slot.pageIndex, slot.half) { mutableFloatStateOf(PDF_MIN_ZOOM) }
    var offset by remember(slot.pageIndex, slot.half) { mutableStateOf(Offset.Zero) }
    var containerSize by remember { mutableStateOf(IntSize.Zero) }
    var bitmap by remember(slot.pageIndex, slot.half) { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(resetNonce) {
        if (resetNonce > 0) {
            scale = PDF_MIN_ZOOM
            offset = Offset.Zero
            onZoomChanged(PDF_MIN_ZOOM)
        }
    }

    var settledScale by remember(slot.pageIndex, slot.half) { mutableFloatStateOf(PDF_MIN_ZOOM) }
    LaunchedEffect(scale) {
        onZoomChanged(scale)
        delay(140)
        settledScale = scale
    }

    val renderWidthPx = remember(containerSize.width, settledScale) {
        val baseWidth = containerSize.width.coerceAtLeast(1080)
        renderBucketWidth((baseWidth * settledScale).roundToInt())
    }

    LaunchedEffect(slot, renderWidthPx) {
        val rendered = withContext(Dispatchers.IO) {
            mutex.withLock {
                runCatching { renderPdfSlice(renderer, slot, renderWidthPx) }.getOrNull()
            }
        }
        if (rendered != null) bitmap = rendered
    }

    fun clampOffset(candidate: Offset, targetScale: Float): Offset {
        if (targetScale <= 1.01f || containerSize.width == 0 || containerSize.height == 0) {
            return Offset.Zero
        }
        val maxX = (containerSize.width * (targetScale - 1f)) / 2f
        val maxY = (containerSize.height * (targetScale - 1f)) / 2f
        return Offset(
            x = candidate.x.coerceIn(-maxX, maxX),
            y = candidate.y.coerceIn(-maxY, maxY),
        )
    }

    val sliceWidth = if (slot.half < 0) pageSize.width else pageSize.width / 2f
    val aspect = (sliceWidth / pageSize.height.coerceAtLeast(1f)).coerceIn(0.2f, 5f)
    val description = when (slot.half) {
        0 -> "Page ${slot.pageIndex + 1}, left half"
        1 -> "Page ${slot.pageIndex + 1}, right half"
        else -> "Page ${slot.pageIndex + 1}"
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onSizeChanged { containerSize = it }
            .pointerInput(slot.pageIndex, slot.half) {
                detectTapGestures(
                    onTap = { onSingleTap() },
                    onDoubleTap = { tapPos ->
                        if (scale > 1.15f) {
                            scale = PDF_MIN_ZOOM
                            offset = Offset.Zero
                        } else {
                            val newScale = PDF_DOUBLE_TAP_ZOOM
                            val center = Offset(containerSize.width / 2f, containerSize.height / 2f)
                            val focusDelta = (center - tapPos) * (newScale - 1f)
                            scale = newScale
                            offset = clampOffset(focusDelta, newScale)
                        }
                    },
                )
            }
            .pointerInput(slot.pageIndex, slot.half) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    do {
                        val event = awaitPointerEvent()
                        val pressedCount = event.changes.count { it.pressed }
                        if (pressedCount >= 2) {
                            val zoomChange = event.calculateZoom()
                            val panChange = event.calculatePan()
                            val centroid = event.calculateCentroid(useCurrent = true)
                            val oldScale = scale
                            val newScale = (oldScale * zoomChange).coerceIn(PDF_MIN_ZOOM, PDF_MAX_ZOOM)
                            val scaleRatio = newScale / oldScale
                            val center = Offset(containerSize.width / 2f, containerSize.height / 2f)
                            val centroidFromCenter = centroid - center
                            val newOffset = (offset - centroidFromCenter) * scaleRatio + centroidFromCenter + panChange
                            scale = newScale
                            offset = clampOffset(newOffset, newScale)
                            event.changes.forEach { it.consume() }
                        } else if (pressedCount == 1 && scale > 1.02f) {
                            val panChange = event.calculatePan()
                            if (panChange != Offset.Zero) {
                                offset = clampOffset(offset + panChange, scale)
                                event.changes.forEach { it.consume() }
                            }
                        }
                    } while (event.changes.any { it.pressed })
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            shape = RoundedCornerShape(8.dp),
            color = Color.White,
            modifier = Modifier
                .padding(horizontal = 8.dp, vertical = 12.dp)
                .graphicsLayer {
                    scaleX = scale
                    scaleY = scale
                    translationX = offset.x
                    translationY = offset.y
                }
                .shadow(12.dp, RoundedCornerShape(8.dp)),
        ) {
            val bmp = bitmap
            if (bmp != null) {
                Box(modifier = Modifier.aspectRatio(aspect)) {
                    Image(
                        bitmap = bmp.asImageBitmap(),
                        contentDescription = description,
                        contentScale = ContentScale.FillBounds,
                        modifier = Modifier.fillMaxSize(),
                    )
                    PdfHighlightsOverlay(
                        slot = slot,
                        pageMatches = pageMatches,
                        activeMatchGlobalIdx = activeMatchGlobalIdx,
                        modifier = Modifier.matchParentSize(),
                    )
                }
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
}

@Composable
private fun PdfScrollPageCard(
    renderer: PdfRenderer,
    mutex: Mutex,
    slot: PdfSlot,
    pageSize: PdfPageSize,
    renderWidthPx: Int,
    pageMatches: List<IndexedValue<PdfSearchMatch>>,
    activeMatchGlobalIdx: Int,
) {
    var bitmap by remember(slot.pageIndex, slot.half) { mutableStateOf<Bitmap?>(null) }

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
        shape = RoundedCornerShape(8.dp),
        color = Color.White,
        shadowElevation = 6.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        val bmp = bitmap
        if (bmp != null) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(aspect),
            ) {
                Image(
                    bitmap = bmp.asImageBitmap(),
                    contentDescription = description,
                    contentScale = ContentScale.FillBounds,
                    modifier = Modifier.fillMaxSize(),
                )
                PdfHighlightsOverlay(
                    slot = slot,
                    pageMatches = pageMatches,
                    activeMatchGlobalIdx = activeMatchGlobalIdx,
                    modifier = Modifier.matchParentSize(),
                )
            }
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

private fun renderBucketWidth(requestedPx: Int): Int =
    ((requestedPx + PDF_RENDER_BUCKET_PX - 1) / PDF_RENDER_BUCKET_PX * PDF_RENDER_BUCKET_PX)
        .coerceIn(PDF_RENDER_BUCKET_PX, PDF_MAX_RENDER_WIDTH_PX)

// Extract per-character normalized bounding boxes for accurate search highlighting.
private fun extractPdfTextWithBoxes(file: File): Map<Int, PdfPageTextIndex> =
    PDDocument.load(file).use { doc ->
        val result = HashMap<Int, PdfPageTextIndex>(doc.numberOfPages)
        for (i in 0 until doc.numberOfPages) {
            val page = doc.getPage(i)
            val box = page.cropBox ?: page.mediaBox
            val pageW = box.width.coerceAtLeast(1f)
            val pageH = box.height.coerceAtLeast(1f)
            val sb = StringBuilder()
            val boxes = ArrayList<PdfNormRect?>()

            val stripper = object : PDFTextStripper() {
                override fun writeString(text: String?, textPositions: MutableList<TextPosition>?) {
                    if (!textPositions.isNullOrEmpty()) {
                        for (tp in textPositions) {
                            val u = tp.unicode ?: continue
                            val charH = max(tp.heightDir, tp.fontSizeInPt * 0.85f).coerceAtLeast(2f)
                            val l = (tp.xDirAdj / pageW).coerceIn(0f, 1f)
                            val r = ((tp.xDirAdj + tp.widthDirAdj) / pageW).coerceIn(l, 1f)
                            val b = (tp.yDirAdj / pageH).coerceIn(0f, 1f)
                            val t = ((tp.yDirAdj - charH) / pageH).coerceIn(0f, b)
                            val rect = if (r > l && b > t) PdfNormRect(l, t, r, b) else null
                            for (ch in u) {
                                sb.append(if (ch.isWhitespace()) ' ' else ch)
                                boxes.add(if (ch.isWhitespace()) null else rect)
                            }
                        }
                        if (sb.isNotEmpty() && sb.last() != ' ') {
                            sb.append(' ')
                            boxes.add(null)
                        }
                    }
                    super.writeString(text, textPositions)
                }
            }
            stripper.startPage = i + 1
            stripper.endPage = i + 1
            runCatching { stripper.getText(doc) }
            result[i] = PdfPageTextIndex(sb.toString(), boxes)
        }
        result
    }

private fun findPdfSearchMatches(
    pageIndexes: Map<Int, PdfPageTextIndex>,
    rawQuery: String,
    pageCount: Int,
): List<PdfSearchMatch> {
    val q = rawQuery.trim().replace(Regex("\\s+"), " ")
    if (q.isEmpty() || pageCount == 0) return emptyList()
    val matches = mutableListOf<PdfSearchMatch>()

    for (pageIdx in 0 until pageCount) {
        val index = pageIndexes[pageIdx] ?: continue
        val text = index.text
        if (text.isEmpty()) continue
        var start = 0
        while (start < text.length) {
            val found = text.indexOf(q, startIndex = start, ignoreCase = true)
            if (found < 0) break
            val end = (found + q.length).coerceAtMost(index.charBoxes.size)
            val rects = mergeMatchBoxesByLine(index.charBoxes, found, end)
            matches += PdfSearchMatch(pageIdx, rects)
            start = found + max(1, q.length)
            if (matches.size >= 300) return matches
        }
    }
    return matches
}

private fun mergeMatchBoxesByLine(
    charBoxes: List<PdfNormRect?>,
    start: Int,
    end: Int,
): List<PdfNormRect> {
    val raw = mutableListOf<PdfNormRect>()
    for (idx in start until end) {
        charBoxes.getOrNull(idx)?.let { raw += it }
    }
    if (raw.isEmpty()) return emptyList()

    val merged = mutableListOf<PdfNormRect>()
    var cur = raw.first()
    for (i in 1 until raw.size) {
        val next = raw[i]
        val sameLine = abs(next.top - cur.top) < 0.025f && abs(next.bottom - cur.bottom) < 0.025f
        if (sameLine) {
            cur = PdfNormRect(
                left = min(cur.left, next.left),
                top = min(cur.top, next.top),
                right = max(cur.right, next.right),
                bottom = max(cur.bottom, next.bottom),
            )
        } else {
            merged += cur
            cur = next
        }
    }
    merged += cur
    return merged
}

// Tier 1: Embedded PDF outline / bookmarks
private fun readPdfOutlineTopics(file: File): List<PdfTopic> =
    PDDocument.load(file).use { doc ->
        val result = mutableListOf<PdfTopic>()
        fun walk(start: PDOutlineItem?, depth: Int) {
            var current = start
            while (current != null) {
                val item: PDOutlineItem = current
                val page = runCatching { item.findDestinationPage(doc) }.getOrNull()
                val pageIndex = page?.let { doc.pages.indexOf(it) } ?: -1
                if (pageIndex >= 0) {
                    result += PdfTopic(item.title.orEmpty().trim(), pageIndex, depth)
                }
                walk(item.firstChild, depth + 1)
                current = item.nextSibling
            }
        }
        walk(doc.documentCatalog.documentOutline?.firstChild, 0)
        result
    }

private data class VisualPdfLine(
    val pageIndex: Int,
    val text: String,
    val fontSize: Float,
    val yNorm: Float,
)

// Tier 2: High-accuracy heading detector using visual line reconstruction + running-header removal
private fun detectPdfHeadingTopics(file: File): List<PdfTopic> =
    PDDocument.load(file).use { doc ->
        val allLines = mutableListOf<VisualPdfLine>()
        val maxPagesToScan = doc.numberOfPages.coerceAtMost(120)

        for (i in 0 until maxPagesToScan) {
            val page = doc.getPage(i)
            val box = page.cropBox ?: page.mediaBox
            val pageH = box.height.coerceAtLeast(1f)
            val glyphs = mutableListOf<TextPosition>()

            val stripper = object : PDFTextStripper() {
                override fun writeString(text: String?, textPositions: MutableList<TextPosition>?) {
                    if (!textPositions.isNullOrEmpty()) glyphs.addAll(textPositions)
                    super.writeString(text, textPositions)
                }
            }
            stripper.startPage = i + 1
            stripper.endPage = i + 1
            runCatching { stripper.getText(doc) }
            if (glyphs.isEmpty()) continue

            // Cluster glyphs into true visual lines by vertical coordinate (yDirAdj)
            val sortedByY = glyphs.sortedBy { it.yDirAdj }
            val lineClusters = mutableListOf<MutableList<TextPosition>>()
            for (g in sortedByY) {
                val pt = max(g.fontSizeInPt, abs(g.yScale))
                val tolerance = max(3.5f, pt * 0.45f)
                val lastCluster = lineClusters.lastOrNull()
                if (lastCluster != null && abs(g.yDirAdj - lastCluster[0].yDirAdj) <= tolerance) {
                    lastCluster.add(g)
                } else {
                    lineClusters.add(mutableListOf(g))
                }
            }

            for (cluster in lineClusters) {
                cluster.sortBy { it.xDirAdj }
                val sb = StringBuilder()
                var prevRight = Float.NaN
                var weightedSizeSum = 0f
                var letterCount = 0
                for (g in cluster) {
                    val u = g.unicode ?: continue
                    if (!prevRight.isNaN()) {
                        val gap = g.xDirAdj - prevRight
                        val spaceThresh = max(2f, g.widthOfSpace * 0.45f)
                        if (gap > spaceThresh && sb.isNotEmpty() && sb.last() != ' ') {
                            sb.append(' ')
                        }
                    }
                    sb.append(u)
                    prevRight = g.xDirAdj + g.widthDirAdj
                    if (u.any { it.isLetter() }) {
                        weightedSizeSum += max(g.fontSizeInPt, abs(g.yScale))
                        letterCount++
                    }
                }
                val text = sb.toString().replace(Regex("\\s+"), " ").trim()
                if (text.isEmpty() || letterCount == 0) continue
                val avgFontSize = weightedSizeSum / letterCount
                val yNorm = (cluster[0].yDirAdj / pageH).coerceIn(0f, 1f)
                allLines += VisualPdfLine(i, text, avgFontSize, yNorm)
            }
        }
        if (allLines.isEmpty()) return@use emptyList()

        // Remove running headers/footers that repeat on 3+ distinct pages
        val pagesPerLine = HashMap<String, MutableSet<Int>>()
        for (l in allLines) {
            val norm = l.text.lowercase()
            pagesPerLine.getOrPut(norm) { HashSet() }.add(l.pageIndex)
        }
        val repeatedNoise = pagesPerLine.filterValues { it.size >= 3 }.keys

        // Estimate body font size from normal paragraph lines (>= 28 chars)
        val bodyCandidates = allLines
            .filter { it.text.length >= 28 && it.text.lowercase() !in repeatedNoise }
            .map { it.fontSize }
            .sorted()
        val bodySize = if (bodyCandidates.isNotEmpty()) {
            bodyCandidates[bodyCandidates.size / 2]
        } else {
            val allSorted = allLines.map { it.fontSize }.sorted()
            allSorted[allSorted.size / 2]
        }

        val primaryThreshold = bodySize * 1.50f
        val subThreshold = bodySize * 1.30f
        val numberedRegex = Regex("^(\\d{1,2}(\\.\\d{1,2})?|[IVX]{1,4})[.)]\\s+[A-Za-zА-Яа-яЁё].{2,44}$")

        val perPageCandidates = LinkedHashMap<Int, MutableList<VisualPdfLine>>()
        for (line in allLines) {
            val t = line.text
            val norm = t.lowercase()
            if (norm in repeatedNoise) continue
            if (line.yNorm < 0.05f || line.yNorm > 0.94f) continue
            if (t.length !in 3..58) continue
            val words = t.split(' ')
            if (words.size > 7) continue
            if (t.endsWith('.') || t.endsWith(',') || t.endsWith(';')) continue
            if (t.startsWith("http", ignoreCase = true) || t.startsWith("www.", ignoreCase = true)) continue
            val letters = t.count { it.isLetter() }
            if (letters < 3 || letters.toFloat() / t.length < 0.55f) continue

            val isLarge = line.fontSize >= subThreshold
            val isNumbered = line.fontSize >= bodySize * 1.12f && numberedRegex.matches(t)
            if (isLarge || isNumbered) {
                perPageCandidates.getOrPut(line.pageIndex) { mutableListOf() }.add(line)
            }
        }

        val seenGlobal = HashSet<String>()
        val topics = mutableListOf<PdfTopic>()
        for ((pageIdx, pageLines) in perPageCandidates) {
            // Keep at most top 3 largest headings per page, ordered top-to-bottom
            val bestForPage = pageLines
                .sortedByDescending { it.fontSize }
                .take(3)
                .sortedBy { it.yNorm }

            for (line in bestForPage) {
                val key = line.text.lowercase()
                if (seenGlobal.add(key)) {
                    val depth = if (line.fontSize >= primaryThreshold) 0 else 1
                    topics += PdfTopic(line.text, pageIdx, depth)
                }
            }
            if (topics.size >= 60) break
        }
        topics
    }

// Tier 3: OCR heading detection for scanned/image-only PDFs
private suspend fun detectOcrHeadingTopics(
    renderer: PdfRenderer,
    mutex: Mutex,
    pageCount: Int,
): List<PdfTopic> {
    val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    val topics = mutableListOf<PdfTopic>()
    val limit = pageCount.coerceAtMost(24)
    try {
        for (i in 0 until limit) {
            val bmp = mutex.withLock {
                runCatching { renderPdfSlice(renderer, PdfSlot(i, -1), 960) }.getOrNull()
            } ?: continue
            val heading = try {
                recognizeTopHeadingMlKit(recognizer, bmp)
            } finally {
                bmp.recycle()
            }
            if (heading.isNotBlank()) {
                topics += PdfTopic(heading, i, 0)
            }
        }
    } finally {
        runCatching { recognizer.close() }
    }
    return topics
}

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

private suspend fun recognizeTextWithBoxesMlKit(
    recognizer: TextRecognizer,
    bitmap: Bitmap,
): PdfPageTextIndex = suspendCancellableCoroutine { cont ->
    val w = bitmap.width.toFloat().coerceAtLeast(1f)
    val h = bitmap.height.toFloat().coerceAtLeast(1f)
    val image = InputImage.fromBitmap(bitmap, 0)
    recognizer.process(image)
        .addOnSuccessListener { result ->
            val sb = StringBuilder()
            val boxes = ArrayList<PdfNormRect?>()
            for (block in result.textBlocks) {
                for (line in block.lines) {
                    for (el in line.elements) {
                        val txt = el.text
                        val b = el.boundingBox
                        val rect = b?.let {
                            PdfNormRect(
                                (it.left / w).coerceIn(0f, 1f),
                                (it.top / h).coerceIn(0f, 1f),
                                (it.right / w).coerceIn(0f, 1f),
                                (it.bottom / h).coerceIn(0f, 1f),
                            )
                        }
                        for (ch in txt) {
                            sb.append(ch)
                            boxes.add(rect)
                        }
                        sb.append(' ')
                        boxes.add(null)
                    }
                }
            }
            if (cont.isActive) cont.resume(PdfPageTextIndex(sb.toString(), boxes))
        }
        .addOnFailureListener {
            if (cont.isActive) cont.resume(PdfPageTextIndex("", emptyList()))
        }
}

private suspend fun recognizeTopHeadingMlKit(
    recognizer: TextRecognizer,
    bitmap: Bitmap,
): String = suspendCancellableCoroutine { cont ->
    val image = InputImage.fromBitmap(bitmap, 0)
    recognizer.process(image)
        .addOnSuccessListener { result ->
            val best = result.textBlocks
                .flatMap { it.lines }
                .mapNotNull { line ->
                    val txt = line.text.replace(Regex("\\s+"), " ").trim()
                    val h = line.boundingBox?.height() ?: 0
                    val words = txt.split(' ').size
                    if (txt.length in 3..52 && words <= 7 && txt.count { it.isLetter() } >= 3) txt to h else null
                }
                .maxByOrNull { it.second }
                ?.first
                .orEmpty()
            if (cont.isActive) cont.resume(best)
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
    val context = LocalContext.current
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
                    IconButton(onClick = {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_SUBJECT, rulebook.title)
                            putExtra(Intent.EXTRA_TEXT, "${rulebook.title}\n\n${rulebook.content.orEmpty()}")
                        }
                        context.startActivity(Intent.createChooser(intent, "Share rules"))
                    }) {
                        Icon(Icons.Default.Share, contentDescription = "Share rules")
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
    val context = LocalContext.current
    val fullUrl = remember(url) { resolveRulebookFullUrl(url) }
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
                    IconButton(onClick = {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_SUBJECT, rulebook.title)
                            putExtra(Intent.EXTRA_TEXT, "${rulebook.title} — $fullUrl")
                        }
                        context.startActivity(Intent.createChooser(intent, "Share rules"))
                    }) {
                        Icon(Icons.Default.Share, contentDescription = "Share rules")
                    }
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
