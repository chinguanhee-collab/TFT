<p align="center">
  <img src="public/hexveil-logo.jpg" alt="HEXVEIL Logo" width="120" style="border-radius: 20px;" />
</p>

<h1 align="center">HEXVEIL</h1>

<p align="center">
  <strong>Obsidian-Amethyst In-Game Overlay & Real-Time Situational Coach for Teamfight Tactics (Set 19: Prismatic Tour)</strong>
</p>

---

## What HEXVEIL Does

- **Transparent Always-On-Top Game Overlay (Electron):** Frameless obsidian glass HUD hovering directly over borderless TFT with click-through lock (`Ctrl+Shift+L`), opacity slider, compact mode, and global hotkeys.
- **Live Detection (100% Vanguard-Safe):**
  - **Riot LCU & Local Live Client Bridge** (`127.0.0.1:2999`) detects match start/end and estimates stage — strictly read-only, zero memory reading.
  - **On-Device Canvas Vision Scanner** captures the TFT window (`desktopCapturer` / browser `getDisplayMedia`) or dropped 16:9 screenshots and matches shop cards, cost borders, and item bench components against Data Dragon icon signatures.
- **Situational TFT Brain:**
  - **Comp Fit %:** Scores all Set 19 meta comps against your current board, star levels, slammed items, components, HP, and stage.
  - **Slam Now & Carousel Priority:** Computes optimal BIS item crafts from your loose components and shows who should hold them.
  - **Live Shop Markers:** Highlights shop cards with `UPGRADE`, `BUY`, `UNLOCK`, and `PIVOT` signals.
  - **Econ & Tempo Callout:** Single-line leveling/rolling guidance + Patch 19.2b shop odds for your exact level.
  - **Interactive 4×7 Hex Board:** Visual positioning grid with emerald glow on owned units and 3★ targets.
- **Academy Hub:** S/A/B/C Meta Comps, interactive Set 19 Component & Emblem Forge, Riot-compliant qualitative Augment Tiers (S–D only), and all 32 Set 19 Unlockable Champion rules.

## Trusted Data Sources

| Source | Role in HEXVEIL |
| --- | --- |
| **MetaTFT Public API** (`api-hc.metatft.com`) | Live ranked Patch 19.2b meta comps (3M+ games), BIS carry builds, item placement stats, and Riot-compliant qualitative Augment Tiers |
| **Riot Games Data Dragon** (`ddragon.leagueoflegends.com`) | Official Patch `16.24.1` Set 19 champions (94), items (170), traits (50), augments (346), and HD PNG icons |
| **CommunityDragon** (`raw.communitydragon.org`) | Unpacked client game data reference |
| **TFTAcademy** (`tftacademy.com`) | Pro-curated meta & tempo domain reference (no public API) |

## Quick Start

```bash
npm install
```

### Run as Web Preview (with Browser Window Capture & Live Simulator)

```bash
npm run dev
```

### Run as Desktop In-Game Overlay (Windows / macOS / Linux)

```bash
npm run electron:dev
```

| Hotkey | Action |
| --- | --- |
| `Ctrl+Shift+O` (`Cmd+Shift+O`) | Show / Hide transparent game overlay |
| `Ctrl+Shift+L` (`Cmd+Shift+L`) | Toggle Click-Through Lock (pass clicks into TFT) |
| `Ctrl+Shift+S` (`Cmd+Shift+S`) | Trigger instant screen scan |

### Refresh Live MetaTFT + Data Dragon Snapshot

```bash
npm run sync:data
```

### Run Tests & Production Builds

```bash
npm test
npm run electron:build
npm run lint
```

---

*HEXVEIL isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, League of Legends, and Teamfight Tactics are trademarks or registered trademarks of Riot Games, Inc.*
