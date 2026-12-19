// User settings: the shape, the defaults and a validator for whatever is on disk.
import { FACTIONS, type Faction, type Lang } from '../core/types';

export interface Point {
  x: number;
  y: number;
}

export interface Settings {
  /** Reads the screen: plans against an enemy panel or saves the roster. */
  hotkey: string;
  /** Shows or hides the panel as it was left, without reading the screen. */
  toggleHotkey: string;
  myFaction: Faction | 'all';
  excludeNeutral: boolean;
  /** Plan with only the troops of the last roster read (when there is one). */
  useRoster: boolean;
  /** With the roster on, a troop the player has fewer of than this is left out of the plan. */
  minOwned: number;
  /** One troop may fill several formation slots, as the game allows by splitting a stack. */
  splitStacks: boolean;
  language: Lang;
  /** Where the player dragged the panel, in window DIP; null keeps it beside the enemy popup. */
  panelPos: Point | null;
  /** 推薦兵種, 輔助兵種, 避雷 and 敵方組成 are shown. */
  detailsOpen: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  hotkey: 'Control+Shift+Q',
  toggleHotkey: 'F2',
  myFaction: 'all',
  excludeNeutral: false,
  useRoster: true,
  minOwned: 1,
  splitStacks: true,
  language: 'tw',
  panelPos: null,
  detailsOpen: false,
};

/** The largest 「至少幾隻」 the settings accept; more than any one troop stack the game allows. */
export const MAX_MIN_OWNED = 100_000;

/** Languages the UI is translated into so far. */
export const ENABLED_LANGS: Lang[] = ['tw'];

const MODIFIERS = new Set(['Control', 'Ctrl', 'Alt', 'Shift', 'Super', 'Meta', 'Command', 'CommandOrControl', 'CmdOrCtrl']);
const MAIN_KEY = /^([A-Z0-9]|F([1-9]|1\d|2[0-4])|Space|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right|Enter|Plus|Minus|\[|\]|;|'|,|\.|\/|\\|`|=)$/;

/** An Electron accelerator: exactly one non-modifier key, with at least one of Ctrl/Alt/Shift unless it is a function key. */
export function isValidHotkey(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const parts = s.split('+');
  if (parts.some((p) => p === '')) return false;
  const mods = parts.slice(0, -1);
  const key = parts[parts.length - 1];
  if (!MAIN_KEY.test(key) || !mods.every((m) => MODIFIERS.has(m))) return false;
  if (mods.length === 0) return /^F\d+$/.test(key);
  return mods.some((m) => ['Control', 'Ctrl', 'Alt', 'Shift', 'CommandOrControl', 'CmdOrCtrl'].includes(m));
}

/** Never throws: a field that is missing or wrong falls back to its default, the rest are kept. */
export function parseSettings(raw: unknown): Settings {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_SETTINGS;
  const faction = o.myFaction === 'all' || (FACTIONS as readonly unknown[]).includes(o.myFaction) ? (o.myFaction as Settings['myFaction']) : d.myFaction;
  const lang = ENABLED_LANGS.includes(o.language as Lang) ? (o.language as Lang) : d.language;
  const hotkey = isValidHotkey(o.hotkey) ? o.hotkey : d.hotkey;
  const toggle = isValidHotkey(o.toggleHotkey) && o.toggleHotkey !== hotkey ? o.toggleHotkey : d.toggleHotkey;
  const pos = o.panelPos as Partial<Point> | null | undefined;
  return {
    hotkey,
    // Two actions on one key would fight; a clash falls back to the default (or to none when that clashes too).
    toggleHotkey: toggle === hotkey ? '' : toggle,
    // A neutral-only faction filter makes no sense; 'none' is not a player faction.
    myFaction: faction === 'none' ? d.myFaction : faction,
    excludeNeutral: typeof o.excludeNeutral === 'boolean' ? o.excludeNeutral : d.excludeNeutral,
    useRoster: typeof o.useRoster === 'boolean' ? o.useRoster : d.useRoster,
    minOwned: Number.isInteger(o.minOwned) && (o.minOwned as number) >= 1 && (o.minOwned as number) <= MAX_MIN_OWNED ? (o.minOwned as number) : d.minOwned,
    splitStacks: typeof o.splitStacks === 'boolean' ? o.splitStacks : d.splitStacks,
    language: lang,
    panelPos: pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) ? { x: pos.x!, y: pos.y! } : null,
    detailsOpen: typeof o.detailsOpen === 'boolean' ? o.detailsOpen : d.detailsOpen,
  };
}

/** Builds an Electron accelerator from a keydown, or null while only modifiers are held or the key is unsupported. */
export function acceleratorFromKey(e: { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }): string | null {
  let key: string | null = null;
  const c = e.code;
  if (/^Key[A-Z]$/.test(c)) key = c.slice(3);
  else if (/^Digit\d$/.test(c)) key = c.slice(5);
  else if (/^F\d{1,2}$/.test(c)) key = c;
  else if (/^Arrow(Up|Down|Left|Right)$/.test(c)) key = c.slice(5);
  else if (['Space', 'Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Enter'].includes(c)) key = c;
  if (!key) return null;
  const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean) as string[];
  const accel = [...mods, key].join('+');
  return isValidHotkey(accel) ? accel : null;
}
