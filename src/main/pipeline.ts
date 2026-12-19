// capture result → recognition → plan → the event the overlay shows. Dependencies are injected so
// the staging and the messages can be tested without Electron or the real recognizer.
import type { CounterPlan, EnemyArmy, PlanOptions, Rgba, Troop } from '../core/types';
import type { Recognition } from '../core/recognize';
import { frameRectToDip, type Size } from '../shared/geometry';
import type { ShowEvent } from '../shared/ipc';

export interface PipelineDeps {
  recognize: (frame: Rgba) => Recognition;
  plan: (army: EnemyArmy, troops: Troop[], options: PlanOptions) => CounterPlan | null;
  now: () => number;
}

export function analyze(frame: Rgba, captureMs: number, screen: Size, troops: Troop[], options: PlanOptions, deps: PipelineDeps): ShowEvent {
  const t0 = deps.now();
  const rec = deps.recognize(frame);
  const t1 = deps.now();
  if (!rec.panel) return { kind: 'message', key: 'msg.noPanel' };
  const plan = deps.plan(rec.army, troops, options);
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
      screen,
      timings,
    },
  };
}
