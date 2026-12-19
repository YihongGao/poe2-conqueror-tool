import { describe, expect, it } from 'vitest';
import { BUFFS, COUNTER_TAGS, TAGS, TRAITS, FACTIONS } from '../core/types';
import { bgraToRgba, frameRectToDip, placePanel } from './geometry';
import { acceleratorFromKey, DEFAULT_SETTINGS, isValidHotkey, parseSettings } from './settings';
import { keyText, STRING_KEYS, t } from './strings';
import { analyze } from '../main/pipeline';

describe('settings', () => {
  it('falls back to defaults for junk', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('x')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ hotkey: 'Q', myFaction: 'orc', excludeNeutral: 'yes', language: 'fr' })).toEqual(DEFAULT_SETTINGS);
  });
  it('keeps valid fields and fixes only the bad ones', () => {
    const s = parseSettings({ hotkey: 'Alt+F5', myFaction: 'karui', excludeNeutral: true, language: 'cn' });
    expect(s).toEqual({ hotkey: 'Alt+F5', myFaction: 'karui', excludeNeutral: true, language: 'tw' });
  });
  it('rejects neutral as a player faction', () => {
    expect(parseSettings({ myFaction: 'none' }).myFaction).toBe('all');
  });
  it('validates hotkeys', () => {
    expect(isValidHotkey('Control+Shift+Q')).toBe(true);
    expect(isValidHotkey('Q')).toBe(false);
    expect(isValidHotkey('Control+')).toBe(false);
    expect(isValidHotkey('Super+Q')).toBe(false);
  });
  it('builds accelerators from key events', () => {
    const e = { ctrlKey: true, altKey: false, shiftKey: true, metaKey: false };
    expect(acceleratorFromKey({ ...e, code: 'KeyQ' })).toBe('Control+Shift+Q');
    expect(acceleratorFromKey({ ...e, code: 'ControlLeft' })).toBeNull();
    expect(acceleratorFromKey({ ...e, ctrlKey: false, shiftKey: false, code: 'KeyQ' })).toBeNull();
  });
});

describe('geometry', () => {
  it('converts BGRA to RGBA', () => {
    const out = bgraToRgba(new Uint8Array([1, 2, 3, 4, 10, 20, 30, 40]), 2, 1);
    expect(Array.from(out.data)).toEqual([3, 2, 1, 4, 30, 20, 10, 40]);
    expect(() => bgraToRgba(new Uint8Array(3), 2, 1)).toThrow();
  });
  it('maps frame pixels to DIP', () => {
    expect(frameRectToDip({ x: 3000, y: 1000, width: 600, height: 400 }, { width: 3840, height: 2160 }, { width: 2560, height: 1440 })).toEqual({ x: 2000, y: 666.6666666666666, width: 400, height: 266.66666666666663 });
  });
  it('places the panel right, left, or at the edge', () => {
    const size = { width: 800, height: 600 };
    const screen = { width: 3840, height: 2160 };
    expect(placePanel({ x: 700, y: 250, width: 900, height: 500 }, size, screen)).toEqual({ x: 1616, y: 250 });
    expect(placePanel({ x: 3000, y: 250, width: 700, height: 500 }, size, screen)).toEqual({ x: 2184, y: 250 });
    expect(placePanel({ x: 500, y: 2000, width: 3000, height: 100 }, size, screen).y).toBe(1552);
    expect(placePanel(null, size, screen).x).toBe(1520);
  });
});

describe('strings', () => {
  it('has text for every troop trait, buff, tag, counter and faction key', () => {
    for (const k of [...TRAITS, ...BUFFS, ...COUNTER_TAGS]) {
      expect(STRING_KEYS, k).toContain(`key.${k}`);
      expect(STRING_KEYS, k).toContain(`keylong.${k}`);
    }
    for (const k of TAGS) expect(STRING_KEYS).toContain(`tag.${k}`);
    for (const k of ['all', ...FACTIONS]) expect(STRING_KEYS).toContain(`faction.${k}`);
  });
  it('has no empty string and fills placeholders', () => {
    for (const k of STRING_KEYS) expect(t('tw', k).length, k).toBeGreaterThan(0);
    expect(t('tw', 'timing.total', { ms: 5 })).toBe('耗時 5 毫秒');
    expect(t('en', 'header.title')).toBe(t('tw', 'header.title'));
    expect(keyText('tw', 'unknown_key', true)).toBe('unknown_key');
  });
});

describe('pipeline', () => {
  const frame = { width: 100, height: 100, data: new Uint8Array(0) };
  const deps = (panel: boolean) => ({
    recognize: () => ({ panel: panel ? { x: 10, y: 20, width: 30, height: 40 } : null, army: [], slots: [{ confidence: 0.9 }, null] }),
    plan: () => null,
    now: () => 0,
  });
  it('says no panel when none is found', () => {
    expect(analyze(frame, 5, { width: 200, height: 200 }, [], { myFaction: 'all', excludeNeutral: false }, deps(false))).toEqual({ kind: 'message', key: 'msg.noPanel' });
  });
  it('maps the panel to the window and keeps confidences', () => {
    const ev = analyze(frame, 5, { width: 200, height: 200 }, [], { myFaction: 'all', excludeNeutral: false }, deps(true));
    expect(ev.kind === 'result' && ev.result.panel).toEqual({ x: 20, y: 40, width: 60, height: 80 });
    expect(ev.kind === 'result' && ev.result.confidence).toEqual([0.9, null]);
  });
});
