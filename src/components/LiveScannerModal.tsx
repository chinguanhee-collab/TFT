import { useEffect, useRef, useState } from 'react';
import { Monitor, Upload, X, CheckCircle2, Cpu, ShieldCheck, Smartphone } from 'lucide-react';
import type { ScanDetectionResult, SetSnapshot } from '../types/tft';
import { scanGameFrame, type HudLayoutProfile } from '../engine/visionScanner';

interface LiveScannerModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: SetSnapshot;
  onStartLiveStream: (stream: MediaStream) => void;
  onApplyScanResult: (res: ScanDetectionResult, source: 'screen-vision' | 'screenshot') => void;
}

interface DesktopCaptureSource {
  id: string;
  name: string;
  isTft: boolean;
  kind: 'window' | 'screen';
}

export function LiveScannerModal({
  open,
  onClose,
  snapshot,
  onStartLiveStream,
  onApplyScanResult,
}: LiveScannerModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<HudLayoutProfile>('auto');
  const [status, setStatus] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [lastResult, setLastResult] = useState<ScanDetectionResult | null>(null);
  const [desktopSources, setDesktopSources] = useState<DesktopCaptureSource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  const desktopBridge = (window as any).hexveilDesktop as
    | {
        listCaptureSources?: () => Promise<DesktopCaptureSource[]>;
        selectCaptureSource?: (id: string | null) => Promise<void>;
      }
    | undefined;

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  useEffect(() => {
    if (!open || !desktopBridge?.listCaptureSources) return;
    let cancelled = false;
    desktopBridge
      .listCaptureSources()
      .then((sources) => {
        if (cancelled) return;
        setDesktopSources(sources);
        const preferred =
          sources.find((s) => s.isTft) ??
          sources.find((s) => s.kind === 'screen') ??
          sources[0] ??
          null;
        setSelectedSourceId((prev) =>
          prev && sources.some((s) => s.id === prev) ? prev : preferred?.id ?? null
        );
      })
      .catch(() => {
        if (!cancelled) setDesktopSources([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, desktopBridge]);

  const androidBridge = (window as any).hexveilAndroid as
    | {
        requestScreenScan?: () => void;
        hasScreenCapturePermission?: () => boolean;
        openScreenCaptureSetup?: () => void;
      }
    | undefined;

  const handleCaptureWindow = async () => {
    if (androidBridge) {
      if (androidBridge.hasScreenCapturePermission?.()) {
        setStatus('Capturing Mobile TFT screen...');
        onClose();
        androidBridge.requestScreenScan?.();
      } else {
        setStatus('Grant screen capture permission to enable 1-tap Mobile TFT scanning...');
        androidBridge.openScreenCaptureSetup?.();
        onClose();
      }
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setStatus('Live window share unavailable on mobile browsers — install the HEXVEIL Android Overlay APK or use Screenshot Scan.');
      return;
    }
    try {
      if (desktopBridge?.selectCaptureSource) {
        await desktopBridge.selectCaptureSource(selectedSourceId);
      }
      setStatus(desktopBridge ? 'Attaching live PC game capture...' : 'Select your TFT game window...');
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 5 },
        audio: false,
      });
      onStartLiveStream(stream);
      onClose();
    } catch {
      setStatus('Capture cancelled or permission denied (on macOS, allow Screen Recording in System Settings).');
    }
  };

  const handleFile = async (file: File) => {
    setScanning(true);
    setStatus('Matching Data Dragon portraits & items...');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image decode failed'));
        img.src = url;
      });
      const res = await scanGameFrame(img, snapshot, profile);
      setLastResult(res);
      onApplyScanResult(res, 'screenshot');
      const modeUsed =
        profile === 'auto'
          ? res.frameHeight > 0 && res.frameWidth / res.frameHeight >= 1.92
            ? 'Mobile'
            : 'PC'
          : profile.toUpperCase();
      setStatus(
        `Scanned ${res.frameWidth}×${res.frameHeight} (${modeUsed}) in ${res.durationMs}ms · ${
          res.detectedShop.filter(Boolean).length
        } shop · ${res.detectedComponents.length} items`
      );
    } catch {
      setStatus('Could not decode image.');
    } finally {
      URL.revokeObjectURL(url);
      setScanning(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="hv-dialog"
      aria-labelledby="scanner-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="hv-dialog-head">
        <h1 id="scanner-modal-title">Live Detection (Mobile &amp; PC)</h1>
        <button type="button" className="hv-btn hv-btn-icon hv-btn-xs" onClick={onClose} aria-label="Close">
          <X size={14} />
        </button>
      </div>

      <div className="hv-dialog-body">
        {desktopBridge && desktopSources.length > 0 && (
          <div className="hv-source-picker">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="hv-section-kicker">PC Capture Target</span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                Auto-selects TFT window when open
              </span>
            </div>
            <div className="hv-source-list" role="radiogroup" aria-label="PC capture target">
              {desktopSources.slice(0, 8).map((src) => {
                const selected = selectedSourceId === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    className={`hv-source-chip ${selected ? 'selected' : ''} ${src.isTft ? 'tft' : ''}`}
                    aria-pressed={selected}
                    onClick={() => setSelectedSourceId(src.id)}
                  >
                    <span className="hv-source-kind">{src.isTft ? 'TFT' : src.kind === 'screen' ? 'SCR' : 'WIN'}</span>
                    <span className="hv-source-name">{src.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <span className="hv-section-kicker">Screenshot Layout</span>
          <div className="hv-filter-group" role="group" aria-label="HUD layout profile">
            {(['auto', 'mobile', 'pc'] as HudLayoutProfile[]).map((p) => (
              <button
                key={p}
                type="button"
                className="hv-pill"
                aria-pressed={profile === p}
                onClick={() => setProfile(p)}
              >
                {p === 'auto' ? 'Auto Detect' : p === 'mobile' ? 'Mobile TFT' : 'PC 16:9'}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
          <button
            type="button"
            className="hv-dropzone"
            onClick={handleCaptureWindow}
            style={{ borderStyle: 'solid' }}
          >
            {androidBridge ? (
              <>
                <Smartphone size={24} color="var(--amethyst-400)" />
                <strong>1-Tap Live Mobile TFT Scan</strong>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Captures Mobile TFT underneath overlay → updates Shop &amp; Items
                </span>
              </>
            ) : (
              <>
                <Monitor size={24} color="var(--amethyst-400)" />
                <strong>{desktopBridge ? 'Start Live PC Scan' : 'Attach Live PC Window'}</strong>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {desktopBridge
                    ? 'Captures selected TFT window/screen automatically'
                    : 'Streams PC game behind HUD + scans ROIs'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            className="hv-dropzone"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={24} color="var(--amethyst-400)" />
            <strong>Scan TFT Screenshot</strong>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Mobile (19.5:9 / 20:9) or PC (16:9) → Shop &amp; Items
            </span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>

        <div className="hv-unlock-row">
          <Smartphone size={16} color="var(--amethyst-400)" style={{ flex: 'none' }} />
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            <strong>Android Floating Overlay:</strong> Use the HEXVEIL Android APK floating bubble over fullscreen Mobile TFT with 1-tap live screen scanning.
          </div>
        </div>

        <div className="hv-unlock-row">
          <ShieldCheck size={16} color="var(--ok)" style={{ flex: 'none' }} />
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            <strong>100% Vanguard-Safe:</strong> On-device portrait matching + read-only local LCU check. Zero memory reading.
          </div>
        </div>

        <div className="hv-unlock-row">
          <Cpu size={16} color="var(--amethyst-400)" style={{ flex: 'none' }} />
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            <strong>PC Transparent Overlay:</strong> Download <code className="mono">HEXVEIL-Win-Setup.exe</code> / <code className="mono">.dmg</code> (<code className="mono">Ctrl+Shift+O</code> / <code className="mono">Ctrl+Shift+L</code>).
          </div>
        </div>

        {status && (
          <div className={`hv-unlock-row ${lastResult ? 'ready' : ''}`}>
            <CheckCircle2 size={14} color={scanning ? 'var(--amethyst-400)' : 'var(--ok)'} />
            <span className="mono" style={{ fontSize: 11 }}>{status}</span>
          </div>
        )}
      </div>
    </dialog>
  );
}
