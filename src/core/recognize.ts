// Screen recognition: finds the enemy army panel in a full game frame and reads its 8 slots
// (troop and count). Pure TypeScript over RGBA pixels, no I/O.
import type { EnemyArmy, Rgba } from './types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Per-troop reference images, built once from data/portraits/*.png. */
export interface PortraitTemplates {
  readonly troopIds: string[];
}

export function buildTemplates(portraits: { troopId: string; image: Rgba }[]): PortraitTemplates {
  void portraits;
  throw new Error('buildTemplates: not implemented yet');
}

export interface SlotReading {
  /** 0..1, how sure the troop match is; the UI flags low ones for the player to check. */
  confidence: number;
}

export interface Recognition {
  /** Where the 2×4 grid was found in the frame, or null when no enemy army panel is on screen. */
  panel: Rect | null;
  army: EnemyArmy;
  /** Parallel to `army`; null for empty slots. */
  slots: (SlotReading | null)[];
}

export function recognizeArmy(frame: Rgba, templates: PortraitTemplates): Recognition {
  void frame;
  void templates;
  throw new Error('recognizeArmy: not implemented yet');
}
