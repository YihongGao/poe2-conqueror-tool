import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parsePanelScales, type PanelScales } from '../shared/panelScale';
import { parseRoster, type SavedRoster } from '../shared/roster';
import { DEFAULT_SETTINGS, parseSettings, type Settings } from '../shared/settings';

export function loadSettings(file: string): Settings {
  try {
    return parseSettings(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(file: string, s: Settings): void {
  writeJsonAtomic(file, s);
}

export function loadRoster(file: string, knownIds: ReadonlySet<string>): SavedRoster | null {
  try {
    return parseRoster(JSON.parse(readFileSync(file, 'utf8')), knownIds);
  } catch {
    return null;
  }
}

export function saveRoster(file: string, r: SavedRoster): void {
  writeJsonAtomic(file, r);
}

export function loadPanelScales(file: string): PanelScales {
  try {
    return parsePanelScales(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return {};
  }
}

export function savePanelScales(file: string, s: PanelScales): void {
  writeJsonAtomic(file, s);
}

/** Forgets the roster: the next start has none, as on a first run. */
export function clearRoster(file: string): void {
  rmSync(file, { force: true });
}

/** Write to a temp file, then rename over the real one, so a crash never leaves half a file. */
function writeJsonAtomic(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  renameSync(tmp, file);
}
