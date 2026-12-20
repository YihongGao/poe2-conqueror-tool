import { parsePanelScales } from './panelScale';
import { updateLine, updatePrompt } from './update';
import { describe, expect, it } from 'vitest';
import { BUFFS, TAGS, type EnemyArmy, type PlanOptions, type TroopTable } from '../core/types';
import { parseRoster, planOptions, type SavedRoster } from './roster';
import { bgraToRgba, clampPanel, frameRectToDip, placePanel } from './geometry';
import { acceleratorFromKey, DEFAULT_SETTINGS, ENABLED_LANGS, isValidHotkey, parseSettings } from './settings';
import { noteText, STRING_KEYS, t } from './strings';
import { computeCounterPlan } from '../core/engine';
import table from '../../data/troops.json';
import { analyze } from '../main/pipeline';

describe('settings', () => {
  it('falls back to defaults for junk', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('x')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ hotkey: 'Q', language: 'fr' })).toEqual(DEFAULT_SETTINGS);
  });
  it('keeps valid fields and fixes only the bad ones', () => {
    const s = parseSettings({ hotkey: 'Alt+F5', toggleHotkey: 'F9', useRoster: false, splitStacks: 'no', language: 'cn', panelPos: { x: 10 }, detailsOpen: true });
    expect(s).toEqual({ ...DEFAULT_SETTINGS, hotkey: 'Alt+F5', toggleHotkey: 'F9', detailsOpen: true });
    expect(parseSettings({ language: 'en' }).language).toBe('en');
  });
  it('keeps a dragged panel position', () => {
    expect(parseSettings({ panelPos: { x: 120, y: 40 } }).panelPos).toEqual({ x: 120, y: 40 });
    expect(parseSettings({ settingsPos: { x: 300, y: 90 } }).settingsPos).toEqual({ x: 300, y: 90 });
    expect(parseSettings({ settingsPos: { x: 'a', y: 90 } }).settingsPos).toBeNull();
  });
  it('never puts both actions on one key', () => {
    expect(parseSettings({ hotkey: 'Control+Shift+Q', toggleHotkey: 'Control+Shift+Q' }).toggleHotkey).toBe('F2');
    expect(parseSettings({ hotkey: 'F2' }).toggleHotkey).toBe('');
  });
  it('validates hotkeys', () => {
    expect(isValidHotkey('Control+Shift+Q')).toBe(true);
    expect(isValidHotkey('Q')).toBe(false);
    expect(isValidHotkey('F2')).toBe(true);
    expect(isValidHotkey('Shift+F2')).toBe(true);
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
  it('has text for every key the engine emits, over many random armies', () => {
    const troops = (table as TroopTable).troops;
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 500; i++) {
      const army: EnemyArmy = Array.from({ length: 8 }, () => (rand(4) === 0 ? null : { troopId: troops[rand(troops.length)].id, count: 1 + rand(2000) }));
      const plan = computeCounterPlan(army, troops, { myFaction: 'all', excludeNeutral: false, owned: null, splitStacks: true });
      if (!plan) continue;
      for (const s of [...plan.front, ...plan.back]) if (s?.tagKey) expect(STRING_KEYS).toContain(`chip.${s.tagKey}`);
      for (const it of [...plan.recommended, ...plan.supports]) for (const n of it.reasons) expect(STRING_KEYS).toContain(`reason.${n.key}`);
      for (const it of plan.avoid) for (const n of it.warnings) expect(STRING_KEYS).toContain(`warning.${n.key}`);
    }
    for (const b of BUFFS) expect(STRING_KEYS).toContain(`buff.${b}`);
  });
  it('has a label for every tag', () => {
    for (const k of TAGS) expect(STRING_KEYS).toContain(`tag.${k}`);
  });
  it('has no empty string and fills placeholders', () => {
    for (const l of ENABLED_LANGS) for (const k of STRING_KEYS) expect(t(l, k).length, `${l} ${k}`).toBeGreaterThan(0);
    expect(t('tw', 'timing.total', { ms: 5 })).toBe('耗時 5 毫秒');
    expect(t('en', 'timing.total', { ms: 5 })).toBe('Took 5 ms');
    expect(t('cn', 'sheet.plan')).toBe(t('tw', 'sheet.plan'));
    expect(noteText('tw', 'reason', 'unknown_key')).toBe('unknown_key');
    expect(noteText('tw', 'reason', 'beast', 0.4)).toBe('對野獸 +100% 傷害（敵方野獸佔 40%）');
    expect(noteText('en', 'reason', 'beast', 0.4)).toBe('100% more damage to Beasts (enemy Beasts 40%)');
  });
  it('gives every language the same placeholders as 繁中, so no value is dropped or left as {name}', () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const l of ENABLED_LANGS) for (const k of STRING_KEYS) expect(vars(t(l, k)), `${l} ${k}`).toEqual(vars(t('tw', k)));
  });
});

