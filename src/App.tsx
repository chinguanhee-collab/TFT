import { useState, useMemo, useEffect, useCallback, useRef, useId } from 'react';
import {
  Layers,
  Trophy,
  History,
  Hammer,
  Sparkles,
  Lock,
  ScanEye,
  Database,
  Palette,
  Check,
} from 'lucide-react';
import type {
  LiveGameState,
  MatchRecord,
  MatchRoundSnapshot,
  ScanDetectionResult,
  SetSnapshot,
} from './types/tft';
import { MATCH_SCENARIOS } from './data/set19-rules';
import { fetchLiveSet19Data, getBundledSnapshot } from './services/tftDataService';
import { evaluateSituation } from './engine/advisorEngine';
import { scanGameFrame } from './engine/visionScanner';
import { upsertRoundSnapshot } from './engine/matchAnalyzer';
import { loadMatchHistory, saveMatchHistory } from './services/matchHistoryService';
import { LiveOverlayHud } from './components/LiveOverlayHud';
import { LiveCompanionV6 } from './components/LiveCompanionV6';
import { CompsTierList } from './components/CompsTierList';
import { MatchHistoryPanel } from './components/MatchHistoryPanel';
import { ItemMatrix } from './components/ItemMatrix';
import { AugmentsPanel } from './components/AugmentsPanel';
import { UnlocksPanel } from './components/UnlocksPanel';
import { LiveScannerModal } from './components/LiveScannerModal';
import { DataSourcesModal } from './components/DataSourcesModal';
import { PostMatchSummaryModal } from './components/PostMatchSummaryModal';

type TabId = 'comps' | 'overlay' | 'items' | 'augments' | 'history' | 'unlocks';
type DesignPreset = 'obsidian' | 'blitz' | 'metatft';

const DESIGN_STORAGE_KEY = 'hexveil_design_preset_v2';

interface DesignOption {
  id: DesignPreset;
  label: string;
  layoutHint: string;
  swatchBg: string;
  swatchAccent: string;
  themeColor: string;
}

const DESIGN_OPTIONS: DesignOption[] = [
  {
    id: 'obsidian',
    label: 'Obsidian Pro',
    layoutHint: 'Purple · Top Nav',
    swatchBg: '#07060d',
    swatchAccent: '#a78bfa',
    themeColor: '#07060d',
  },
  {
    id: 'blitz',
    label: 'Blitz Rail',
    layoutHint: 'Crimson · Left Rail',
    swatchBg: '#0a0d13',
    swatchAccent: '#ef4444',
    themeColor: '#0a0d13',
  },
  {
    id: 'metatft',
    label: 'MetaTFT Stream',
    layoutHint: 'Teal · Hairline',
    swatchBg: '#090c10',
    swatchAccent: '#14b8a6',
    themeColor: '#090c10',
  },
];

function isValidDesign(val: string | null): val is DesignPreset {
  return val === 'obsidian' || val === 'blitz' || val === 'metatft';
}

function loadSavedDesign(): DesignPreset {
  try {
    const saved = window.localStorage.getItem(DESIGN_STORAGE_KEY);
    if (isValidDesign(saved)) return saved;
  } catch {
    // Ignore storage access errors in restricted privacy contexts
  }
  return 'obsidian';
}

