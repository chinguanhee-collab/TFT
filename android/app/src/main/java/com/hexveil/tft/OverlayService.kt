package com.hexveil.tft

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Outline
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.Base64
import android.util.DisplayMetrics
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Native Android floating overlay service for HEXVEIL.
 * Renders a draggable floating Cobalt Bento bubble and interactive WebView overlay directly over
 * fullscreen Mobile TFT (SYSTEM_ALERT_WINDOW), with 1-tap live screen scanning via MediaProjection.
 */
class OverlayService : Service() {

    companion object {
        const val ACTION_START = "com.hexveil.tft.action.START"
        const val ACTION_STOP = "com.hexveil.tft.action.STOP"
        const val ACTION_TOGGLE_EXPAND = "com.hexveil.tft.action.TOGGLE_EXPAND"
        const val ACTION_SET_PROJECTION = "com.hexveil.tft.action.SET_PROJECTION"
        const val ACTION_CAPTURE_NOW = "com.hexveil.tft.action.CAPTURE_NOW"

        const val EXTRA_RESULT_CODE = "extra_result_code"
        const val EXTRA_RESULT_DATA = "extra_result_data"
        const val EXTRA_TRIGGER_SCAN = "extra_trigger_scan"

        private const val CHANNEL_ID = "hexveil_overlay_channel"
        private const val NOTIF_ID = 1919
        private const val OVERLAY_URL =
            "https://appassets.androidplatform.net/assets/web/index.html?mode=mobile-overlay"

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        var hasProjection: Boolean = false
            private set

        @Volatile
        var onStateChanged: (() -> Unit)? = null
    }

    private lateinit var windowManager: WindowManager
    private lateinit var assetLoader: WebViewAssetLoader
    private val mainHandler = Handler(Looper.getMainLooper())
    private var captureThread: HandlerThread? = null
    private var captureHandler: Handler? = null

    private var bubbleView: View? = null
    private var bubbleParams: WindowManager.LayoutParams? = null
    private var panelView: LinearLayout? = null
    private var panelParams: WindowManager.LayoutParams? = null
    private var webView: WebView? = null
    private var scanBadgeButton: TextView? = null
    private var ghostLockButton: TextView? = null
    private var ribbonButton: TextView? = null

    private var isExpanded = false
    private var panelMode = 0 // 0 = Ultra-Slim (~26% width), 1 = Top Ribbon (1-line), 2 = Wide
    private var isGhostLocked = false
    private val opacitySteps = floatArrayOf(1.0f, 0.86f, 0.68f)
    private var opacityIndex = 0

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var captureWidth = 0
    private var captureHeight = 0
    private val isCapturing = AtomicBoolean(false)

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            mainHandler.post {
                releaseProjection()
                updateScanButtonAppearance()
                notifyJsStatus("Live scan ended. Tap Scan to re-arm.")
                onStateChanged?.invoke()
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        captureThread = HandlerThread("HexveilScreenCapture").apply { start() }
        captureHandler = Handler(captureThread!!.looper)

        createNotificationChannel()
        startForegroundSafe(includeMediaProjection = false)
        isRunning = true
        onStateChanged?.invoke()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Allow 'Display over other apps' first", Toast.LENGTH_LONG).show()
            stopSelf()
            return START_NOT_STICKY
        }

        if (bubbleView == null) {
            createFloatingBubble()
            createFloatingPanel()
        }

        when (intent?.action) {
            ACTION_STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_TOGGLE_EXPAND -> {
                setExpanded(!isExpanded)
            }

            ACTION_SET_PROJECTION -> {
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
                val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(EXTRA_RESULT_DATA)
                }
                val triggerScan = intent.getBooleanExtra(EXTRA_TRIGGER_SCAN, false)
                if (resultCode == Activity.RESULT_OK && resultData != null) {
                    setupMediaProjection(resultCode, resultData, triggerScan)
                }
            }

            ACTION_CAPTURE_NOW -> {
                if (!isExpanded) setExpanded(true)
                performScreenScan()
            }

