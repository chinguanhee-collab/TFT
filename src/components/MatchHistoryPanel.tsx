import { useMemo, useState } from 'react';
import { ChevronDown, Download, Plus, Trash2 } from 'lucide-react';
import type { MatchRecord, SetSnapshot } from '../types/tft';
import { computeHistoryStats, exportMatchHistoryJson } from '../services/matchHistoryService';
import { getCompSplashUrl } from '../utils/v6Helpers';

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
  const days = Math.round(hrs / 24);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
}

function gradeLetter(score: number): string {
  if (score >= 90) return 'S';
  if (score >= 78) return 'A';
  if (score >= 65) return 'B';
  return 'C';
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

  const heroSplash = useMemo(() => {
    const best = matches.find((m) => m.placement === 1) ?? matches[0];
    const comp = best?.compId ? snapshot.comps.find((c) => c.id === best.compId) : snapshot.comps[0];
    return comp ? getCompSplashUrl(comp, snapshot.champions) : '';
  }, [matches, snapshot.comps, snapshot.champions]);

  const filtered = useMemo(() => {
    return matches.filter((m) => {
      if (filter === 'TOP4') return m.placement <= 4;
      if (filter === 'WIN') return m.placement === 1;
      if (filter === 'BOT4') return m.placement >= 5;
      return true;
    });
  }, [matches, filter]);

  const renderSparkline = (match: MatchRecord) => {
    const pts = match.rounds.length >= 2
      ? match.rounds
      : [
          { stage: '2-1', hp: 96, gold: 18 },
          { stage: '3-2', hp: 74, gold: 48 },
          { stage: '4-2', hp: 52, gold: 34 },
          { stage: match.finalStage, hp: Math.max(0, match.finalHp), gold: match.finalGold },
        ];
    const W = 280;
    const H = 96;
    const padX = 10;
    const padY = 12;
    const step = (W - padX * 2) / Math.max(1, pts.length - 1);
    const maxGold = Math.max(60, ...pts.map((p) => p.gold));

    const hpCoords = pts.map((p, i) => [padX + i * step, H - padY - (Math.min(100, Math.max(0, p.hp)) / 100) * (H - padY * 2)]);
    const goldCoords = pts.map((p, i) => [padX + i * step, H - padY - (Math.min(maxGold, Math.max(0, p.gold)) / maxGold) * (H - padY * 2)]);

    const hpPath = hpCoords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const areaPath = `${hpPath} L${hpCoords[hpCoords.length - 1][0].toFixed(1)},${H - padY} L${hpCoords[0][0].toFixed(1)},${H - padY} Z`;
    const goldPath = goldCoords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const midIdx = Math.min(pts.length - 1, Math.floor(pts.length / 2));
    const [dotX, dotY] = hpCoords[midIdx];
    const peakGold = Math.max(...pts.map((p) => p.gold));

    return (
      <div>
        <div className="v6-between" style={{ marginBottom: 6 }}>
          <span className="v6-eyebrow">HP &amp; Gold Tempo</span>
          <span className="v6-num" style={{ fontSize: 10.5, color: 'var(--v6-muted)' }}>
            <span style={{ color: '#34d399' }}>— HP</span> · <span style={{ color: '#fbbf24' }}>-- Gold</span>
          </span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={98} style={{ display: 'block', overflow: 'visible' }}>
          <defs>
            <linearGradient id={`hp-grad-${match.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#hp-grad-${match.id})`} />
          <path d={goldPath} fill="none" stroke="#fbbf24" strokeOpacity="0.52" strokeWidth="1.5" strokeDasharray="3 3" />
          <path d={hpPath} fill="none" stroke="#34d399" strokeWidth="2" />
          <circle cx={dotX} cy={dotY} r="3.5" fill="#34d399" />
        </svg>
        <div className="v6-between v6-num" style={{ fontSize: 10.5, color: 'var(--v6-muted)', marginTop: 2 }}>
          <span>{pts[0].stage}</span>
          <span>
            {pts[midIdx].stage} ({pts[midIdx].hp} HP) · Peak {peakGold}g
          </span>
          <span>{pts[pts.length - 1].stage}</span>
        </div>
      </div>
    );
  };

  return (
    <div>
      {/* Unboxed Splash Session Hero with Typographic KPI Strip */}
      <section className="v6-hero" style={{ minHeight: 158 }}>
        {heroSplash && <div className="v6-hero-bg" style={{ backgroundImage: `url('${heroSplash}')` }} />}
        <div className="v6-hero-scrim" />

        <div className="v6-hero-fg v6-between" style={{ alignItems: 'flex-end', gap: 20 }}>
          <div>
            <div className="v6-eyebrow" style={{ marginBottom: 6 }}>
              Set {snapshot.setNumber} · {snapshot.patch}
              {stats.topCompName ? ` · Best: ${stats.topCompName}` : ''}
            </div>
            <h1 className="v6-hero-title">Match History</h1>
            <div className="v6-row" style={{ gap: 12, marginTop: 12 }}>
              <span className="v6-eyebrow">Last {Math.min(6, matches.length)}</span>
              {matches.slice(0, 6).map((m) => {
                const color = m.placement === 1 ? '#fbbf24' : m.placement <= 4 ? '#34d399' : '#fb7185';
                const active = expandedId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setExpandedId(m.id)}
                    className="v6-num"
                    style={{
                      border: 'none',
                      borderBottom: active ? `2px solid ${color}` : '2px solid transparent',
                      background: 'transparent',
                      color,
                      fontSize: 13,
                      fontWeight: 700,
                      padding: '2px 2px 3px',
                      cursor: 'pointer',
                    }}
                    title={`Jump to #${m.placement} ${m.compName}`}
                  >
                    #{m.placement}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Unboxed Typographic KPI Strip */}
          <div className="v6-kpi-strip">
            <div>
              <div className="v6-num" style={{ fontSize: 26, fontWeight: 700, color: '#fff', lineHeight: 1 }}>
                {stats.totalMatches > 0 ? stats.avgPlace.toFixed(2) : '—'}
              </div>
              <div className="v6-eyebrow" style={{ marginTop: 4 }}>
                Avg Place · {stats.totalMatches}G
              </div>
            </div>
            <div className="v6-kpi-div" />
            <div>
              <div className="v6-num" style={{ fontSize: 26, fontWeight: 700, color: '#38bdf8', lineHeight: 1 }}>
                {stats.top4Rate}%
              </div>
              <div className="v6-eyebrow" style={{ marginTop: 4 }}>
                Top 4 · {stats.winRate}% Win
              </div>
            </div>
            <div className="v6-kpi-div" />
            <div>
              <div
                className="v6-num"
                style={{
                  fontSize: 26,
                  fontWeight: 700,
                  color: stats.netLp >= 0 ? '#34d399' : '#fb7185',
                  lineHeight: 1,
                }}
              >
                {stats.netLp >= 0 ? `+${stats.netLp}` : stats.netLp} LP
              </div>
              <div className="v6-eyebrow" style={{ marginTop: 4 }}>
                Net LP · Session
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Single-Row Filter Bar */}
      <div className="v6-toolbar">
        <div className="v6-row" style={{ gap: 6 }}>
          {(
            [
              ['ALL', `All ${matches.length}`],
              ['TOP4', `Top 4 ${matches.filter((m) => m.placement <= 4).length}`],
              ['WIN', `Wins ${matches.filter((m) => m.placement === 1).length}`],
              ['BOT4', `Needs Review ${matches.filter((m) => m.placement >= 5).length}`],
            ] as [HistoryFilter, string][]
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              className="v6-pill"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="v6-row" style={{ gap: 8 }}>
          <button
            type="button"
            className="v6-btn"
            onClick={() => exportMatchHistoryJson(matches)}
          >
            <Download size={13} />
            Export
          </button>
          <button type="button" className="v6-btn v6-btn-primary" onClick={onLogCurrentMatch}>
            <Plus size={13} />
            Log Match ({recordedStagesCount})
          </button>
        </div>
      </div>

      {/* Hairline Match Stream */}
      <div style={{ paddingBottom: 32 }}>
        {filtered.map((m) => {
          const isOpen = expandedId === m.id;
          const comp =
            (m.compId ? snapshot.comps.find((c) => c.id === m.compId) : null) ??
            snapshot.comps.find((c) => c.name.toLowerCase() === m.compName.toLowerCase()) ??
            null;
          const rowCls = m.placement === 1 ? 'p1' : m.placement <= 4 ? 'top4' : 'bot4';
          const placeColor = m.placement === 1 ? '#fbbf24' : m.placement <= 4 ? '#34d399' : '#fb7185';
          const lpColor = m.lpDelta >= 0 ? '#34d399' : '#fb7185';

          return (
            <article key={m.id} className={`v6-match-row ${rowCls}`}>
              {comp && (
                <div
                  className="v6-row-splash"
                  style={{ backgroundImage: `url('${getCompSplashUrl(comp, snapshot.champions)}')`, opacity: 0.14 }}
                />
              )}

              <button
                type="button"
                className="v6-match-head"
                aria-expanded={isOpen}
                onClick={() => setExpandedId(isOpen ? null : m.id)}
              >
                <div className="v6-row" style={{ gap: 12, flexWrap: 'nowrap', minWidth: 0 }}>
                  <span className="v6-disp" style={{ fontSize: 24, fontWeight: 700, color: placeColor, minWidth: 34 }}>
                    #{m.placement}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div
                      className="v6-disp"
                      style={{ fontSize: 15, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {m.compName}
                    </div>
                    <div className="v6-num" style={{ fontSize: 11, color: 'var(--v6-muted)', whiteSpace: 'nowrap' }}>
                      <span style={{ color: lpColor }}>{m.lpDelta >= 0 ? `+${m.lpDelta}` : m.lpDelta} LP</span> · {m.finalStage} ·{' '}
                      {formatRelativeTime(m.playedAt)}
                    </div>
                  </div>
                </div>

                {/* Floating Champion Portraits */}
                <div className="v6-roster-strip">
                  {m.units.slice(0, 9).map((u, idx) => {
                    const ch = snapshot.champions[u.championId];
                    if (!ch) return null;
                    const cost = ch.cost === 7 ? 7 : Math.min(5, Math.max(1, ch.cost));
                    return (
                      <div key={`${u.championId}-${idx}`} className="v6-unit">
                        <div className="v6-unit-stars">{u.stars === 3 ? '★★★' : u.stars === 2 ? '★★' : ''}</div>
                        <div className={`v6-unit-frame sm v6-cost-${cost}`}>
                          <img src={ch.icon} alt={ch.name} loading="lazy" />
                        </div>
                        <div className="v6-unit-items">
                          {u.items.slice(0, 3).map((itId, j) => {
                            const it = snapshot.items[itId];
                            if (!it) return null;
                            return <img key={`${itId}-${j}`} src={it.icon} alt={it.name} loading="lazy" />;
                          })}
                        </div>
                        <span className="v6-unit-name">{ch.name}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Bare Augment Icons + Unboxed Inline Grades */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                  <div className="v6-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    {m.augments.slice(0, 3).map((augId) => {
                      const aug = snapshot.augments.find((a) => a.id === augId);
                      if (!aug) return null;
                      return (
                        <img
                          key={aug.id}
                          src={aug.icon}
                          alt={aug.name}
                          title={aug.name}
                          style={{ width: 22, height: 22, borderRadius: 5, background: '#090b12' }}
                        />
                      );
                    })}
                  </div>
                  <div className="v6-num" style={{ fontSize: 11, color: 'var(--v6-muted)', whiteSpace: 'nowrap' }}>
                    Econ <strong style={{ color: '#fbbf24' }}>{gradeLetter(m.summary.scores.econ)}</strong> · Items{' '}
                    <strong style={{ color: '#38bdf8' }}>{gradeLetter(m.summary.scores.items)}</strong>
                  </div>
                </div>

                <ChevronDown
                  size={16}
                  style={{
                    color: isOpen ? '#fff' : 'var(--v6-muted)',
                    transform: isOpen ? 'rotate(180deg)' : 'none',
                    transition: 'transform 140ms ease',
                    justifySelf: 'end',
                  }}
                />
              </button>

              {/* Frameless 3-Column Open-Air Post-Match Coach Drawer */}
              {isOpen && (
                <div className="v6-drawer">
                  <div>{renderSparkline(m)}</div>

                  <div>
                    <div className="v6-between" style={{ marginBottom: 10 }}>
                      <span className="v6-eyebrow">Final Board</span>
                      <span className="v6-num" style={{ fontSize: 11, color: 'var(--v6-muted)' }}>
                        Lvl {m.finalLevel} · {m.finalGold}g left
                      </span>
                    </div>
                    {comp ? (
                      <div className="v6-hex-grid" style={{ maxWidth: 320 }}>
                        {[0, 1, 2, 3].map((r) => (
                          <div key={r} className={`v6-hex-row ${r % 2 === 1 ? 'odd' : 'even'}`}>
                            {[0, 1, 2, 3, 4, 5, 6].map((c) => {
                              const p = comp.hexBoard.find((h) => h.row === r && h.col === c);
                              const ch = p ? snapshot.champions[p.championId] : null;
                              if (!p || !ch) return <div key={c} className="v6-hex" aria-hidden="true" />;
                              return (
                                <div key={c} className={`v6-hex ${p.isCarry ? 'carry' : p.isTank ? 'tank' : 'filled'}`}>
                                  <img src={ch.icon} alt={ch.name} loading="lazy" />
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--v6-muted)' }}>{m.summary.headline}</div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="v6-between">
                        <span className="v6-eyebrow">Coach Takeaway</span>
                        <span className="v6-num" style={{ fontSize: 11, color: '#fbbf24', fontWeight: 700 }}>
                          Grade {m.summary.grade}
                        </span>
                      </div>

                      {m.summary.strengths[0] && (
                        <div className="v6-coach-line">
                          <strong style={{ color: '#34d399' }}>Worked — </strong>
                          {m.summary.strengths[0]}
                        </div>
                      )}
                      {m.summary.improvements[0] && (
                        <div className="v6-coach-line fix">
                          <strong style={{ color: '#fbbf24' }}>Next Game — </strong>
                          {m.summary.improvements[0]}
                        </div>
                      )}

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 4 }}>
                        {(
                          [
                            ['Econ', m.summary.scores.econ],
                            ['Items', m.summary.scores.items],
                            ['Board', m.summary.scores.board],
                          ] as [string, number][]
                        ).map(([lbl, score]) => (
                          <div key={lbl}>
                            <div className="v6-between v6-num" style={{ fontSize: 11 }}>
                              <span style={{ color: 'var(--v6-muted)' }}>{lbl}</span>
                              <span>
                                {gradeLetter(score)} · {score}
                              </span>
                            </div>
                            <div className="v6-thin-bar">
                              <span style={{ width: `${Math.min(100, Math.max(8, score))}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="v6-between">
                      <button type="button" className="v6-btn" onClick={() => onLoadMatchInOverlay(m)}>
                        Practice in Live →
                      </button>
                      <button
                        type="button"
                        className="v6-icon-btn"
                        title="Delete match"
                        aria-label={`Delete ${m.compName} match`}
                        onClick={() => onDeleteMatch(m.id)}
                      >
                        <Trash2 size={14} style={{ color: 'var(--v6-muted)' }} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
