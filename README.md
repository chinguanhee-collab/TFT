# HEXVEIL — TFT Set 19 Overlay & Mobile Companion

**HEXVEIL** is a clean, picture-first **Teamfight Tactics (Set 19 · Patch 19.2b)** companion and live in-game overlay built for both **Phone (iOS & Android)** and **PC (Windows & macOS)**.

- **Default Theme:** **Cobalt Bento** (deep navy & frost cyan), with a 1-tap switcher for **Obsidian**, **Jade Rail**, and **Ivory Light**.
- **Trusted Data:** Live Set 19 meta comps & item stats via **MetaTFT** + all 94 official champion portraits, 63 item icons, and 50 trait emblems via **Riot Data Dragon (`16.24.1`)**.
- **Key Features:** Live comp & pivot suggestions, 1-tap **Slam Now** recipes, `4×7` Hex positioning board with owned-unit glow, `Buy / Upgrade` shop highlights, 1-tap 94-character portrait board builder, compact drop-down **Comps Tier List**, and **Match History** with automatic stage recording & post-match **"How to Improve"** coaching summaries.

---

## Install on Android (Floating Overlay + 1-Tap Live Scan)

Download **`HEXVEIL-1.0.0-Android-Overlay.apk`** from **[GitHub Releases](https://github.com/chinguanhee-collab/TFT/releases)** and open it on your Android phone (Android 8–15).

1. Tap **▶ Launch Overlay** and allow **Display over other apps** so HEXVEIL floats over fullscreen Mobile TFT.
2. Tap **◎ Arm Live Scan** once to allow Android screen capture (`MediaProjection` — local pixel matching only, zero memory reading).
3. Tap **Open Mobile TFT** — drag the floating **HEXVEIL** bubble anywhere, tap to expand the Cobalt Bento HUD beside your board, and tap **Scan** anytime to auto-read your Mobile TFT shop & items.

---

## Install on iPhone / iPad or Mobile Browser (PWA)

Open the live hosted app: **https://chinguanhee-collab.github.io/TFT/**

- **iPhone / iPad (Safari):** Open the link → tap **Share** → **Add to Home Screen** → **Add**. (iOS restricts third-party apps from drawing over fullscreen games, so use Screenshot Scan or quick app-switch.)
- **Android (Chrome, no APK):** Open the link → tap **Install App** (or menu `⋮` → **Add to Home Screen**).

---

## Install on Your PC (Windows & macOS)

Download the pre-built desktop overlay installer directly from **[GitHub Releases](https://github.com/chinguanhee-collab/TFT/releases)**:

- **Windows:** Download `HEXVEIL-1.0.0-Win-Setup.exe` (installer) or `HEXVEIL-1.0.0-Win-Portable.exe` (no install needed).
- **macOS:** Download `HEXVEIL-1.0.0-Mac-arm64.dmg` (Apple Silicon) or `HEXVEIL-1.0.0-Mac-x64.dmg` (Intel).

### How to Use Over PC TFT
1. Set Teamfight Tactics Video Mode to **Borderless** (so transparent overlays float cleanly above the game).
2. Open **HEXVEIL** — it launches in the Companion window first (never blocking your desktop) and automatically floats the transparent overlay when a TFT match starts, or click **Launch Overlay** (`Ctrl+Shift+O`) anytime.
3. **Smart Hover Click-Through:** Empty transparent space passes 100% of clicks straight through to TFT; hover any HEXVEIL HUD panel to interact, or press `Ctrl+Shift+L` to hard-lock click-through during rolldowns. The bottom **Shop** bar stays collapsed by default so your PC TFT shop cards remain unobstructed.
4. Click **Detect** (`Ctrl+Shift+S`) to pick your TFT window/monitor and start live screen scanning (local portrait matching only, 100% Vanguard-safe). Right-click the **HEXVEIL** tray icon anytime to toggle or quit cleanly.

### In-Game PC Overlay Hotkeys
- `Ctrl + Shift + O` (`Cmd + Shift + O` on Mac) — Show / hide transparent overlay
- `Ctrl + Shift + L` — Toggle click-through hard lock over borderless fullscreen TFT
- `Ctrl + Shift + S` — Trigger live PC window / screenshot board scan

---

## Run Locally (Developers)

```bash
npm install
npm run dev            # Web & Mobile preview
npm run electron:dev   # Desktop transparent overlay
npm run android:sync   # Build web bundle into android/app/src/main/assets/web
npm run sync:data      # Refresh Set 19 data from MetaTFT & Riot Data Dragon
npm test               # Run Vitest suite
```

To build the Android Overlay APK locally (requires JDK 21 + Android SDK 35):

```bash
npm run android:sync
cd android && ./gradlew assembleRelease
# Output: android/app/build/outputs/apk/release/app-release.apk
```


---

*Not endorsed by Riot Games. League of Legends and Teamfight Tactics are trademarks or registered trademarks of Riot Games, Inc.*
