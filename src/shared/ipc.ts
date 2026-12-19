// What crosses the main/renderer boundary.
import type { CounterPlan, EnemyArmy, PlanOptions } from '../core/types';
import type { Rect, Size } from './geometry';
import type { SavedRoster } from './roster';
import type { Settings } from './settings';
import type { StringKey } from './strings';

export interface Timings {
  captureMs: number;
  recognizeMs: number;
  planMs: number;
  totalMs: number;
}

/** A finished read of the game screen. `panel` is in the overlay window's DIP space. */
export interface ResultPayload {
  army: EnemyArmy;
  /** Parallel to `army`; null for an empty slot or when unknown. */
  confidence: (number | null)[];
  panel: Rect | null;
  plan: CounterPlan | null;
  options: PlanOptions;
  /** The last roster read, whether or not the plan uses it. */
  roster: SavedRoster | null;
  screen: Size;
  timings: Timings | null;
}

export type ShowEvent =
  | { kind: 'result'; result: ResultPayload }
  | { kind: 'message'; key: StringKey; detail?: string }
  | { kind: 'roster'; roster: SavedRoster }
  | { kind: 'settings' };

export const CHANNEL = {
  show: 'overlay:show',
  hide: 'overlay:hide',
  interactive: 'overlay:interactive',
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  ready: 'overlay:ready',
  rendered: 'overlay:rendered',
} as const;

export interface SaveResult {
  ok: boolean;
  settings: Settings;
  error?: StringKey;
}

/** The API the preload script exposes on `window.api`. */
export interface Api {
  onShow(cb: (e: ShowEvent) => void): void;
  /** Tell main the panel is gone so it can hide the window. */
  hide(): void;
  /** True while the pointer is over a clickable part, so the window stops being click-through. */
  setInteractive(on: boolean): void;
  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<SaveResult>;
  /** The renderer has loaded and can take a ShowEvent. */
  ready(): void;
  /** A ShowEvent is drawn and its images are loaded (used by the dev screenshot). */
  rendered(): void;
}
