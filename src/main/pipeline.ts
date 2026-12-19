// capture result → recognition → plan → the event the overlay shows. Dependencies are injected so
// the staging and the messages can be tested without Electron or the real recognizer.
import type { CounterPlan, EnemyArmy, PlanOptions, Rgba, Troop } from '../core/types';
import type { Recognition } from '../core/recognize';
import { frameRectToDip, type Size } from '../shared/geometry';
import type { ShowEvent } from '../shared/ipc';
import { planOptions, rosterFromCells, type SavedRoster } from '../shared/roster';
import type { Settings } from '../shared/settings';

export interface PipelineDeps {
  recognize: (frame: Rgba) => Recognition;
  /** The troop cells of the army roster screen; none when the frame shows something else. */
  readRoster: (frame: Rgba) => { troopId: string; count: number }[];
  plan: (army: EnemyArmy, troops: Troop[], options: PlanOptions) => CounterPlan | null;
  now: () => number;
  /** ISO time, stamped on a roster read. */
  isoNow: () => string;
}

/**
 * The enemy panel gives a plan; failing that, the army roster screen gives the player's troops (main saves
 * them); failing both, a hint to open one of the two, or to draw a box round a panel that is open but was not found.
 */
export function analyze(frame: Rgba, captureMs: number, screen: Size, troops: Troop[], settings: Settings, roster: SavedRoster | null, deps: PipelineDeps): ShowEvent {
  const t0 = deps.now();
  const rec = deps.recognize(frame);
  const t1 = deps.now();
  if (!rec.panel) {
    const cells = deps.readRoster(frame);
    return cells.length > 0 ? { kind: 'roster', roster: rosterFromCells(cells, deps.isoNow()) } : { kind: 'message', key: 'msg.noPanel', action: 'frame' };
  }
  const options = planOptions(settings, roster);
  const plan = deps.plan(rec.army, troops, { ...options, siege: rec.siege });
  const t2 = deps.now();
  const timings = { captureMs, recognizeMs: t1 - t0, planMs: t2 - t1, totalMs: captureMs + (t2 - t0) };
  return {
    kind: 'result',
    result: {
      army: rec.army,
      confidence: rec.slots.map((s) => s?.confidence ?? null),
      panel: frameRectToDip(rec.panel, frame, screen),
      plan,
      options,
      minPower: rec.minPower,
      siege: rec.siege,
      roster,
      screen,
      timings,
    },
  };
}