describe('pipeline', () => {
  const frame = { width: 100, height: 100, data: new Uint8Array(0) };
  const roster: SavedRoster = { scannedAt: '2026-12-19T00:00:00.000Z', troops: [{ troopId: 'jade_warrior', count: 19 }] };
  let planned: PlanOptions | null = null;
  const deps = (panel: boolean, rosterCells: { troopId: string; count: number }[] = []) => ({
    recognize: () => ({ panel: panel ? { x: 10, y: 20, width: 30, height: 40 } : null, army: [], slots: [{ confidence: 0.9, score: 0.95, runnerUp: null, digits: { score: 0.9, margin: 0.3 } }, null], minPower: null, siege: false, scale: panel ? 1 : null }),
    readRoster: () => rosterCells,
    plan: (_a: unknown, _t: unknown, o: PlanOptions) => ((planned = o), null),
    now: () => 0,
    isoNow: () => '2026-12-19T12:00:00.000Z',
  });
  const screen = { width: 200, height: 200 };
  it('says no panel when neither the enemy panel nor the roster screen is found', () => {
    expect(analyze(frame, 5, screen, [], DEFAULT_SETTINGS, null, deps(false))).toEqual({ kind: 'message', key: 'msg.noPanel', action: 'frame' });
  });
  it('turns a roster screen into one entry per troop, counts summed, largest first', () => {
    const cells = [{ troopId: 'a', count: 2 }, { troopId: 'b', count: 50 }, { troopId: 'a', count: 21 }];
    expect(analyze(frame, 5, screen, [], DEFAULT_SETTINGS, null, deps(false, cells))).toEqual({
      kind: 'roster',
      roster: { scannedAt: '2026-12-19T12:00:00.000Z', troops: [{ troopId: 'b', count: 50 }, { troopId: 'a', count: 23 }] },
    });
  });
  it('maps the panel to the window and keeps confidences', () => {
    const ev = analyze(frame, 5, screen, [], DEFAULT_SETTINGS, null, deps(true));
    expect(ev.kind === 'result' && ev.result.panel).toEqual({ x: 20, y: 40, width: 60, height: 80 });
    expect(ev.kind === 'result' && ev.result.confidence).toEqual([0.9, null]);
  });
  it('plans with the roster', () => {
    analyze(frame, 5, screen, [], DEFAULT_SETTINGS, roster, deps(true));
    expect(planned!.owned).toEqual({ jade_warrior: 19 });
    const ev = analyze(frame, 5, screen, [], { ...DEFAULT_SETTINGS, splitStacks: false }, null, deps(true));
    expect(ev.kind === 'result' && ev.result.options).toMatchObject({ owned: null, splitStacks: false });
  });
});

describe('saved roster', () => {
  const known = new Set(['jade_warrior', 'karui_warrior']);
  it('keeps known troops with a positive whole count and drops the rest', () => {
    const raw = { scannedAt: 'x', troops: [{ troopId: 'jade_warrior', count: 19 }, { troopId: 'gone', count: 3 }, { troopId: 'karui_warrior', count: 0 }, { troopId: 'karui_warrior', count: 1.5 }] };
    expect(parseRoster(raw, known)).toEqual({ scannedAt: 'x', troops: [{ troopId: 'jade_warrior', count: 19 }] });
  });
  it('reads anything else as no roster', () => {
    for (const raw of [null, 3, {}, { scannedAt: 'x', troops: [] }, { scannedAt: 1, troops: [{ troopId: 'jade_warrior', count: 1 }] }]) expect(parseRoster(raw, known)).toBeNull();
  });
  it('plans with every troop of the roster, whatever its faction', () => {
    const troops = (table as TroopTable).troops;
    const army: EnemyArmy = [{ troopId: 'hedge_knight', count: 300 }, null, null, null, { troopId: 'faridun_butcher', count: 200 }, null, null, null];
    const roster: SavedRoster = { scannedAt: 'x', troops: [{ troopId: 'ezomyte_cleaver', count: 875 }, { troopId: 'blackbark_demolisher', count: 145 }] };
    const plan = computeCounterPlan(army, troops, planOptions(DEFAULT_SETTINGS, roster))!;
    expect([...plan.front, ...plan.back].map((slot) => slot?.troopId)).toContain('ezomyte_cleaver');
  });
  it('gives older settings files the new defaults', () => {
    expect(parseSettings({ hotkey: 'Control+Shift+Q', myFaction: 'karui', excludeNeutral: true, language: 'tw' })).toEqual({ ...DEFAULT_SETTINGS, hotkey: 'Control+Shift+Q' });
  });
});

