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

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  const handleCaptureWindow = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setStatus('Live window share unavailable on mobile browsers — use Screenshot Scan or tap portraits directly.');
      return;
    }
    try {
      setStatus('Select your TFT game window...');
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 5 },
        audio: false,
      });
      onStartLiveStream(stream);
      onClose();
    } catch {
      setStatus('Capture cancelled.');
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
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={24} color="var(--amethyst-400)" />
            <strong>Scan TFT Screenshot</strong>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Mobile (19.5:9 / 20:9) or PC (16:9) → Shop &amp; Items
            </span>
          </button>

          <button
            type="button"
            className="hv-dropzone"
            onClick={handleCaptureWindow}
            style={{ borderStyle: 'solid' }}
          >
            <Monitor size={24} color="var(--amethyst-400)" />
            <strong>Attach Live PC Window</strong>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Streams PC game behind HUD + scans ROIs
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
            <strong>Mobile TFT (iOS &amp; Android):</strong> Add HEXVEIL to Home Screen (PWA). Use Android Split-Screen / Pop-up View or tap character portraits directly in 1 tap.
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
            <strong>PC Transparent Overlay:</strong> Run <code className="mono">npm run electron:dev</code> (<code className="mono">Ctrl+Shift+O</code> / <code className="mono">Ctrl+Shift+L</code>).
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
