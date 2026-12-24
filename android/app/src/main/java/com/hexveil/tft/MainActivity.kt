package com.hexveil.tft

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewOutlineProvider
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import kotlin.math.roundToInt

/**
 * Main HEXVEIL Android Activity.
 * Provides a sleek Cobalt Bento control strip to grant Overlay & Live Screen Scan permissions,
 * launch the floating overlay bubble, jump straight into Mobile TFT, or browse the full HEXVEIL
 * companion app inline.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        private const val APP_URL =
            "https://appassets.androidplatform.net/assets/web/index.html"

        private val TFT_PACKAGES = listOf(
            "com.riotgames.league.teamfighttactics",
            "com.riotgames.league.teamfighttacticstw",
            "com.riotgames.league.teamfighttacticsvn"
        )
    }

    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var webView: WebView
    private lateinit var overlayBtn: TextView
    private lateinit var scanSetupBtn: TextView
    private lateinit var openTftBtn: TextView
    private lateinit var statusLine: TextView

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingStartOverlayAfterNotif = false

    private val overlayPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        refreshStatusUi()
        if (Settings.canDrawOverlays(this)) {
            startOverlayService()
        } else {
            Toast.makeText(
                this,
                "Enable 'Display over other apps' for HEXVEIL to float over Mobile TFT",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        if (pendingStartOverlayAfterNotif) {
            pendingStartOverlayAfterNotif = false
            launchOverlayInternal()
        }
    }

    private val screenCaptureLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            if (!Settings.canDrawOverlays(this)) {
                Toast.makeText(this, "Grant overlay permission first", Toast.LENGTH_SHORT).show()
                requestOverlayPermission()
                return@registerForActivityResult
            }
            val intent = Intent(this, OverlayService::class.java).apply {
                action = OverlayService.ACTION_SET_PROJECTION
                putExtra(OverlayService.EXTRA_RESULT_CODE, result.resultCode)
                putExtra(OverlayService.EXTRA_RESULT_DATA, result.data)
                putExtra(OverlayService.EXTRA_TRIGGER_SCAN, false)
            }
            startOverlayForeground(intent)
            Toast.makeText(
                this,
                "1-Tap Mobile TFT Live Scan armed! Launch TFT & tap Scan.",
                Toast.LENGTH_LONG
            ).show()
        } else {
            Toast.makeText(this, "Live screen scan permission cancelled", Toast.LENGTH_SHORT).show()
        }
        refreshStatusUi()
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult

        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        callback.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#060A12"))
            fitsSystemWindows = true
        }

        // Native Cobalt Bento Floating Overlay Launcher Deck
        val deck = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0B1322"))
            setPadding(dp(12), dp(10), dp(12), dp(10))
        }

        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val logo = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            scaleType = ImageView.ScaleType.CENTER_CROP
            clipToOutline = true
            outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    outline.setOval(0, 0, view.width, view.height)
                }
            }
        }
        headerRow.addView(logo, LinearLayout.LayoutParams(dp(24), dp(24)).apply { marginEnd = dp(8) })

        val titleCol = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val appTitle = TextView(this).apply {
            text = "HEXVEIL · Android Floating Overlay"
            setTextColor(Color.parseColor("#F1F5F9"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
            typeface = Typeface.DEFAULT_BOLD
        }
        statusLine = TextView(this).apply {
            text = "Ready to float over Mobile TFT"
            setTextColor(Color.parseColor("#94A3B8"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f)
        }
        titleCol.addView(appTitle)
        titleCol.addView(statusLine)
        headerRow.addView(
            titleCol,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        deck.addView(headerRow)

        val btnScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(8) }
        }
        val btnRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        overlayBtn = createActionButton("▶ Launch Overlay", "#38BDF8", "#041320") {
            if (OverlayService.isRunning) {
                stopOverlayService()
            } else {
                startOverlayService()
            }
        }
        scanSetupBtn = createActionButton("◎ Arm Live Scan", "#162338", "#BAE6FD", "#38BDF8") {
            requestScreenCapturePermission()
        }
        openTftBtn = createActionButton("Open Mobile TFT", "#162338", "#E2E8F0", "#334155") {
            openMobileTftApp()
        }

        btnRow.addView(overlayBtn)
        btnRow.addView(scanSetupBtn)
        btnRow.addView(openTftBtn)
        btnScroll.addView(btnRow)
        deck.addView(btnScroll)

        root.addView(
            deck,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        val divider = View(this).apply {
            setBackgroundColor(Color.parseColor("#2A38BDF8"))
        }
        root.addView(divider, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1))

        // Full Cobalt Bento Companion WebView
        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#060A12"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                useWideViewPort = true
                loadWithOverviewMode = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    this@MainActivity.filePathCallback?.onReceiveValue(null)
                    this@MainActivity.filePathCallback = filePathCallback
                    return try {
                        val chooserIntent = fileChooserParams?.createIntent()
                            ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "image/*"
                            }
                        fileChooserLauncher.launch(chooserIntent)
                        true
                    } catch (_: Throwable) {
                        this@MainActivity.filePathCallback = null
                        false
                    }
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
            }
            addJavascriptInterface(MainAndroidBridge(), "hexveilAndroid")
            loadUrl(APP_URL)
        }

        root.addView(
            webView,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        )

        setContentView(root)
        OverlayService.onStateChanged = { runOnUiThread { refreshStatusUi() } }
        refreshStatusUi()
    }

    override fun onResume() {
        super.onResume()
        refreshStatusUi()
    }

    override fun onDestroy() {
        OverlayService.onStateChanged = null
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        super.onDestroy()
    }

    private fun startOverlayService() {
        if (!Settings.canDrawOverlays(this)) {
            requestOverlayPermission()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            pendingStartOverlayAfterNotif = true
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            return
        }
        launchOverlayInternal()
    }

    private fun launchOverlayInternal() {
        val intent = Intent(this, OverlayService::class.java).apply {
            action = OverlayService.ACTION_START
        }
        startOverlayForeground(intent)
        refreshStatusUi()
    }

    private fun stopOverlayService() {
        val intent = Intent(this, OverlayService::class.java).apply {
            action = OverlayService.ACTION_STOP
        }
        startService(intent)
        refreshStatusUi()
    }

    private fun startOverlayForeground(intent: Intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(intent)
        } else {
            startService(intent)
        }
    }

    private fun requestOverlayPermission() {
        val intent = Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:$packageName")
        )
        overlayPermissionLauncher.launch(intent)
    }

    private fun requestScreenCapturePermission() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(
                this,
                "Step 1: Enable 'Display over other apps' first",
                Toast.LENGTH_SHORT
            ).show()
            requestOverlayPermission()
            return
        }
        val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        screenCaptureLauncher.launch(mgr.createScreenCaptureIntent())
    }

    private fun findInstalledTftLaunchIntent(): Intent? {
        for (pkg in TFT_PACKAGES) {
            val launch = packageManager.getLaunchIntentForPackage(pkg)
            if (launch != null) return launch
        }
        return null
    }

    private fun openMobileTftApp() {
        if (!OverlayService.isRunning && Settings.canDrawOverlays(this)) {
            launchOverlayInternal()
        }
        val launchIntent = findInstalledTftLaunchIntent()
        if (launchIntent != null) {
            startActivity(launchIntent)
        } else {
            Toast.makeText(
                this,
                "Mobile TFT not detected on this device — launch TFT manually while the bubble is active",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun refreshStatusUi() {
        val canOverlay = Settings.canDrawOverlays(this)
        val running = OverlayService.isRunning
        val scanArmed = OverlayService.hasProjection
        val tftInstalled = findInstalledTftLaunchIntent() != null

        statusLine.text = when {
            running && scanArmed -> "Overlay active · 1-Tap Live Scan armed for Mobile TFT"
            running -> "Overlay bubble active · Tap 'Arm Live Scan' for 1-tap screen scan"
            canOverlay -> "Permission granted · Tap Launch Overlay to float over Mobile TFT"
            else -> "Step 1: Tap Launch Overlay to allow 'Display over other apps'"
        }

        overlayBtn.text = if (running) "■ Stop Overlay" else "▶ Launch Overlay"
        (overlayBtn.background as? GradientDrawable)?.setColor(
            Color.parseColor(if (running) "#EF4444" else "#38BDF8")
        )
        overlayBtn.setTextColor(Color.parseColor(if (running) "#FFFFFF" else "#041320"))

        scanSetupBtn.text = if (scanArmed) "● Live Scan Armed" else "◎ Arm Live Scan"
        (scanSetupBtn.background as? GradientDrawable)?.apply {
            setColor(Color.parseColor(if (scanArmed) "#0F293A" else "#162338"))
            setStroke(dp(1), Color.parseColor(if (scanArmed) "#22C55E" else "#38BDF8"))
        }
        scanSetupBtn.setTextColor(Color.parseColor(if (scanArmed) "#86EFAC" else "#BAE6FD"))

        openTftBtn.visibility = if (tftInstalled) View.VISIBLE else View.VISIBLE
        openTftBtn.alpha = if (tftInstalled) 1.0f else 0.72f
    }

    private fun createActionButton(
        label: String,
        bgHex: String,
        textHex: String,
        strokeHex: String? = null,
        onClick: () -> Unit
    ): TextView {
        val bg = GradientDrawable().apply {
            cornerRadius = dp(10).toFloat()
            setColor(Color.parseColor(bgHex))
            if (strokeHex != null) {
                setStroke(dp(1), Color.parseColor(strokeHex))
            }
        }
        return TextView(this).apply {
            text = label
            setTextColor(Color.parseColor(textHex))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = bg
            setPadding(dp(12), dp(7), dp(12), dp(7))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                marginEnd = dp(8)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics
        ).roundToInt()
    }

    inner class MainAndroidBridge {
        @JavascriptInterface
        fun requestScreenScan() {
            runOnUiThread {
                if (OverlayService.isRunning && OverlayService.hasProjection) {
                    val intent = Intent(this@MainActivity, OverlayService::class.java).apply {
                        action = OverlayService.ACTION_CAPTURE_NOW
                    }
                    startOverlayForeground(intent)
                } else {
                    requestScreenCapturePermission()
                }
            }
        }

        @JavascriptInterface
        fun hasScreenCapturePermission(): Boolean {
            return OverlayService.hasProjection
        }

        @JavascriptInterface
        fun openScreenCaptureSetup() {
            runOnUiThread { requestScreenCapturePermission() }
        }
    }
}
