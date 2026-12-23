import { useEffect, useRef } from 'react';
import { RefreshCw, X, Database, ShieldCheck } from 'lucide-react';
import type { SetSnapshot } from '../types/tft';

interface DataSourcesModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: SetSnapshot;
  syncing: boolean;
  onSyncNow: () => void;
}

export function DataSourcesModal({
  open,
  onClose,
  snapshot,
  syncing,
  onSyncNow,
}: DataSourcesModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="hv-dialog"
      aria-labelledby="sources-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="hv-dialog-head">
        <h1 id="sources-modal-title">Trusted TFT Data Sources</h1>
        <button type="button" className="hv-btn hv-btn-icon hv-btn-xs" onClick={onClose} aria-label="Close">
          <X size={14} />
        </button>
      </div>

      <div className="hv-dialog-body">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Database size={16} color="var(--amethyst-400)" />
            <span className="mono" style={{ fontSize: 12 }}>
              Set {snapshot.setNumber} {snapshot.setName} · Patch {snapshot.patch} · {(snapshot.totalGamesAnalyzed / 1_000_000).toFixed(2)}M games
            </span>
          </div>
          <button type="button" className="hv-btn hv-btn-primary hv-btn-xs" onClick={onSyncNow} disabled={syncing}>
            <RefreshCw size={12} /> {syncing ? 'Syncing...' : 'Sync Live'}
          </button>
        </div>

        <table className="hv-source-table">
          <thead>
            <tr>
              <th>Source</th>
              <th>What HEXVEIL Pulls</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>MetaTFT API</strong><br /><span style={{ fontSize: 10, color: 'var(--text-muted)' }}>api-hc.metatft.com</span></td>
              <td>Live ranked Set 19 comps, BIS builds, item stats & qualitative augment tiers</td>
              <td><span className="hv-tag ok">Live CORS</span></td>
            </tr>
            <tr>
              <td><strong>Riot Data Dragon</strong><br /><span style={{ fontSize: 10, color: 'var(--text-muted)' }}>ddragon.leagueoflegends.com</span></td>
              <td>Official Patch {snapshot.ddragonVersion} champions, items, traits, augments & HD PNG icons</td>
              <td><span className="hv-tag ok">Official</span></td>
            </tr>
            <tr>
              <td><strong>CommunityDragon</strong><br /><span style={{ fontSize: 10, color: 'var(--text-muted)' }}>raw.communitydragon.org</span></td>
              <td>Unpacked Riot client data & PBE patch preview tables</td>
              <td><span className="hv-tag">Verified</span></td>
            </tr>
            <tr>
              <td><strong>TFTAcademy</strong><br /><span style={{ fontSize: 10, color: 'var(--text-muted)' }}>tftacademy.com</span></td>
              <td>Pro-curated comp meta reference (Dishsoap & Frodan) — no public API; used for domain rules</td>
              <td><span className="hv-tag">Reference</span></td>
            </tr>
          </tbody>
        </table>

        <div className="hv-unlock-row ready">
          <ShieldCheck size={16} color="var(--ok)" style={{ flex: 'none' }} />
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            Riot Policy Compliant: Augment stats show qualitative S–D tiers only (no raw placement rates). No game memory reading.
          </div>
        </div>
      </div>
    </dialog>
  );
}
