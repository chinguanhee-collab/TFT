import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, CheckCircle2, Flag, Lightbulb, Sparkles, X } from 'lucide-react';
import type {
  LiveGameState,
  MatchRecord,
  MatchRoundSnapshot,
  SetSnapshot,
  SituationalAdvice,
} from '../types/tft';
import { buildMatchRecord, estimateLpDelta } from '../engine/matchAnalyzer';
import { ChampIcon } from './ChampIcon';

interface PostMatchSummaryModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: SetSnapshot;
  gameState: LiveGameState;
  advice: SituationalAdvice;
  recordedRounds: MatchRoundSnapshot[];
  autoTriggered?: boolean;
  onSaveMatch: (record: MatchRecord, goToHistory: boolean) => void;
}

const PLACEMENTS: (1 | 2 | 3 | 4 | 5 | 6 | 7 | 8)[] = [1, 2, 3, 4, 5, 6, 7, 8];

export function PostMatchSummaryModal({
  open,
  onClose,
  snapshot,
  gameState,
  advice,
  recordedRounds,
  autoTriggered = false,
  onSaveMatch,
}: PostMatchSummaryModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const defaultPlace: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 =
    gameState.hp > 20 ? 2 : gameState.hp > 0 ? 4 : 6;
  const [placement, setPlacement] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8>(defaultPlace);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const previewRecord = useMemo(
    () =>
      buildMatchRecord(
        {
          placement,
          gameState,
          advice,
          rounds: recordedRounds,
          source: autoTriggered ? 'live-auto' : 'manual',
        },
        snapshot
      ),
    [placement, gameState, advice, recordedRounds, autoTriggered, snapshot]
  );

  const lp = estimateLpDelta(placement);
  const { summary } = previewRecord;

  return (
    <dialog
      ref={dialogRef}
      className="hv-dialog hv-postmatch-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="hv-dialog-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Flag size={16} color="var(--amethyst-400)" />
          <h1>Match Summary &amp; Coaching</h1>
          <span className="hv-tag mono">{previewRecord.rounds.length} stages logged</span>
        </div>
        <button type="button" className="hv-btn hv-btn-icon hv-btn-xs" onClick={onClose} aria-label="Close">
          <X size={14} />
        </button>
      </div>

      <div className="hv-dialog-body">
        {/* 1-Tap Placement Picker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="hv-dock-head">
            <span className="hv-section-kicker">Final Placement</span>
            <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: lp >= 0 ? 'var(--ok)' : 'var(--danger)' }}>
              {lp >= 0 ? `+${lp}` : lp} LP
            </span>
          </div>
          <div className="hv-place-picker" role="group" aria-label="Select final placement">
            {PLACEMENTS.map((p) => (
              <button
                key={p}
                type="button"
                className={`hv-place-btn ${p === 1 ? 'p1' : p <= 4 ? 'top4' : 'bot4'} ${placement === p ? 'active' : ''}`}
                onClick={() => setPlacement(p)}
                aria-pressed={placement === p}
              >
                #{p}
              </button>
            ))}
          </div>
        </div>

        {/* Performance Grade + 3 Metric Bars */}
        <div className="hv-postmatch-hero">
          <div className={`hv-grade-badge grade-${summary.grade.replace('+', 'plus')}`}>
            {summary.grade}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{summary.headline}</div>
            <div className="hv-score-bars">
              {[
                { label: 'Econ', val: summary.scores.econ },
                { label: 'Items', val: summary.scores.items },
                { label: 'Board', val: summary.scores.board },
              ].map((m) => (
                <div key={m.label} className="hv-score-row">
                  <span className="hv-score-lbl">{m.label}</span>
                  <div className="hv-score-track">
                    <div
                      className="hv-score-fill"
                      style={{
                        width: `${m.val}%`,
                        background:
                          m.val >= 78 ? 'var(--ok)' : m.val >= 60 ? 'var(--amethyst-400)' : 'var(--warn)',
                      }}
                    />
                  </div>
                  <span className="mono hv-score-num">{m.val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Short Actionable "How to Improve" Box */}
        <div className="hv-coach-box">
          <div className="hv-dock-head">
            <span className="hv-section-kicker" style={{ color: 'var(--warn)' }}>
              <Lightbulb size={12} /> How to Improve Next Game
            </span>
          </div>

          {summary.strengths.length > 0 && (
            <div className="hv-tag-row">
              {summary.strengths.map((s) => (
                <span key={s} className="hv-tag ok">
                  <CheckCircle2 size={10} style={{ verticalAlign: -1, marginRight: 3 }} />
                  {s}
                </span>
              ))}
            </div>
          )}

          <ul className="hv-coach-list">
            {summary.improvements.map((tip, idx) => (
              <li key={idx}>
                <Sparkles size={12} color="var(--amethyst-300)" style={{ flex: 'none', marginTop: 2 }} />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Final Board Portraits */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="hv-section-kicker">
            Final Board · {previewRecord.compName} (Stage {previewRecord.finalStage} · Lvl {previewRecord.finalLevel})
          </span>
          <div className="hv-icon-wrap">
            {previewRecord.units
              .filter((u) => u.location === 'board')
              .map((u, idx) => {
                const ch = snapshot.champions[u.championId];
                if (!ch) return null;
                return (
                  <ChampIcon
                    key={`${u.championId}-${idx}`}
                    champion={ch}
                    size={38}
                    stars={u.stars}
                    showStarPip={u.stars >= 2}
                    items={u.items}
                    allItems={snapshot.items}
                  />
                );
              })}
          </div>
        </div>

        {/* Collected Stage Telemetry Strip */}
        {previewRecord.rounds.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="hv-section-kicker">Collected Match Data</span>
            <div className="hv-round-strip">
              {previewRecord.rounds.map((r) => (
                <div key={r.stage} className="hv-round-chip mono">
                  <strong>{r.stage}</strong>
                  <span>L{r.level}</span>
                  <span style={{ color: 'var(--warn)' }}>{r.gold}g</span>
                  <span style={{ color: r.hp <= 25 ? 'var(--danger)' : 'var(--ok)' }}>{r.hp}♥</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Save Actions */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" className="hv-btn" onClick={() => onSaveMatch(previewRecord, false)}>
            Save &amp; Keep Playing
          </button>
          <button
            type="button"
            className="hv-btn hv-btn-primary"
            onClick={() => onSaveMatch(previewRecord, true)}
          >
            <Award size={14} /> Save &amp; View History
          </button>
        </div>
      </div>
    </dialog>
  );
}