export default function App() {
  const isElectronOverlay = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'overlay';
  }, []);

  const [tab, setTab] = useState<TabId>(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    return mode === 'overlay' || mode === 'mobile-overlay' ? 'overlay' : 'comps';
  });
  const [design, setDesign] = useState<DesignPreset>(() => loadSavedDesign());
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themePickerRef = useRef<HTMLDivElement | null>(null);
  const themeMenuId = useId();

  const [snapshot, setSnapshot] = useState<SetSnapshot>(() => getBundledSnapshot());
  const [syncing, setSyncing] = useState(false);
  const [syncLabel, setSyncLabel] = useState('MetaTFT Live');

  const [gameState, setGameState] = useState<LiveGameState>(() => ({
    ...MATCH_SCENARIOS[0].state,
    lastScanAt: new Date().toISOString(),
  }));

  const [matches, setMatches] = useState<MatchRecord[]>(() =>
    loadMatchHistory(getBundledSnapshot())
  );
  const [recordedRounds, setRecordedRounds] = useState<MatchRoundSnapshot[]>(() => {
    const initSnap = getBundledSnapshot();
    const initState = MATCH_SCENARIOS[0].state;
    const initAdvice = evaluateSituation(initState, initSnap);
    return upsertRoundSnapshot([], initState, initAdvice);
  });

  const [scannerOpen, setScannerOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [postMatchOpen, setPostMatchOpen] = useState(false);
  const [postMatchAuto, setPostMatchAuto] = useState(false);
  const [scanToast, setScanToast] = useState<string | null>(null);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const isElectronDesktop = useMemo(() => Boolean((window as any).hexveilDesktop), []);
  const [pcOverlayStatus, setPcOverlayStatus] = useState<{ visible: boolean; hardLocked: boolean }>({
    visible: false,
    hardLocked: false,
  });
  const isAndroidOverlay = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'mobile-overlay' || Boolean((window as any).hexveilAndroid);
  }, []);

  const activeDesign = useMemo(
    () => DESIGN_OPTIONS.find((opt) => opt.id === design) ?? DESIGN_OPTIONS[0],
    [design]
  );

  // Reset scroll position when switching primary pages so new page Hero is immediately visible
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [tab]);

  // Sync design preset to document root (so body & top-layer <dialog> inherit theme) + localStorage
  useEffect(() => {
    document.documentElement.dataset.design = design;
    try {
      window.localStorage.setItem(DESIGN_STORAGE_KEY, design);
    } catch {
      // Ignore storage write errors
    }
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.content = activeDesign.themeColor;
    }
  }, [design, activeDesign.themeColor]);

  // Keep selected theme synchronized across open tabs / Electron companion & overlay windows
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === DESIGN_STORAGE_KEY && isValidDesign(e.newValue)) {
        setDesign(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Light-dismiss theme selector on outside click or Escape key
  useEffect(() => {
    if (!themeMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (themePickerRef.current && !themePickerRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [themeMenuOpen]);

  // Add transparent overlay class when running in Electron overlay window
  useEffect(() => {
    if (isElectronOverlay) {
      document.body.classList.add('electron-overlay');
    }
    return () => {
      document.body.classList.remove('electron-overlay');
    };
  }, [isElectronOverlay]);

  // Smart dynamic click-through in Electron PC Overlay:
  // Empty transparent pixels pass clicks directly to TFT; hovering any HUD panel or open modal makes it interactive.
  useEffect(() => {
    if (!isElectronOverlay) return;
    const bridge = (window as any).hexveilDesktop;
    if (!bridge?.setClickThrough) return;

    const modalOpen = scannerOpen || sourcesOpen || postMatchOpen;
    if (modalOpen) {
      bridge.setClickThrough(false);
      return;
    }

    let lastPassthrough: boolean | null = null;
    const applyPassthrough = (passthrough: boolean) => {
      if (lastPassthrough !== passthrough) {
        lastPassthrough = passthrough;
        bridge.setClickThrough(passthrough);
      }
    };

    applyPassthrough(true);

    const onPointerMove = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const overInteractive = Boolean(
        target?.closest('.hv-hud-panel, .hv-dialog, .hv-scan-toast, .hv-pc-overlay-dock')
      );
      applyPassthrough(!overInteractive);
    };
    const onWindowLeave = () => applyPassthrough(true);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onWindowLeave);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onWindowLeave);
    };
  }, [isElectronOverlay, scannerOpen, sourcesOpen, postMatchOpen]);

  // Wrapped state updater that continuously collects stage telemetry and syncs across Electron windows
  const handleUpdateGameState = useCallback(
    (updater: (prev: LiveGameState) => LiveGameState, broadcastToDesktop = true) => {
      setGameState((prev) => {
        const next = updater(prev);
        const nextAdvice = evaluateSituation(next, snapshot);
        setRecordedRounds((prevRounds) => upsertRoundSnapshot(prevRounds, next, nextAdvice));
        if (broadcastToDesktop) {
          try {
            (window as any).hexveilDesktop?.syncGameState?.(JSON.stringify(next));
          } catch {
            // Ignore serialization/IPC errors
          }
        }
        return next;
      });
    },
    [snapshot]
  );

  const handleSyncLive = useCallback(async () => {
    setSyncing(true);
    try {
      const fresh = await fetchLiveSet19Data();
      setSnapshot(fresh);
      setSyncLabel('MetaTFT Live');
    } catch {
      setSyncLabel('Cached 19.2b');
    } finally {
      setSyncing(false);
    }
  }, []);

  // Silent background refresh on startup
  useEffect(() => {
    let cancelled = false;
    fetchLiveSet19Data()
      .then((fresh) => {
        if (!cancelled) {
          setSnapshot(fresh);
          setSyncLabel('MetaTFT Live');
        }
      })
      .catch(() => {
        if (!cancelled) setSyncLabel('Cached 19.2b');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleApplyScan = useCallback(
    (res: ScanDetectionResult, source: 'screen-vision' | 'screenshot') => {
      handleUpdateGameState((prev) => ({
        ...prev,
        detectionSource: source,
        lastScanAt: new Date().toISOString(),
        stage: res.stageGuess ?? prev.stage,
        shop: res.detectedShop.some(Boolean) ? res.detectedShop : prev.shop,
        components: res.detectedComponents.length > 0 ? res.detectedComponents : prev.components,
        units: res.detectedUnits.length > 0 ? res.detectedUnits : prev.units,
      }));
    },
    [handleUpdateGameState]
  );

  // Periodic live frame CV scan when window capture stream is active
  useEffect(() => {
    if (!activeStream) return;
    const video = document.createElement('video');
    video.srcObject = activeStream;
    video.muted = true;
    video.play().catch(() => {});
    hiddenVideoRef.current = video;

    const timer = window.setInterval(async () => {
      if (video.readyState >= 2) {
        const result = await scanGameFrame(video, snapshot, isElectronDesktop ? 'pc' : 'auto');
        if (result.confidence >= 80) {
          handleApplyScan(result, 'screen-vision');
        }
      }
    }, 1400);

    const onEnded = () => setActiveStream(null);
    activeStream.getVideoTracks()[0]?.addEventListener('ended', onEnded);

    return () => {
      window.clearInterval(timer);
      activeStream.getVideoTracks()[0]?.removeEventListener('ended', onEnded);
      video.srcObject = null;
    };
  }, [activeStream, snapshot, handleApplyScan, isElectronDesktop]);

  // Listen to Electron desktop bridge events (hotkeys + LCU game state + cross-window sync + auto match-end)
  useEffect(() => {
    const bridge = (window as any).hexveilDesktop;
    if (!bridge) return;

    bridge.getOverlayStatus?.().then((status: { visible: boolean; hardLocked: boolean }) => {
      if (status) setPcOverlayStatus(status);
    }).catch(() => {});

    const unsubOverlayStatus = bridge.onOverlayStatus?.(
      (status: { visible: boolean; hardLocked: boolean }) => {
        setPcOverlayStatus(status);
      }
    );
    const unsubStateSync = bridge.onGameStateSynced?.((stateJson: string) => {
      try {
        const parsed = JSON.parse(stateJson) as LiveGameState;
        if (parsed && Array.isArray(parsed.units) && Array.isArray(parsed.shop)) {
          handleUpdateGameState(() => parsed, false);
        }
      } catch {
        // Ignore malformed sync payloads
      }
    });
    const unsubDesignSync = bridge.onDesignSynced?.((syncedDesign: string) => {
      if (isValidDesign(syncedDesign)) {
        setDesign(syncedDesign);
      }
    });
    const unsubStatus = bridge.onGameStatus?.((payload: { stage?: string; inGame?: boolean }) => {
      if (payload?.stage) {
        handleUpdateGameState(
          (prev) => ({
            ...prev,
            stage: payload.stage ?? prev.stage,
            detectionSource: 'lcu+vision',
          }),
          false
        );
      }
    });
    const unsubScan = bridge.onTriggerScan?.(() => {
      setScannerOpen(true);
    });
    const unsubMatchEnd = bridge.onMatchEnded?.(() => {
      setPostMatchAuto(true);
      setPostMatchOpen(true);
    });
    return () => {
      unsubOverlayStatus?.();
      unsubStateSync?.();
      unsubDesignSync?.();
      unsubStatus?.();
      unsubScan?.();
      unsubMatchEnd?.();
    };
  }, [handleUpdateGameState]);

  // Listen for native Android floating overlay live screen captures (MediaProjection JPEG data URL)
  useEffect(() => {
    let toastTimer: number | null = null;
    const showToast = (msg: string) => {
      setScanToast(msg);
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => setScanToast(null), 3200);
    };

    const win = window as unknown as {
      hexveilMobileReceiveFrame?: (dataUrl: string) => Promise<void>;
      hexveilMobileStatus?: (msg: string) => void;
    };

    win.hexveilMobileStatus = (msg: string) => {
      showToast(msg);
    };

    win.hexveilMobileReceiveFrame = async (dataUrl: string) => {
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Frame decode failed'));
          img.src = dataUrl;
        });
        const res = await scanGameFrame(img, snapshot, 'mobile');
        handleApplyScan(res, 'screen-vision');
        const shopHits = res.detectedShop.filter(Boolean).length;
        showToast(
          `Scanned Mobile TFT (${res.durationMs}ms) · ${shopHits} shop · ${res.detectedComponents.length} items`
        );
      } catch {
        showToast('Mobile scan could not decode screen frame.');
      }
    };

    return () => {
      if (toastTimer) window.clearTimeout(toastTimer);
      delete win.hexveilMobileReceiveFrame;
      delete win.hexveilMobileStatus;
    };
  }, [snapshot, handleApplyScan]);

  const handleOpenScanner = useCallback(() => {
    const bridge = (window as any).hexveilAndroid as
      | {
          requestScreenScan?: () => void;
          hasScreenCapturePermission?: () => boolean;
        }
      | undefined;
    if (bridge?.hasScreenCapturePermission?.()) {
      bridge.requestScreenScan?.();
      return;
    }
    setScannerOpen(true);
  }, []);

  const handleStopStream = useCallback(() => {
    activeStream?.getTracks().forEach((t) => t.stop());
    setActiveStream(null);
  }, [activeStream]);

  const advice = useMemo(() => evaluateSituation(gameState, snapshot), [gameState, snapshot]);

  const handlePinComp = (compId: string | null) => {
    handleUpdateGameState((prev) => ({ ...prev, pinnedCompId: compId }));
  };

  const handleOpenInOverlay = (compId: string) => {
    handleUpdateGameState((prev) => ({ ...prev, pinnedCompId: compId }));
    setTab('overlay');
  };

  const handleSaveMatch = (record: MatchRecord, goToHistory: boolean) => {
    setMatches((prev) => {
      const next = [record, ...prev];
      saveMatchHistory(next);
      return next;
    });
    setPostMatchOpen(false);
    setPostMatchAuto(false);
    // Start fresh round collector for next match
    setRecordedRounds(upsertRoundSnapshot([], gameState, advice));
    if (goToHistory) {
      setTab('history');
    }
  };

  const handleDeleteMatch = (matchId: string) => {
    setMatches((prev) => {
      const next = prev.filter((m) => m.id !== matchId);
      saveMatchHistory(next);
      return next;
    });
  };

  const handleLoadMatchInOverlay = (match: MatchRecord) => {
    handleUpdateGameState((prev) => ({
      ...prev,
      stage: match.finalStage,
      level: match.finalLevel,
      gold: match.finalGold,
      hp: Math.max(1, match.finalHp),
      pinnedCompId: match.compId,
      units: match.units.map((u) => ({ ...u, items: [...u.items] })),
      components: [...match.looseComponents],
      augments: [...match.augments],
      detectionSource: 'manual',
    }));
    setTab('overlay');
  };

  const navItems: { id: TabId; label: string; shortLabel: string; icon: typeof Layers }[] = [
    { id: 'comps', label: 'Tier List', shortLabel: 'Tier', icon: Trophy },
    { id: 'overlay', label: 'Live Match', shortLabel: 'Live', icon: Layers },
    { id: 'items', label: 'Items', shortLabel: 'Items', icon: Hammer },
    { id: 'augments', label: 'Augments', shortLabel: 'Augs', icon: Sparkles },
    { id: 'history', label: 'Matches', shortLabel: 'Log', icon: History },
  ];

  // Transparent PC In-Game Overlay window keeps the proven compact HUD shell
  if (isElectronOverlay) {
    return (
      <div className="hv-app is-overlay" data-design={design}>
        <main className="hv-main overlay-stage">
          <LiveOverlayHud
            snapshot={snapshot}
            gameState={gameState}
            advice={advice}
            onUpdateState={handleUpdateGameState}
            onOpenScanner={handleOpenScanner}
            onFinishMatch={() => {
              setPostMatchAuto(false);
              setPostMatchOpen(true);
            }}
            recordedStagesCount={recordedRounds.length}
            activeStream={activeStream}
            onStopStream={handleStopStream}
            isElectronOverlay
            overlayHardLocked={pcOverlayStatus.hardLocked}
          />
        </main>
        <LiveScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          snapshot={snapshot}
          onStartLiveStream={(stream) => setActiveStream(stream)}
          onApplyScanResult={handleApplyScan}
        />
        <DataSourcesModal
          open={sourcesOpen}
          onClose={() => setSourcesOpen(false)}
          snapshot={snapshot}
          syncing={syncing}
          onSyncNow={handleSyncLive}
        />
        <PostMatchSummaryModal
          open={postMatchOpen}
          onClose={() => setPostMatchOpen(false)}
          snapshot={snapshot}
          gameState={gameState}
          advice={advice}
          recordedRounds={recordedRounds}
          autoTriggered={postMatchAuto}
          onSaveMatch={handleSaveMatch}
        />
        {scanToast && (
          <div className="hv-scan-toast mono" role="status" aria-live="polite">
            {scanToast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`v6-shell ${isAndroidOverlay ? 'is-mobile-overlay' : ''}`}
      data-design={design}
    >
      <div className="v6-shell-body">
        {/* Blitz Rail Left Esports Dock (shown when design === 'blitz' on desktop) */}
        <aside className="v6-blitz-rail" aria-label="Blitz esports navigation">
          <div className="v6-rail-brand">
            <img src="./hexveil-logo.jpg" alt="HEXVEIL" />
            <span className="v6-num" style={{ fontSize: 9.5, color: 'var(--v6-accent)', fontWeight: 700 }}>
              {snapshot.patch}
            </span>
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="v6-rail-btn"
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => setTab(item.id)}
              >
                <Icon size={16} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </aside>

        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
          <header className="v6-topbar">
            <div className="v6-row" style={{ gap: 14, flexWrap: 'nowrap', minWidth: 0 }}>
              <div className="v6-brand">
                <img src="./hexveil-logo.jpg" alt="HEXVEIL emblem" />
                <span>HEXVEIL</span>
                <span className="v6-patch">{snapshot.patch}</span>
              </div>

              <nav className="v6-nav-links" aria-label="Main navigation">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="v6-nav-btn"
                    aria-current={tab === item.id ? 'page' : undefined}
                    onClick={() => setTab(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>

            <div className="v6-actions">
              <button
                type="button"
                className="v6-btn v6-hide-mobile"
                onClick={() => setTab(tab === 'unlocks' ? 'comps' : 'unlocks')}
                aria-pressed={tab === 'unlocks'}
                title="Set 19 Unlockable Champions"
              >
                <Lock size={13} />
                <span className="hv-theme-label">Unlocks</span>
              </button>

              <div className="hv-theme-picker" ref={themePickerRef}>
                <button
                  type="button"
                  className="v6-btn"
                  onClick={() => setThemeMenuOpen((prev) => !prev)}
                  aria-expanded={themeMenuOpen}
                  aria-controls={themeMenuId}
                  title={`Theme: ${activeDesign.label}`}
                >
                  <Palette size={13} />
                  <span className="hv-theme-label">{activeDesign.label}</span>
                  <span
                    className="hv-theme-dot"
                    style={{ background: activeDesign.swatchAccent }}
                    aria-hidden="true"
                  />
                </button>

                {themeMenuOpen && (
                  <div
                    id={themeMenuId}
                    className="hv-theme-menu"
                    role="group"
                    aria-label="Theme and layout presets"
                  >
                    <div className="hv-theme-menu-head">Theme &amp; Layout</div>
                    {DESIGN_OPTIONS.map((opt) => {
                      const selected = opt.id === design;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`hv-theme-option ${selected ? 'active' : ''}`}
                          aria-pressed={selected}
                          onClick={() => {
                            setDesign(opt.id);
                            (window as any).hexveilDesktop?.syncDesign?.(opt.id);
                            setThemeMenuOpen(false);
                          }}
                        >
                          <span
                            className="hv-theme-swatch"
                            style={{ background: opt.swatchBg }}
                            aria-hidden="true"
                          >
                            <span
                              className="hv-theme-swatch-accent"
                              style={{ background: opt.swatchAccent }}
                            />
                          </span>
                          <span className="hv-theme-opt-text">
                            <span className="hv-theme-opt-name">{opt.label}</span>
                            <span className="hv-theme-opt-hint">{opt.layoutHint}</span>
                          </span>
                          {selected && <Check size={13} className="hv-theme-check" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {isElectronDesktop && (
                <button
                  type="button"
                  className={`v6-btn ${pcOverlayStatus.visible ? 'v6-btn-primary' : ''}`}
                  onClick={() => (window as any).hexveilDesktop?.toggleOverlay?.()}
                  title="Show or Hide Transparent PC In-Game Overlay (Ctrl+Shift+O)"
                >
                  <span className={`hv-sync-dot ${pcOverlayStatus.visible ? '' : 'off'}`} />
                  <span>{pcOverlayStatus.visible ? 'Overlay ON' : 'PC Overlay'}</span>
                </button>
              )}

              <button
                type="button"
                className="v6-btn v6-btn-primary"
                onClick={handleOpenScanner}
                title={isAndroidOverlay ? 'Scan Mobile TFT Screen' : 'Attach TFT Game Window or Scan Screenshot'}
              >
                <ScanEye size={13} />
                <span>{isAndroidOverlay ? 'Scan' : 'Detect'}</span>
              </button>

              <button
                type="button"
                className="v6-icon-btn v6-hide-mobile"
                onClick={() => setSourcesOpen(true)}
                title={`Data Sources (${syncLabel})`}
                aria-label={`Data Sources: ${syncLabel}`}
              >
                <Database size={14} style={{ color: 'var(--v6-muted)' }} />
              </button>
            </div>
          </header>

          <main className="v6-main">
            {tab === 'comps' && (
              <CompsTierList
                snapshot={snapshot}
                gameState={gameState}
                design={design}
                onPinComp={handlePinComp}
                onOpenInOverlay={handleOpenInOverlay}
              />
            )}

            {tab === 'overlay' && (
              <LiveCompanionV6
                snapshot={snapshot}
                gameState={gameState}
                advice={advice}
                onUpdateState={handleUpdateGameState}
                onOpenScanner={handleOpenScanner}
                onFinishMatch={() => {
                  setPostMatchAuto(false);
                  setPostMatchOpen(true);
                }}
                onSwitchToComps={() => setTab('comps')}
                onPinComp={(compId) => handlePinComp(compId)}
                recordedStagesCount={recordedRounds.length}
              />
            )}

            {tab === 'items' && (
              <ItemMatrix
                snapshot={snapshot}
                gameState={gameState}
                onOpenComp={handleOpenInOverlay}
              />
            )}

            {tab === 'augments' && (
              <AugmentsPanel snapshot={snapshot} onOpenComp={handleOpenInOverlay} />
            )}

            {tab === 'history' && (
              <MatchHistoryPanel
                snapshot={snapshot}
                matches={matches}
                recordedStagesCount={recordedRounds.length}
                onLogCurrentMatch={() => {
                  setPostMatchAuto(false);
                  setPostMatchOpen(true);
                }}
                onLoadMatchInOverlay={handleLoadMatchInOverlay}
                onDeleteMatch={handleDeleteMatch}
              />
            )}

            {tab === 'unlocks' && (
              <div style={{ padding: '20px 28px' }}>
                <UnlocksPanel snapshot={snapshot} />
              </div>
            )}
          </main>

          <footer className="v6-footer">
            <span>
              HEXVEIL · Set {snapshot.setNumber} ({snapshot.patch}) · MetaTFT &amp; Riot Data Dragon ({snapshot.ddragonVersion})
            </span>
            <span>
              Not endorsed by Riot Games. League of Legends &amp; Teamfight Tactics are trademarks of Riot Games, Inc.
            </span>
          </footer>
        </div>
      </div>

      <nav className="v6-mobile-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="v6-mobile-btn"
              aria-current={tab === item.id ? 'page' : undefined}
              onClick={() => setTab(item.id)}
            >
              <Icon size={17} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <LiveScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        snapshot={snapshot}
        onStartLiveStream={(stream) => {
          setActiveStream(stream);
          setTab('overlay');
        }}
        onApplyScanResult={handleApplyScan}
      />

      <DataSourcesModal
        open={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
        snapshot={snapshot}
        syncing={syncing}
        onSyncNow={handleSyncLive}
      />

      <PostMatchSummaryModal
        open={postMatchOpen}
        onClose={() => setPostMatchOpen(false)}
        snapshot={snapshot}
        gameState={gameState}
        advice={advice}
        recordedRounds={recordedRounds}
        autoTriggered={postMatchAuto}
        onSaveMatch={handleSaveMatch}
      />

      {scanToast && (
        <div className="hv-scan-toast mono" role="status" aria-live="polite">
          {scanToast}
        </div>
      )}
    </div>
  );
}
