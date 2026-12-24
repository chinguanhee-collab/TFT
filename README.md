# HEXVEIL — TFT Set 19 Overlay & Mobile Companion

**HEXVEIL** is a clean, picture-first **Teamfight Tactics (Set 19 · Patch 19.2b)** companion and live in-game overlay built for both **Phone (iOS & Android)** and **PC (Windows & macOS)**.

- **Default Theme:** **Cobalt Bento** (deep navy & frost cyan), with a 1-tap switcher for **Obsidian**, **Jade Rail**, and **Ivory Light**.
- **Trusted Data:** Live Set 19 meta comps & item stats via **MetaTFT** + all 94 official champion portraits, 63 item icons, and 50 trait emblems via **Riot Data Dragon (`16.24.1`)**.
- **Key Features:** Live comp & pivot suggestions, 1-tap **Slam Now** recipes, `4×7` Hex positioning board with owned-unit glow, `Buy / Upgrade` shop highlights, 1-tap 94-character portrait board builder, compact drop-down **Comps Tier List**, and **Match History** with automatic stage recording & post-match **"How to Improve"** coaching summaries.

---

## Install on Your Phone (iOS & Android)

Open the live hosted app: **https://chinguanhee-collab.github.io/TFT/**

- **iPhone / iPad (Safari):** Open the link → tap the **Share** button → **Add to Home Screen** → **Add**.
- **Android (Chrome):** Open the link → tap **Install App** (or menu `⋮` → **Add to Home Screen**). Float HEXVEIL over Mobile TFT using Android Pop-up View or Split-Screen.

---

## Install on Your PC (Windows & macOS)

Download the pre-built desktop overlay installer directly from **[GitHub Releases](https://github.com/chinguanhee-collab/TFT/releases)**:

- **Windows:** Download `HEXVEIL-1.0.0-Win-Setup.exe` (installer) or `HEXVEIL-1.0.0-Win-Portable.exe` (no install needed).
- **macOS:** Download `HEXVEIL-1.0.0-Mac-arm64.dmg` (Apple Silicon) or `HEXVEIL-1.0.0-Mac-x64.dmg` (Intel).

### In-Game PC Overlay Hotkeys
- `Ctrl + Shift + O` (`Cmd + Shift + O` on Mac) — Show / hide transparent overlay
- `Ctrl + Shift + L` — Toggle click-through lock over borderless fullscreen TFT
- `Ctrl + Shift + S` — Trigger live screen / screenshot board scan

---

## Run Locally (Developers)

```bash
npm install
npm run dev            # Web & Mobile preview
npm run electron:dev   # Desktop transparent overlay
npm run sync:data      # Refresh Set 19 data from MetaTFT & Riot Data Dragon
npm test               # Run Vitest suite
```

---

*Not endorsed by Riot Games. League of Legends and Teamfight Tactics are trademarks or registered trademarks of Riot Games, Inc.*