            else -> {
                // Default ACTION_START: show bubble immediately and keep panel ready
                showOverlayReadyToast()
            }
        }

        return START_STICKY
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Mobile TFT runs in landscape; adapt floating bounds + capture surface automatically
        val (screenW, screenH, densityDpi) = getRealScreenMetrics()

        bubbleParams?.let { params ->
            val sizePx = dp(46)
            params.x = params.x.coerceIn(0, max(0, screenW - sizePx))
            params.y = params.y.coerceIn(dp(10), max(dp(10), screenH - sizePx - dp(10)))
            safeUpdateViewLayout(bubbleView, params)
        }

        panelParams?.let { params ->
            applyPanelDimensions(params, screenW, screenH)
            params.x = params.x.coerceIn(0, max(0, screenW - params.width))
            params.y = params.y.coerceIn(dp(8), max(dp(8), screenH - params.height))
            safeUpdateViewLayout(panelView, params)
        }

        if (mediaProjection != null && virtualDisplay != null) {
            resizeVirtualDisplay(screenW, screenH, densityDpi)
        }
    }

    override fun onDestroy() {
        isRunning = false
        releaseProjection()

        try {
            bubbleView?.let { windowManager.removeViewImmediate(it) }
        } catch (_: Throwable) {
        }
        try {
            panelView?.let { windowManager.removeViewImmediate(it) }
        } catch (_: Throwable) {
        }
        try {
            webView?.apply {
                stopLoading()
                removeJavascriptInterface("hexveilAndroid")
                destroy()
            }
        } catch (_: Throwable) {
        }

        bubbleView = null
        panelView = null
        webView = null
        captureThread?.quitSafely()
        captureThread = null
        captureHandler = null
        onStateChanged?.invoke()
        super.onDestroy()
    }

    private fun showOverlayReadyToast() {
        Toast.makeText(
            this,
            "HEXVEIL bubble active — open Mobile TFT and tap the bubble",
            Toast.LENGTH_SHORT
        ).show()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "HEXVEIL Overlay",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps the HEXVEIL TFT floating overlay active over Mobile TFT"
                setShowBadge(false)
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(scanArmed: Boolean): Notification {
        val toggleIntent = Intent(this, OverlayService::class.java).apply {
            action = ACTION_TOGGLE_EXPAND
        }
        val togglePending = PendingIntent.getService(
            this,
            1,
            toggleIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val scanIntent = Intent(this, OverlayService::class.java).apply {
            action = ACTION_CAPTURE_NOW
        }
        val scanPending = PendingIntent.getService(
            this,
            2,
            scanIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, OverlayService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this,
            3,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val statusText = if (scanArmed) {
            "Overlay & 1-Tap Live Scan armed · Tap to show/hide"
        } else {
            "Floating over Mobile TFT · Tap to show/hide"
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_hexveil)
            .setContentTitle("HEXVEIL TFT Overlay")
            .setContentText(statusText)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(togglePending)
            .addAction(0, "Scan", scanPending)
            .addAction(0, "Close", stopPending)
            .build()
    }

    private fun startForegroundSafe(includeMediaProjection: Boolean) {
        val notif = buildNotification(scanArmed = includeMediaProjection)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val fgsTypes = if (includeMediaProjection) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            }
            startForeground(NOTIF_ID, notif, fgsTypes)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            if (includeMediaProjection) {
                startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
            } else {
                startForeground(NOTIF_ID, notif)
            }
        } else {
            startForeground(NOTIF_ID, notif)
        }
    }

    private fun overlayWindowType(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun createFloatingBubble() {
        val bubbleSize = dp(46)
        val container = FrameLayout(this).apply {
            setBackgroundResource(R.drawable.bubble_bg)
            elevation = dp(8).toFloat()
            setPadding(dp(3), dp(3), dp(3), dp(3))
        }

        val icon = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            scaleType = ImageView.ScaleType.CENTER_CROP
            clipToOutline = true
            outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    outline.setOval(0, 0, view.width, view.height)
                }
            }
        }
        container.addView(
            icon,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        val (_, screenH, _) = getRealScreenMetrics()
        val params = WindowManager.LayoutParams(
            bubbleSize,
            bubbleSize,
            overlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(12)
            y = (screenH * 0.22f).roundToInt()
        }

        var downRawX = 0f
        var downRawY = 0f
        var startX = 0
        var startY = 0
        var moved = false
        val touchSlop = dp(8)

        container.setOnTouchListener { _, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    startX = params.x
                    startY = params.y
                    moved = false
                    true
                }

                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).roundToInt()
                    val dy = (event.rawY - downRawY).roundToInt()
                    if (abs(dx) > touchSlop || abs(dy) > touchSlop) {
                        moved = true
                    }
                    val (sw, sh, _) = getRealScreenMetrics()
                    params.x = (startX + dx).coerceIn(0, max(0, sw - bubbleSize))
                    params.y = (startY + dy).coerceIn(dp(8), max(dp(8), sh - bubbleSize - dp(8)))
                    safeUpdateViewLayout(container, params)
                    true
                }

                MotionEvent.ACTION_UP -> {
                    if (!moved) {
                        if (isGhostLocked) {
                            setGhostLocked(false)
                        } else {
                            setExpanded(true)
                        }
                    }
                    true
                }

                else -> false
            }
        }

        bubbleView = container
        bubbleParams = params
        windowManager.addView(container, params)
    }

    @SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
    private fun createFloatingPanel() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundResource(R.drawable.panel_bg)
            elevation = dp(12).toFloat()
            visibility = View.GONE
            clipToOutline = true
            outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    outline.setRoundRect(0, 0, view.width, view.height, dp(16).toFloat())
                }
            }
        }

        // Compact draggable Obsidian Pro native title bar
        val titleBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#0B0916"))
            setPadding(dp(10), dp(4), dp(8), dp(4))
        }

        val miniIcon = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            scaleType = ImageView.ScaleType.CENTER_CROP
            clipToOutline = true
            outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    outline.setOval(0, 0, view.width, view.height)
                }
            }
        }
        titleBar.addView(
            miniIcon,
            LinearLayout.LayoutParams(dp(20), dp(20)).apply { marginEnd = dp(7) }
        )

        val titleText = TextView(this).apply {
            text = "HEXVEIL"
            setTextColor(Color.parseColor("#F5F3FF"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            typeface = Typeface.DEFAULT_BOLD
            letterSpacing = 0.08f
        }
        titleBar.addView(
            titleText,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )

        val scanBtn = createBarPillButton("Scan", "#7C3AED", "#FFFFFF") {
            performScreenScan()
        }
        scanBadgeButton = scanBtn
        titleBar.addView(scanBtn)

        val lockBtn = createBarIconButton("🔓") {
            setGhostLocked(!isGhostLocked)
        }
        ghostLockButton = lockBtn
        titleBar.addView(lockBtn)

        titleBar.addView(createBarIconButton("◐") {
            opacityIndex = (opacityIndex + 1) % opacitySteps.size
            if (!isGhostLocked) {
                panelView?.alpha = opacitySteps[opacityIndex]
            }
        })

        val ribbonBtn = createBarIconButton("▬") {
            setPanelMode(if (panelMode == 1) 0 else 1)
        }
        ribbonButton = ribbonBtn
        titleBar.addView(ribbonBtn)

        titleBar.addView(createBarIconButton("◱") {
            setPanelMode(if (panelMode == 2) 0 else 2)
        })

        titleBar.addView(createBarIconButton("−") {
            setExpanded(false)
        })

        titleBar.addView(createBarIconButton("×") {
            stopSelf()
        })

        root.addView(
            titleBar,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(30))
        )

        // Subtle Obsidian divider line
        val divider = View(this).apply {
            setBackgroundColor(Color.parseColor("#2EA78BFA"))
        }
        root.addView(divider, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1))

        // Embedded TFTAcademy-style HEXVEIL WebView
        val wv = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#07060D"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                builtInZoomControls = false
                displayZoomControls = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
            }
            addJavascriptInterface(AndroidOverlayBridge(), "hexveilAndroid")
            loadUrl(OVERLAY_URL)
        }

        root.addView(
            wv,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        val (screenW, screenH, _) = getRealScreenMetrics()
        val params = WindowManager.LayoutParams(
            dp(240),
            dp(280),
            overlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(8)
            y = dp(8)
        }
        applyPanelDimensions(params, screenW, screenH)

        // Make the title bar draggable across Mobile TFT
        var downRawX = 0f
        var downRawY = 0f
        var startX = 0
        var startY = 0
        titleBar.setOnTouchListener { _, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    startX = params.x
                    startY = params.y
                    true
                }

                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).roundToInt()
                    val dy = (event.rawY - downRawY).roundToInt()
                    val (sw, sh, _) = getRealScreenMetrics()
                    params.x = (startX + dx).coerceIn(0, max(0, sw - params.width))
                    params.y = (startY + dy).coerceIn(dp(6), max(dp(6), sh - params.height))
                    safeUpdateViewLayout(root, params)
                    true
                }

                else -> false
            }
        }

        webView = wv
        panelView = root
        panelParams = params
        windowManager.addView(root, params)
        updateScanButtonAppearance()
    }

    private fun setPanelMode(nextMode: Int) {
        panelMode = nextMode
        ribbonButton?.text = if (panelMode == 1) "▤" else "▬"
        val (sw, sh, _) = getRealScreenMetrics()
        panelParams?.let { p ->
            applyPanelDimensions(p, sw, sh)
            p.x = p.x.coerceIn(0, max(0, sw - p.width))
            p.y = p.y.coerceIn(dp(6), max(dp(6), sh - p.height))
            safeUpdateViewLayout(panelView, p)
        }
        val isRibbon = panelMode == 1
        mainHandler.post {
            webView?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('hexveil:overlay-ribbon',{detail:{ribbon:$isRibbon}}));",
                null
            )
        }
    }

    private fun applyPanelDimensions(
        params: WindowManager.LayoutParams,
        screenW: Int,
        screenH: Int
    ) {
        val isLandscape = screenW > screenH
        val shortestDp = min(screenW, screenH) / resources.displayMetrics.density
        val isTablet = shortestDp >= 600f

        // Mode 1: Ultra-thin 1-line Top Ribbon (<9% screen area — leaves 91%+ of TFT open!)
        if (panelMode == 1) {
            val targetW = if (isLandscape) (screenW * 0.44f).roundToInt() else (screenW * 0.88f).roundToInt()
            params.width = targetW.coerceIn(dp(260), min(dp(420), screenW - dp(16)))
            params.height = dp(76)
            return
        }

        val isWide = panelMode == 2
        if (isLandscape) {
            // Phone Slim (default): ~27% width & clears bottom 82dp TFT shop bar completely!
            val fracW = if (isTablet) (if (isWide) 0.42f else 0.30f) else (if (isWide) 0.38f else 0.27f)
            val fracH = if (isTablet) (if (isWide) 0.86f else 0.78f) else (if (isWide) 0.80f else 0.72f)
            val minW = if (isTablet) dp(290) else dp(224)
            val maxW = if (isTablet) (if (isWide) dp(540) else dp(400)) else (if (isWide) dp(350) else dp(264))
            val shopClear = if (!isTablet && !isWide) dp(82) else dp(16)
            val targetW = (screenW * fracW).roundToInt()
            val targetH = (screenH * fracH).roundToInt()
            params.width = targetW.coerceIn(minW, min(maxW, screenW - dp(16)))
            params.height = targetH.coerceIn(dp(210), max(dp(210), screenH - shopClear))
        } else {
            // Portrait: compact top drawer leaving lower 60% of screen clear
            val fracW = if (isTablet) (if (isWide) 0.68f else 0.54f) else (if (isWide) 0.90f else 0.82f)
            val fracH = if (isWide) 0.62f else 0.40f
            val maxW = if (isTablet) (if (isWide) dp(560) else dp(440)) else (screenW - dp(16))
            val targetW = (screenW * fracW).roundToInt()
            val targetH = (screenH * fracH).roundToInt()
            params.width = targetW.coerceIn(dp(240), min(maxW, screenW - dp(16)))
            params.height = targetH.coerceIn(dp(240), screenH - dp(24))
        }
    }

    private fun createBarPillButton(
        label: String,
        bgHex: String,
        textHex: String,
        onClick: () -> Unit
    ): TextView {
        val bg = GradientDrawable().apply {
            cornerRadius = dp(99).toFloat()
            setColor(Color.parseColor(bgHex))
        }
        return TextView(this).apply {
            text = label
            setTextColor(Color.parseColor(textHex))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = bg
            setPadding(dp(7), dp(2), dp(7), dp(2))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                dp(22)
            ).apply {
                marginEnd = dp(3)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun createBarIconButton(symbol: String, onClick: () -> Unit): TextView {
        val bg = GradientDrawable().apply {
            cornerRadius = dp(6).toFloat()
            setColor(Color.parseColor("#18132B"))
            setStroke(1, Color.parseColor("#38A78BFA"))
        }
        return TextView(this).apply {
            text = symbol
            setTextColor(Color.parseColor("#E2E8F0"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = bg
            layoutParams = LinearLayout.LayoutParams(dp(22), dp(22)).apply {
                marginStart = dp(3)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun setGhostLocked(locked: Boolean) {
        isGhostLocked = locked
        ghostLockButton?.text = if (locked) "🔒" else "🔓"
        panelParams?.let { p ->
            if (locked) {
                p.flags = p.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                panelView?.alpha = 0.62f
                // Keep floating bubble touchable so one tap unlocks Ghost click-through
                bubbleView?.visibility = View.VISIBLE
                Toast.makeText(
                    this,
                    "Ghost Mode ON — touches pass through to TFT. Tap bubble to unlock.",
                    Toast.LENGTH_SHORT
                ).show()
            } else {
                p.flags = p.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv()
                panelView?.alpha = opacitySteps[opacityIndex]
                if (isExpanded) {
                    bubbleView?.visibility = View.GONE
                }
            }
            safeUpdateViewLayout(panelView, p)
        }
    }

    private fun setExpanded(expanded: Boolean) {
        isExpanded = expanded
        if (expanded) {
            if (!isGhostLocked) {
                bubbleView?.visibility = View.GONE
            }
            panelView?.visibility = View.VISIBLE
            val (sw, sh, _) = getRealScreenMetrics()
            panelParams?.let { p ->
                applyPanelDimensions(p, sw, sh)
                p.x = p.x.coerceIn(0, max(0, sw - p.width))
                p.y = p.y.coerceIn(dp(8), max(dp(8), sh - p.height))
                safeUpdateViewLayout(panelView, p)
            }
        } else {
            if (isGhostLocked) {
                isGhostLocked = false
                ghostLockButton?.text = "🔓"
                panelParams?.let { p ->
                    p.flags = p.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv()
                    panelView?.alpha = opacitySteps[opacityIndex]
                    safeUpdateViewLayout(panelView, p)
                }
            }
            panelView?.visibility = View.GONE
            bubbleView?.visibility = View.VISIBLE
        }
    }

    private fun updateScanButtonAppearance() {
        val armed = mediaProjection != null
        scanBadgeButton?.apply {
            text = if (armed) "● Scan" else "Scan"
            (background as? GradientDrawable)?.setColor(
                Color.parseColor(if (armed) "#7C3AED" else "#1D1633")
            )
            setTextColor(Color.parseColor(if (armed) "#FFFFFF" else "#DDD6FE"))
        }
    }

    private fun setupMediaProjection(resultCode: Int, resultData: Intent, triggerScanAfter: Boolean) {
        try {
            // Android 14/15 requires upgrading FGS type to include mediaProjection BEFORE getMediaProjection
            startForegroundSafe(includeMediaProjection = true)
            releaseProjection()

            val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val projection = mgr.getMediaProjection(resultCode, resultData)
            if (projection == null) {
                notifyJsStatus("Screen capture permission unavailable.")
                return
            }

            projection.registerCallback(projectionCallback, mainHandler)
            mediaProjection = projection
            hasProjection = true

            val (screenW, screenH, densityDpi) = getRealScreenMetrics()
            val (targetW, targetH) = computeCaptureSize(screenW, screenH)
            captureWidth = targetW
            captureHeight = targetH

            val reader = ImageReader.newInstance(targetW, targetH, PixelFormat.RGBA_8888, 2)
            imageReader = reader
            virtualDisplay = projection.createVirtualDisplay(
                "HexveilMobileScan",
                targetW,
                targetH,
                densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                reader.surface,
                null,
                captureHandler
            )

            updateScanButtonAppearance()
            onStateChanged?.invoke()
            notifyJsStatus("1-Tap Mobile TFT Live Scan armed!")

            if (triggerScanAfter) {
                if (!isExpanded) setExpanded(true)
                mainHandler.postDelayed({ performScreenScan() }, 450L)
            }
        } catch (t: Throwable) {
            releaseProjection()
            notifyJsStatus("Live scan setup failed: ${t.message ?: "permission error"}")
        }
    }

    private fun resizeVirtualDisplay(screenW: Int, screenH: Int, densityDpi: Int) {
        val vd = virtualDisplay ?: return
        val (targetW, targetH) = computeCaptureSize(screenW, screenH)
        if (targetW == captureWidth && targetH == captureHeight) return

        captureHandler?.post {
            try {
                val oldReader = imageReader
                val newReader = ImageReader.newInstance(targetW, targetH, PixelFormat.RGBA_8888, 2)
                vd.resize(targetW, targetH, densityDpi)
                vd.surface = newReader.surface
                imageReader = newReader
                captureWidth = targetW
                captureHeight = targetH
                oldReader?.close()
            } catch (_: Throwable) {
            }
        }
    }

    private fun releaseProjection() {
        hasProjection = false
        try {
            virtualDisplay?.release()
        } catch (_: Throwable) {
        }
        try {
            imageReader?.close()
        } catch (_: Throwable) {
        }
        try {
            mediaProjection?.unregisterCallback(projectionCallback)
            mediaProjection?.stop()
        } catch (_: Throwable) {
        }
        virtualDisplay = null
        imageReader = null
        mediaProjection = null
    }

    private fun openScreenCaptureSetupActivity() {
        val intent = Intent(this, ScreenCapturePermissionActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(intent)
    }

    private fun performScreenScan() {
        if (mediaProjection == null || imageReader == null) {
            openScreenCaptureSetupActivity()
            return
        }
        if (!isCapturing.compareAndSet(false, true)) return

        val wasExpanded = isExpanded
        // Hide overlay briefly so we capture pure Mobile TFT underneath without HEXVEIL covering cards
        panelView?.visibility = View.INVISIBLE
        bubbleView?.visibility = View.INVISIBLE

        captureHandler?.post {
            // Drain any stale frame captured while overlay was still visible
            try {
                imageReader?.acquireLatestImage()?.close()
            } catch (_: Throwable) {
            }
        }

        mainHandler.postDelayed({
            captureHandler?.post {
                var encodedJpeg: String? = null
                try {
                    var image = imageReader?.acquireLatestImage()
                    var attempts = 0
                    while (image == null && attempts < 6) {
                        Thread.sleep(65L)
                        image = imageReader?.acquireLatestImage()
                        attempts++
                    }

                    if (image != null) {
                        try {
                            val plane = image.planes[0]
                            val buffer = plane.buffer
                            val pixelStride = plane.pixelStride
                            val rowStride = plane.rowStride
                            val imgW = image.width
                            val imgH = image.height
                            val rowPadding = rowStride - pixelStride * imgW

                            val padded = Bitmap.createBitmap(
                                imgW + rowPadding / pixelStride,
                                imgH,
                                Bitmap.Config.ARGB_8888
                            )
                            padded.copyPixelsFromBuffer(buffer)
                            val cropped = if (padded.width != imgW) {
                                Bitmap.createBitmap(padded, 0, 0, imgW, imgH).also {
                                    padded.recycle()
                                }
                            } else {
                                padded
                            }

                            val out = ByteArrayOutputStream()
                            cropped.compress(Bitmap.CompressFormat.JPEG, 82, out)
                            cropped.recycle()
                            encodedJpeg = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                        } finally {
                            image.close()
                        }
                    }
                } catch (_: Throwable) {
                } finally {
                    mainHandler.post {
                        // Always restore overlay visibility immediately after capture
                        if (wasExpanded) {
                            panelView?.visibility = View.VISIBLE
                            bubbleView?.visibility = View.GONE
                        } else {
                            bubbleView?.visibility = View.VISIBLE
                            panelView?.visibility = View.GONE
                        }
                        isCapturing.set(false)

                        if (encodedJpeg != null) {
                            val js =
                                "window.hexveilMobileReceiveFrame && window.hexveilMobileReceiveFrame('data:image/jpeg;base64,$encodedJpeg');"
                            webView?.evaluateJavascript(js, null)
                        } else {
                            notifyJsStatus("No live frame ready — try again while TFT is animating.")
                        }
                    }
                }
            }
        }, 160L)
    }

    private fun notifyJsStatus(message: String) {
        val safe = message.replace("\\", "\\\\").replace("'", "\\'")
        mainHandler.post {
            webView?.evaluateJavascript(
                "window.hexveilMobileStatus && window.hexveilMobileStatus('$safe');",
                null
            )
        }
    }

    private fun computeCaptureSize(screenW: Int, screenH: Int): Pair<Int, Int> {
        val maxSide = 1280f
        val longest = max(screenW, screenH).toFloat().coerceAtLeast(1f)
        val scale = min(1f, maxSide / longest)
        val w = ((screenW * scale).roundToInt() and 0xFFFFFFFE.toInt()).coerceAtLeast(320)
        val h = ((screenH * scale).roundToInt() and 0xFFFFFFFE.toInt()).coerceAtLeast(240)
        return w to h
    }

    private fun getRealScreenMetrics(): Triple<Int, Int, Int> {
        val dpi = resources.displayMetrics.densityDpi
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = windowManager.currentWindowMetrics.bounds
            Triple(bounds.width(), bounds.height(), dpi)
        } else {
            val dm = DisplayMetrics()
            @Suppress("DEPRECATION")
            windowManager.defaultDisplay.getRealMetrics(dm)
            Triple(dm.widthPixels, dm.heightPixels, dm.densityDpi)
        }
    }

    private fun safeUpdateViewLayout(view: View?, params: WindowManager.LayoutParams) {
        if (view == null || !view.isAttachedToWindow) return
        try {
            windowManager.updateViewLayout(view, params)
        } catch (_: Throwable) {
        }
    }

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics
        ).roundToInt()
    }

    /**
     * JS bridge exposed as `window.hexveilAndroid` inside the floating Cobalt Bento overlay.
     */
    inner class AndroidOverlayBridge {
        @JavascriptInterface
        fun requestScreenScan() {
            mainHandler.post { performScreenScan() }
        }

        @JavascriptInterface
        fun hasScreenCapturePermission(): Boolean {
            return mediaProjection != null
        }

        @JavascriptInterface
        fun openScreenCaptureSetup() {
            mainHandler.post { openScreenCaptureSetupActivity() }
        }

        @JavascriptInterface
        fun minimizeOverlay() {
            mainHandler.post { setExpanded(false) }
        }
    }
}
