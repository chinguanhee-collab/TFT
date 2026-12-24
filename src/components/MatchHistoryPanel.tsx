import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Flag,
  Lightbulb,
  Play,
  Trash2,
  CheckCircle2,
  Sparkles,
  Clock,
} from 'lucide-react';
import type { MatchRecord, SetSnapshot } from '../types/tft';
import { computeHistoryStats, exportMatchHistoryJson } from '../services/matchHistoryService';
import { ChampIcon } from './ChampIcon';
import { ItemIcon } from './ItemIcon';

interface MatchHistoryPanelProps {
  snapshot: SetSnapshot;
  matches: MatchRecord[];
  recordedStagesCount: number;
  onLogCurrentMatch: () => void;
  onLoadMatchInOverlay: (match: MatchRecord) => void;
  onDeleteMatch: (matchId: string) => void;
}

type HistoryFilter = 'ALL' | 'TOP4' | 'WIN' | 'BOT4';

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function MatchHistoryPanel({
  snapshot,
  matches,
  recordedStagesCount,
  onLogCurrentMatch,
  onLoadMatchInOverlay,
  onDeleteMatch,
}: MatchHistoryPanelProps) {
  const [filter, setFilter] = useState<HistoryFilter>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(matches[0]?.id ?? null);

  const stats = useMemo(() => computeHistoryStats(matches), [matches]);
  const topCarry = stats.topCarryId ? snapshot.champions[stats.topCarryId] : null;

  const filtered = useMemo(() => {
    return matches.filter((m) => {
      if (filter === 'TOP4') return m.placement <= 4;
      if (filter === 'WIN') return m.placement === 1;
      if (filter === 'BOT4') return m.placement >= 5;
      return true;
    });
  }, [matches, filter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top Match Performance KPI Strip */}
      <div className="hv-history-kpi-grid">
        <div className="hv-kpi-card">
          <span className="hv-stat-lbl">Avg Place</span>
          <span className={`hv-kpi-val mono ${stats.avgPlace > 0 && stats.avgPlace <= 4.0 ? 'good' : ''}`}>
            {stats.totalMatches > 0 ? stats.avgPlace.toFixed(2) : '—'}
          </span>
          <span className="hv-kpi-sub">{stats.totalMatches} games</span>
        </div>

        <div className="hv-kpi-card">
          <span className="hv-stat-lbl">Top 4 Rate</span>
          <span className="hv-kpi-val mono">{stats.top4Rate}%</span>
          <span className="hv-kpi-sub">{stats.winRate}% Win</span>
        </div>

        <div className="hv-kpi-card">
          <span className="hv-stat-lbl">Session LP</span>
          <span
            className="hv-kpi-val mono"
            style={{ color: stats.netLp >= 0 ? 'var(--ok)' : 'var(--danger)' }}
          >
            {stats.netLp >= 0 ? `+${stats.netLp}` : stats.netLp}
          </span>
          <span className="hv-kpi-sub">Patch {snapshot.patch}</span>
        </div>

        <div className="hv-kpi-card hv-kpi-carry">
          {topCarry && <ChampIcon champion={topCarry} size={36} />}
          <div style={{ minWidth: 0 }}>
            <span className="hv-stat-lbl">Top Carry</span>
            <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {topCarry?.name ?? '—'}
            </div>
            <span className="hv-kpi-sub">{stats.topCompName ?? 'Play a game'}</span>
          </div>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="hv-filter-bar" style={{ marginBottom: 0 }}>
        <div className="hv-filter-group" role="group" aria-label="Filter match history">
          {(
            [
              ['ALL', `All (${matches.length})`],
              ['TOP4', 'Top 4'],
              ['WIN', 'Wins'],
              ['BOT4', 'Bot 4'],
            ] as [HistoryFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="hv-pill"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="hv-filter-group">
          <button
            type="button"
            className="hv-btn hv-btn-primary hv-btn-xs"
            onClick={onLogCurrentMatch}
          >
            <Flag size={12} /> Finish &amp; Log Live ({recordedStagesCount} stg)
          </button>
          <button
            type="button"
            className="hv-btn hv-btn-xs"
            onClick={() => exportMatchHistoryJson(matches)}
            disabled={matches.length === 0}
            title="Export collected match data as JSON"
          >
            <Download size={12} /> Export
          </button>
        </div>
      </div>

      {/* Expandable Match Cards */}
      <div className="hv-comp-list compact">
        {filtered.length === 0 ? (
          <div className="hv-hud-panel" style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
            No matches match this filter yet. Finish a live game from the Overlay to record stats &amp; coaching tips.
          </div>
        ) : (
          filtered.map((m) => {
            const isExpanded = expandedId === m.id;
            const boardUnits = m.units.filter((u) => u.location === 'board');
            const placeClass = m.placement === 1 ? 'p1' : m.placement <= 4 ? 'top4' : 'bot4';

            return (
              <article key={m.id} className={`hv-match-card ${placeClass} ${isExpanded ? 'expanded' : ''}`}>
                <div
                  className="hv-match-row"
                  onClick={() => setExpandedId(isExpanded ? null : m.id)}
                >
                  {/* Placement + Grade + Comp Summary */}
                  <div className="hv-match-left">
                    <div className={`hv-place-pill ${placeClass}`}>
                      <span className="hv-place-num">#{m.placement}</span>
                      <span className="hv-place-lp mono">{m.lpDelta >= 0 ? `+${m.lpDelta}` : m.lpDelta}</span>
                    </div>

                    <div className="hv-comp-meta">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <h2 style={{ margin: 0, fontSize: 13 }}>{m.compName}</h2>
                        <span className={`hv-grade-pill grade-${m.summary.grade.replace('+', 'plus')}`}>
                          {m.summary.grade}
                        </span>
                      </div>
                      <div className="hv-tag-row">
                        <span className="hv-tag mono">Stg {m.finalStage}</span>
                        <span className="hv-tag mono">Lvl {m.finalLevel}</span>
                        <span className="hv-tag" style={{ color: 'var(--text-muted)' }}>
                          <Clock size={9} style={{ verticalAlign: -1, marginRight: 2 }} />
                          {m.durationMin}m · {formatRelativeTime(m.playedAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Final Board Champion Portraits */}
                  <div className="hv-comp-units compact">
                    {boardUnits.slice(0, 8).map((u, idx) => {
                      const ch = snapshot.champions[u.championId];
                      if (!ch) return null;
                      return (
                        <ChampIcon
                          key={`${u.championId}-${idx}`}
                          champion={ch}
                          size={34}
                          stars={u.stars}
                          showStarPip={u.stars >= 2}
                          items={u.items}
                          allItems={snapshot.items}
                        />
                      );
                    })}
                  </div>

                  {/* Quick Expand Toggle */}
                  <div className="hv-comp-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="hv-btn hv-btn-xs"
                      onClick={() => setExpandedId(isExpanded ? null : m.id)}
                      aria-expanded={isExpanded}
                    >
                      <span>Review</span>
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  </div>
                </div>

                {/* Compact 1-Line Coaching Teaser when Collapsed */}
                {!isExpanded && m.summary.improvements[0] && (
                  <div
                    className="hv-match-tip-teaser"
                    onClick={() => setExpandedId(m.id)}
                  >
                    <Lightbulb size={12} color="var(--warn)" style={{ flex: 'none' }} />
                    <span>{m.summary.improvements[0]}</span>
                  </div>
                )}

                {/* Expanded Full Match Breakdown & Post-Match Coaching */}
                {isExpanded && (
                  <div className="hv-match-expand">
                    {/* Left: Post-Match Improvement Summary & Scores */}
                    <div className="hv-coach-box">
                      <div className="hv-dock-head">
                        <span className="hv-section-kicker" style={{ color: 'var(--warn)' }}>
                          <Lightbulb size={12} /> Post-Match Coaching Summary
                        </span>
                        <span className={`hv-grade-pill grade-${m.summary.grade.replace('+', 'plus')}`}>
                          Grade {m.summary.grade}
                        </span>
                      </div>

                      <div className="hv-score-bars">
                        {[
                          { label: 'Econ', val: m.summary.scores.econ },
                          { label: 'Items', val: m.summary.scores.items },
                          { label: 'Board', val: m.summary.scores.board },
                        ].map((s) => (
                          <div key={s.label} className="hv-score-row">
                            <span className="hv-score-lbl">{s.label}</span>
                            <div className="hv-score-track">
                              <div
                                className="hv-score-fill"
                                style={{
                                  width: `${s.val}%`,
                                  background:
                                    s.val >= 78
                                      ? 'var(--ok)'
                                      : s.val >= 60
                                        ? 'var(--amethyst-400)'
                                        : 'var(--warn)',
                                }}
                              />
                            </div>
                            <span className="mono hv-score-num">{s.val}</span>
                          </div>
                        ))}
                      </div>

                      {m.summary.strengths.length > 0 && (
                        <div className="hv-tag-row">
                          {m.summary.strengths.map((s) => (
                            <span key={s} className="hv-tag ok">
                              <CheckCircle2 size={10} style={{ verticalAlign: -1, marginRight: 3 }} />
                              {s}
                            </span>
                          ))}
                        </div>
                      )}

                      <ul className="hv-coach-list">
                        {m.summary.improvements.map((tip, idx) => (
                          <li key={idx}>
                            <Sparkles size={12} color="var(--amethyst-300)" style={{ flex: 'none', marginTop: 2 }} />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Right: Collected Stage Curve + Traits + Augments + Bench Items */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {m.rounds.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <span className="hv-section-kicker">Stage Econ &amp; HP Timeline</span>
                          <div className="hv-round-strip">
                            {m.rounds.map((r) => (
                              <div key={r.stage} className="hv-round-chip mono">
                                <strong>{r.stage}</strong>
                                <span>L{r.level}</span>
                                <span style={{ color: 'var(--warn)' }}>{r.gold}g</span>
                                <span style={{ color: r.hp <= 25 ? 'var(--danger)' : 'var(--ok)' }}>
                                  {r.hp}♥
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {m.activeTraits.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <span className="hv-section-kicker">Final Synergies</span>
                          <div className="hv-icon-wrap">
                            {m.activeTraits.map((ct) => {
                              const tr = snapshot.traits[ct.traitId];
                              if (!tr) return null;
                              return (
                                <span key={ct.traitId} className="hv-trait-chip active">
                                  <img src={tr.icon} alt="" />
                                  <span>{tr.name}</span>
                                  <span className="mono" style={{ color: 'var(--amethyst-300)' }}>
                                    {ct.count}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {m.augments.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <span className="hv-section-kicker">Augments</span>
                          <div className="hv-icon-wrap">
                            {m.augments.map((augId) => {
                              const aug = snapshot.augments.find((a) => a.id === augId);
                              if (!aug) return null;
                              return (
                                <span key={augId} className="hv-trait-chip">
                                  <img src={aug.icon} alt="" style={{ borderRadius: 3 }} />
                                  <span>{aug.name}</span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {m.looseComponents.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="hv-section-kicker">Unused Bench Components:</span>
                          {m.looseComponents.map((cid, i) => {
                            const it = snapshot.items[cid];
                            return it ? <ItemIcon key={`${cid}-${i}`} item={it} size={22} /> : null;
                          })}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                        <button
                          type="button"
                          className="hv-btn hv-btn-primary hv-btn-xs"
                          onClick={() => onLoadMatchInOverlay(m)}
                        >
                          <Play size={11} /> Load Board in Overlay
                        </button>
                        <button
                          type="button"
                          className="hv-btn hv-btn-xs"
                          onClick={() => onDeleteMatch(m.id)}
                          title="Remove from history"
                        >
                          <Trash2 size={11} /> Delete
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
