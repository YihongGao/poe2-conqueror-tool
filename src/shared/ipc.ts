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
  /** The 需求 box: the least 戰力 our side needs to attack (null when unread), and whether a Siege Weapon is required. */
  minPower: number | null;
  siege: boolean;
  /** The last roster read, whether or not the plan uses it. */
  roster: SavedRoster | null;
  screen: Size;
  timings: Timings | null;
}

export type ShowEvent =
  | { kind: 'result'; result: ResultPayload }
  /** `frame` offers to draw a box round the enemy panel, for a screen the recognizer could not size. */
  | { kind: 'message'; key: StringKey; detail?: string; action?: 'frame' }
  /** The player draws a box round the enemy grid on `image`, the frame just captured, as a data URL. */
  | { kind: 'frame'; image: string }
  | { kind: 'roster'; roster: SavedRoster }
  | { kind: 'settings' }
  /** Show the panel as it was left (the toggle key). */
  | { kind: 'reshow' };

/** How this copy was shipped: the NSIS installer, the portable zip, or an unpackaged dev run. */
export type Edition = 'installed' | 'portable' | 'dev';

export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'latest' }
  /** A newer version is out. Nothing is downloaded until the player asks: the installed build then updates itself, the portable one opens the releases page. */
  | { state: 'available'; version: string }
  /** Installed build: the player asked for the update and it is downloading; it restarts into it when done. */
  | { state: 'downloading'; version: string; percent: number }
  /** Installed build: downloaded and restarting into it. */
  | { state: 'ready'; version: string }
  | { state: 'error' }
  /** A dev run has no releases to compare with. */
  | { state: 'unsupported' };

export interface AppInfo {
  version: string;
  edition: Edition;
  update: UpdateStatus;
}

export const CHANNEL = {
  show: 'overlay:show',
  hide: 'overlay:hide',
  interactive: 'overlay:interactive',
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  ready: 'overlay:ready',
  rendered: 'overlay:rendered',
  appInfo: 'app:info',
  checkUpdate: 'update:check',
  applyUpdate: 'update:apply',
  update: 'update:status',
  analyze: 'overlay:analyze',
  startFrame: 'overlay:start-frame',
  framed: 'overlay:framed',
  clearRoster: 'roster:clear',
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
  appInfo(): Promise<AppInfo>;
  checkUpdate(): Promise<UpdateStatus>;
  /** Download the newer version and restart into it, or open the download page (portable). */
  applyUpdate(): void;
  onUpdate(cb: (s: UpdateStatus) => void): void;
  /** Read the screen again, as the hotkey does; the panel steps out of the picture first. */
  analyze(): void;
  /** Forget the saved roster; plans then draw from every troop again. */
  clearRoster(): Promise<void>;
  /** Draw a box round the enemy panel on the frame that was not recognized. */
  startFrame(): void;
  /** The box drawn, in window DIP. */
  framed(box: Rect): void;
}
