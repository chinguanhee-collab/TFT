import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { AcademyOverlayHud } from '../components/AcademyOverlayHud';
import { getBundledSnapshot } from '../services/tftDataService';
import { MATCH_SCENARIOS } from '../data/set19-rules';
import { evaluateSituation } from '../engine/advisorEngine';
import type { LiveGameState } from '../types/tft';

function Harness({ mode }: { mode: 'pc-overlay' | 'phone-overlay' }) {
  const snapshot = getBundledSnapshot();
  const [state, setState] = useState<LiveGameState>({ ...MATCH_SCENARIOS[0].state });
  const advice = evaluateSituation(state, snapshot);

  return (
    <AcademyOverlayHud
      snapshot={snapshot}
      gameState={state}
      advice={advice}
      onUpdateState={(updater) => setState((prev) => updater(prev))}
      onOpenScanner={vi.fn()}
      onFinishMatch={vi.fn()}
      recordedStagesCount={4}
      mode={mode}
    />
  );
}

describe('AcademyOverlayHud (TFTAcademy-style PC + Phone Overlay)', () => {
  it('renders PC overlay with 4 TFTAcademy tabs, stage reminders, and collapsible combat pill', () => {
    render(<Harness mode="pc-overlay" />);

    expect(screen.getByRole('tab', { name: /Plan/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Items/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Augs/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Comps/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Shop rolling odds/i)).toBeInTheDocument();

    // Collapse into minimal 1-line combat pill and expand back
    fireEvent.click(screen.getByLabelText(/Collapse overlay/i));
    expect(screen.getByLabelText(/Collapsed HEXVEIL Overlay/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Expand Overlay/i));
    expect(screen.getByRole('tab', { name: /Plan/i })).toBeInTheDocument();
  });

  it('supports switching to Items, Augs (with 1-click Pin Comp), and Comps cleanly on Phone overlay', () => {
    render(<Harness mode="phone-overlay" />);

    // Phone overlay should not render PC-only bottom-left shop odds dock
    expect(screen.queryByLabelText(/Shop rolling odds/i)).not.toBeInTheDocument();

    // Items tab: tap component bench and search an item
    fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
    const itemSearch = screen.getByLabelText(/Search overlay items/i);
    fireEvent.change(itemSearch, { target: { value: 'Edge of Night' } });
    expect(screen.getAllByText(/Edge of Night/i).length).toBeGreaterThan(0);

    // Augs tab: search augment and click 1-tap Pin to jump back to Plan tab
    fireEvent.click(screen.getByRole('tab', { name: /Augs/i }));
    const augSearch = screen.getByLabelText(/Search overlay augments/i);
    fireEvent.change(augSearch, { target: { value: 'Shimmers' } });
    expect(screen.getAllByText(/All That Shimmers/i).length).toBeGreaterThan(0);
    const pinButtons = screen.getAllByRole('button', { name: /Pin/i });
    fireEvent.click(pinButtons[0]);
    expect(screen.getByRole('tab', { name: /Plan/i })).toHaveAttribute('aria-selected', 'true');
  });
});
