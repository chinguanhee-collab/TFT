import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Layers,
  Trophy,
  Hammer,
  Sparkles,
  Lock,
  ScanEye,
  Database,
} from 'lucide-react';
import type { LiveGameState, ScanDetectionResult, SetSnapshot } from './types/tft';
import { MATCH_SCENARIOS } from './data/set19-rules';
import { fetchLiveSet19Data, getBundledSnapshot } from './services/tftDataService';
import { evaluateSituation } from './engine/advisorEngine';
import { scanGameFrame } from './engine/visionScanner';
import { LiveOverlayHud } from './components/LiveOverlayHud';
import { CompsTierList } from './components/CompsTierList';
import { ItemMatrix } from './components/ItemMatrix';
import { AugmentsPanel } from './components/AugmentsPanel';
import { UnlocksPanel } from './components/UnlocksPanel';
import { LiveScannerModal } from './components/LiveScannerModal';
import { DataSourcesModal } from './components/DataSourcesModal';

type TabId = 'overlay' | 'comps' | 'items' | 'augments' | 'unlocks';

export default function App() {
  const isElectronOverlay = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'overlay';
  }, []);

  const [tab, setTab] = useState<TabId>('overlay');
  const [snapshot, setSnapshot] = useState<SetSnapshot>(() => getBundledSnapshot());
  const [syncing, setSyncing] = useState(false);
  const [syncLabel, setSyncLabel] = useState('MetaTFT Live');

  const [gameState, setGameState] = useState<LiveGameState>(() => ({
    ...MATCH_SCENARIOS[0].state,
    lastScanAt: new Date().toISOString(),
  }));

  const [scannerOpen, setScannerOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);

  // Add transparent overlay class when running in Electron overlay window
  useEffect(() => {
    if (isElectronOverlay) {
      document.body.classList.add('electron-overlay');
    }
    return () => {
      document.body.classList.remove('electron-overlay');
    };
  }, [isElectronOverlay]);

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
      setGameState((prev) => ({
        ...prev,
        detectionSource: source,
        lastScanAt: new Date().toISOString(),
        shop: res.detectedShop.some(Boolean) ? res.detectedShop : prev.shop,
        components: res.detectedComponents.length > 0 ? res.detectedComponents : prev.components,
        units: res.detectedUnits.length > 0 ? res.detectedUnits : prev.units,
      }));
    },
    []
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
        const result = await scanGameFrame(video, snapshot);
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
  }, [activeStream, snapshot, handleApplyScan]);

  // Listen to Electron desktop bridge events (hotkeys + LCU game state)
  useEffect(() => {
    const bridge = (window as any).hexveilDesktop;
    if (!bridge) return;
    const unsubStatus = bridge.onGameStatus?.((payload: { stage?: string; inGame?: boolean }) => {
      if (payload?.stage) {
        setGameState((prev) => ({
          ...prev,
          stage: payload.stage ?? prev.stage,
          detectionSource: 'lcu+vision',
        }));
      }
    });
    const unsubScan = bridge.onTriggerScan?.(() => {
      setScannerOpen(true);
    });
    return () => {
      unsubStatus?.();
      unsubScan?.();
    };
  }, []);

  const handleStopStream = useCallback(() => {
    activeStream?.getTracks().forEach((t) => t.stop());
    setActiveStream(null);
  }, [activeStream]);

  const advice = useMemo(() => evaluateSituation(gameState, snapshot), [gameState, snapshot]);

  const handlePinComp = (compId: string | null) => {
    setGameState((prev) => ({ ...prev, pinnedCompId: compId }));
  };

  const handleOpenInOverlay = (compId: string) => {
    setGameState((prev) => ({ ...prev, pinnedCompId: compId }));
    setTab('overlay');
  };

  const navItems: { id: TabId; label: string; icon: typeof Layers }[] = [
    { id: 'overlay', label: 'Overlay', icon: Layers },
    { id: 'comps', label: 'Comps', icon: Trophy },
    { id: 'items', label: 'Items', icon: Hammer },
    { id: 'augments', label: 'Augments', icon: Sparkles },
    { id: 'unlocks', label: 'Unlocks', icon: Lock },
  ];

  return (
    <div className="hv-app">
      {!isElectronOverlay && (
        <header className="hv-topbar">
          <div className="hv-brand">
            <img className="hv-brand-logo" src="/hexveil-logo.jpg" alt="HEXVEIL emblem" />
            <span className="hv-brand-wordmark">HEXVEIL</span>
            <span className="hv-patch-chip">
              Set {snapshot.setNumber} · {snapshot.patch}
            </span>
          </div>

          <nav className="hv-nav" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="hv-nav-btn"
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hv-actions">
            <button
              type="button"
              className="hv-btn"
              onClick={() => setSourcesOpen(true)}
              title="Data Sources & Live Sync"
              aria-label={`Data Sources: ${syncLabel}`}
            >
              <span className={`hv-sync-dot ${syncing ? 'syncing' : ''}`} />
              <span className="hv-sync-label">{syncLabel}</span>
            </button>

            <button
              type="button"
              className="hv-btn hv-btn-primary"
              onClick={() => setScannerOpen(true)}
              title="Attach TFT Game Window or Scan Screenshot"
            >
              <ScanEye size={14} />
              <span>Detect</span>
            </button>

            <button
              type="button"
              className="hv-btn hv-btn-icon hv-db-btn"
              onClick={() => setSourcesOpen(true)}
              aria-label="Trusted data sources"
            >
              <Database size={14} />
            </button>
          </div>
        </header>
      )}

      <main className={`hv-main ${tab === 'overlay' || isElectronOverlay ? 'overlay-stage' : ''}`}>
        {(tab === 'overlay' || isElectronOverlay) && (
          <LiveOverlayHud
            snapshot={snapshot}
            gameState={gameState}
            advice={advice}
            onUpdateState={setGameState}
            onOpenScanner={() => setScannerOpen(true)}
            activeStream={activeStream}
            onStopStream={handleStopStream}
            isElectronOverlay={isElectronOverlay}
          />
        )}

        {!isElectronOverlay && tab === 'comps' && (
          <CompsTierList
            snapshot={snapshot}
            gameState={gameState}
            onPinComp={handlePinComp}
            onOpenInOverlay={handleOpenInOverlay}
          />
        )}

        {!isElectronOverlay && tab === 'items' && (
          <ItemMatrix snapshot={snapshot} gameState={gameState} />
        )}

        {!isElectronOverlay && tab === 'augments' && <AugmentsPanel snapshot={snapshot} />}

        {!isElectronOverlay && tab === 'unlocks' && <UnlocksPanel snapshot={snapshot} />}
      </main>

      {!isElectronOverlay && (
        <nav className="hv-mobile-nav" aria-label="Mobile navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="hv-mobile-nav-btn"
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => setTab(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {!isElectronOverlay && (
        <footer className="hv-footer">
          <span>
            HEXVEIL · Data via MetaTFT &amp; Riot Data Dragon ({snapshot.ddragonVersion})
          </span>
          <span>
            Not endorsed by Riot Games. League of Legends &amp; Teamfight Tactics are trademarks of Riot Games, Inc.
          </span>
        </footer>
      )}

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
    </div>
  );
}
