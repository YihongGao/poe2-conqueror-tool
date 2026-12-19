// User settings: the shape, the defaults and a validator for whatever is on disk.
import { FACTIONS, type Faction, type Lang } from '../core/types';

export interface Settings {
  hotkey: string;
  myFaction: Faction | 'all';
  excludeNeutral: boolean;
  /** Plan with only the troops of the last roster read (when there is one). */
  useRoster: boolean;
  /** One troop may fill several formation slots, as the game allows by splitting a stack. */
  splitStacks: boolean;
  language: Lang;
}

export const DEFAULT_SETTINGS: Settings = { hotkey: 'Control+Shift+Q', myFaction: 'all', excludeNeutral: false, useRoster: true, splitStacks: true, language: 'tw' };

/** Languages the UI is translated into so far. */
export const ENABLED_LANGS: Lang[] = ['tw'];

const MODIFIERS = new Set(['Control', 'Ctrl', 'Alt', 'Shift', 'Super', 'Meta', 'Command', 'CommandOrControl', 'CmdOrCtrl']);
const MAIN_KEY = /^([A-Z0-9]|F([1-9]|1\d|2[0-4])|Space|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right|Enter|Plus|Minus|\[|\]|;|'|,|\.|\/|\\|`|=)$/;

/** An Electron accelerator with at least one of Ctrl/Alt/Shift and exactly one non-modifier key. */
export function isValidHotkey(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const parts = s.split('+');
  if (parts.some((p) => p === '')) return false;
  const mods = parts.slice(0, -1);
  const key = parts[parts.length - 1];
  if (mods.length === 0 || !mods.every((m) => MODIFIERS.has(m))) return false;
  if (!mods.some((m) => ['Control', 'Ctrl', 'Alt', 'Shift', 'CommandOrControl', 'CmdOrCtrl'].includes(m))) return false;
  return MAIN_KEY.test(key);
}

/** Never throws: a field that is missing or wrong falls back to its default, the rest are kept. */
export function parseSettings(raw: unknown): Settings {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_SETTINGS;
  const faction = o.myFaction === 'all' || (FACTIONS as readonly unknown[]).includes(o.myFaction) ? (o.myFaction as Settings['myFaction']) : d.myFaction;
  const lang = ENABLED_LANGS.includes(o.language as Lang) ? (o.language as Lang) : d.language;
  return {
    hotkey: isValidHotkey(o.hotkey) ? o.hotkey : d.hotkey,
    // A neutral-only faction filter makes no sense; 'none' is not a player faction.
    myFaction: faction === 'none' ? d.myFaction : faction,
    excludeNeutral: typeof o.excludeNeutral === 'boolean' ? o.excludeNeutral : d.excludeNeutral,
    useRoster: typeof o.useRoster === 'boolean' ? o.useRoster : d.useRoster,
    splitStacks: typeof o.splitStacks === 'boolean' ? o.splitStacks : d.splitStacks,
    language: lang,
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
