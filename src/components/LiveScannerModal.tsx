import { useEffect, useRef, useState } from 'react';
import { Monitor, Upload, X, CheckCircle2, Cpu, ShieldCheck } from 'lucide-react';
import type { ScanDetectionResult, SetSnapshot } from '../types/tft';
import { scanGameFrame } from '../engine/visionScanner';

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
      setStatus('Screen capture unavailable in this browser — use Screenshot Scan or Electron Desktop mode.');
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
    setStatus('Matching Data Dragon icon signatures across TFT HUD regions...');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image decode failed'));
        img.src = url;
      });
      const res = await scanGameFrame(img, snapshot);
      setLastResult(res);
      onApplyScanResult(res, 'screenshot');
      setStatus(
        `Scanned ${res.frameWidth}×${res.frameHeight} in ${res.durationMs}ms · ${
          res.detectedShop.filter(Boolean).length
        } shop slots · ${res.detectedComponents.length} items`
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
        <h1 id="scanner-modal-title">Live Game Detection</h1>
        <button type="button" className="hv-btn hv-btn-icon hv-btn-xs" onClick={onClose} aria-label="Close">
          <X size={14} />
        </button>
      </div>

      <div className="hv-dialog-body">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button
            type="button"
            className="hv-dropzone"
            onClick={handleCaptureWindow}
            style={{ borderStyle: 'solid' }}
          >
            <Monitor size={24} color="var(--amethyst-400)" />
            <strong>Attach Live TFT Window</strong>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Streams game window behind HUD + scans ROIs
            </span>
          </button>

          <button
            type="button"
            className="hv-dropzone"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={24} color="var(--amethyst-400)" />
            <strong>Scan TFT Screenshot</strong>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              PNG / JPG 16:9 frame → Shop & Items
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
          <ShieldCheck size={16} color="var(--ok)" style={{ flex: 'none' }} />
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            <strong>100% Vanguard-Safe:</strong> On-device Canvas RGB template matching + Riot local LCU/Live Client check. Zero memory reading or game injection.
          </div>
        </div>

        <div className="hv-unlock-row">
          <Cpu size={16} color="var(--amethyst-400)" style={{ flex: 'none' }} />
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            <strong>Desktop Overlay:</strong> Run <code className="mono">npm run electron:dev</code> on Windows/macOS for native always-on-top transparent click-through HUD (<code className="mono">Ctrl+Shift+O</code> / <code className="mono">Ctrl+Shift+L</code>).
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