describe('update prompt', () => {
  const found = { state: 'available', version: '0.2.0' } as const;

  it('tells the player a newer version is out and lets the build take it: install, or open the download page', () => {
    expect(updatePrompt(found, 'installed', null)).toMatchObject({ key: 'update.available', version: '0.2.0', action: 'install' });
    expect(updatePrompt(found, 'portable', null)).toMatchObject({ key: 'update.available', version: '0.2.0', action: 'download' });
  });

  it('shows the download the player asked for, with no button to press twice', () => {
    expect(updatePrompt({ state: 'downloading', version: '0.2.0', percent: 40 }, 'installed', null)).toMatchObject({ key: 'update.downloading', percent: 40, action: null });
    expect(updatePrompt({ state: 'ready', version: '0.2.0' }, 'installed', null)).toMatchObject({ key: 'update.ready', action: null });
  });

  it('stays quiet for a version put off, but not for a newer one or once the player asked for it', () => {
    expect(updatePrompt(found, 'installed', '0.2.0')).toBeNull();
    expect(updatePrompt({ state: 'available', version: '0.2.1' }, 'installed', '0.2.0')).not.toBeNull();
    expect(updatePrompt({ state: 'downloading', version: '0.2.0', percent: 0 }, 'installed', '0.2.0')).not.toBeNull();
  });

  it('stays quiet while nothing is out', () => {
    for (const s of [{ state: 'idle' }, { state: 'checking' }, { state: 'latest' }, { state: 'error' }, { state: 'unsupported' }] as const) expect(updatePrompt(s, 'installed', null)).toBeNull();
  });
});

describe('update line', () => {
  it('lets the player check again after an answer or a failure, but not during a check, a download or in a dev run', () => {
    for (const state of ['idle', 'latest', 'error'] as const) expect(updateLine({ state }, 'installed').canCheck).toBe(true);
    for (const state of ['checking', 'unsupported'] as const) expect(updateLine({ state }, 'installed').canCheck).toBe(false);
    expect(updateLine({ state: 'available', version: '0.2.0' }, 'installed').canCheck).toBe(true);
    expect(updateLine({ state: 'downloading', version: '0.2.0', percent: 10 }, 'installed').canCheck).toBe(false);
  });
});

describe('dragged panel', () => {
  const screen = { width: 1920, height: 1080 };
  const size = { width: 820, height: 600 };
  it('stays where the player put it while it is on screen', () => {
    expect(clampPanel({ x: 300, y: 200 }, size, screen)).toEqual({ x: 300, y: 200 });
  });
  it('keeps the header reachable after a drag past an edge or onto a smaller screen', () => {
    expect(clampPanel({ x: -5000, y: -50 }, size, screen)).toEqual({ x: 80 - 820, y: 0 });
    expect(clampPanel({ x: 3000, y: 2000 }, size, screen)).toEqual({ x: 1920 - 80, y: 1080 - 40 });
  });
});

describe('minimum owned count', () => {
  const roster: SavedRoster = { scannedAt: 't', troops: [{ troopId: 'ancestral_guide', count: 569 }, { troopId: 'gargoyle_demon', count: 1 }, { troopId: 'cultist_archer', count: 99 }] };
  it('plans only with troops the player has at least that many of', () => {
    const o = planOptions({ ...DEFAULT_SETTINGS, minOwned: 100 }, roster);
    expect(o.owned).toEqual({ ancestral_guide: 569 });
  });
  it('keeps every owned troop at the default', () => {
    expect(Object.keys(planOptions(DEFAULT_SETTINGS, roster).owned!)).toHaveLength(3);
  });
  it('reads only a whole number in range from disk', () => {
    expect(parseSettings({ minOwned: 100 }).minOwned).toBe(100);
    for (const bad of [0, -5, 2.5, '100', 1e9]) expect(parseSettings({ minOwned: bad }).minOwned).toBe(1);
  });
});

describe('parsePanelScales', () => {
  it('keeps the sizes measured per capture size and drops what is not one', () => {
    expect(parsePanelScales({ '1920x1080': 0.5, '2560x1440': 0.667, bad: 0.5, '800x600': 'x', '1x1': 99 })).toEqual({ '1920x1080': 0.5, '2560x1440': 0.667 });
    expect([parsePanelScales(null), parsePanelScales([1]), parsePanelScales('x')]).toEqual([{}, {}, {}]);
  });
});
