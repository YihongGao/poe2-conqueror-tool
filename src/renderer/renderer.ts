import { computeCounterPlan } from '../core/engine';
import { FACTIONS, slotKey, type CounterPlan, type EnemyArmy, type Faction, type Lang, type PlanOptions, type Troop, type TroopTable } from '../core/types';
import troopData from '../../data/troops.json';
import { clampPanel, placePanel, type Size } from '../shared/geometry';
import type { Api, AppInfo, ResultPayload, ShowEvent, UpdateStatus } from '../shared/ipc';
import { DEFAULT_SETTINGS, MAX_MIN_OWNED, type Settings } from '../shared/settings';
import { t, type StringKey } from '../shared/strings';
import { h } from './dom';
import { clampCount, renderPicker } from './picker';
import { renderAbout, renderSettings } from './settingsView';
import { renderBody, renderRoster } from './view';
import { ownedMap, planOptions, type SavedRoster } from '../shared/roster';

declare global {
  interface Window {
    api: Api;
  }
}

const TROOPS = (troopData as TroopTable).troops;
const TROOP_BY_ID = new Map<string, Troop>(TROOPS.map((x) => [x.id, x]));
const api = window.api;
const root = document.getElementById('root')!;

let lang: Lang = DEFAULT_SETTINGS.language;
let settings: Settings = DEFAULT_SETTINGS;
let army: EnemyArmy = [];
let confidence: (number | null)[] = [];
let plan: CounterPlan | null = null;
let roster: SavedRoster | null = null;
let options: PlanOptions = planOptions(DEFAULT_SETTINGS, null);
let screen: Size = { width: window.innerWidth, height: window.innerHeight };
let anchor: ResultPayload['panel'] = null;
let timingText = '';
let pickerSlot: number | null = null;
/** Troops the player turned down per formation slot (換一個); a new read of the enemy forgets them. */
let skip: Record<string, string[]> = {};
/** What the 需求 box of the battle on screen asks for; the player can flip the Siege Weapon if it was misread. */
let battle: { minPower: number | null; siege: boolean } = { minPower: null, siege: false };
let appInfo: AppInfo | null = null;
/** Redraws the open settings panel's update line; null when the panel is closed. */
let showUpdate: ((s: UpdateStatus) => void) | null = null;

type Sheet = 'plan' | 'roster';
/** The tab on show; the toggle key brings back the one the player left. */
let sheet: Sheet = 'plan';
let hasResult = false;
let dragging = false;

/** Saves a UI choice (panel position, details open) without redrawing. */
function rememberUi(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch };
  void api.saveSettings(settings).then((res) => (settings = res.settings));
}

/** Drag the panel by its header; double-click puts it back beside the enemy popup. */
function draggable(panel: HTMLElement, handle: HTMLElement): void {
  handle.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button') || e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    const dx = e.clientX - panel.offsetLeft;
    const dy = e.clientY - panel.offsetTop;
    const size = { width: panel.offsetWidth, height: panel.offsetHeight };
    const move = (m: PointerEvent): void => {
      const p = clampPanel({ x: m.clientX - dx, y: m.clientY - dy }, size, screen);
      panel.style.left = `${p.x}px`;
      panel.style.top = `${p.y}px`;
    };
    const up = (u: PointerEvent): void => {
      move(u); // the last moves may have been coalesced away
      dragging = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      rememberUi({ panelPos: { x: panel.offsetLeft, y: panel.offsetTop } });
      const r = panel.getBoundingClientRect();
      if (u.clientX < r.left || u.clientX > r.right || u.clientY < r.top || u.clientY > r.bottom) api.setInteractive(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
  handle.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    rememberUi({ panelPos: null });
    place(panel);
  });
}

/** While the pointer is over a panel the window takes clicks; elsewhere they pass to the game. */
function interactive(el: HTMLElement): HTMLElement {
  el.addEventListener('mouseenter', () => api.setInteractive(true));
  el.addEventListener('mouseleave', () => !dragging && api.setInteractive(false));
  return el;
}

/**
 * Where the player left the panel, else beside the enemy popup (top centre before the first one).
 * A panel that grew (details opened, another tab) moves up to fit on screen; the saved spot is kept.
 */
function place(panel: HTMLElement): void {
  const size = { width: panel.offsetWidth, height: panel.offsetHeight };
  const pos = settings.panelPos ? clampPanel(settings.panelPos, size, screen) : placePanel(anchor, size, screen);
  pos.y = Math.max(0, Math.min(pos.y, screen.height - size.height - 8));
  panel.style.left = `${pos.x}px`;
  panel.style.top = `${pos.y}px`;
}

function sheetTabs(): HTMLElement {
  const tab = (s: Sheet, key: StringKey) =>
    h('button', { class: `tab${sheet === s ? ' on' : ''}`, 'aria-pressed': String(sheet === s), onclick: () => sheet !== s && ((sheet = s), (pickerSlot = null), render()) }, t(lang, key));
  return h('nav', { class: 'tabs' }, tab('plan', 'sheet.plan'), tab('roster', 'sheet.roster'));
}

function frame(...children: (Node | null)[]): HTMLElement {
  const settingsBtn = h('button', { class: 'hdr-btn', title: t(lang, 'header.settings'), onclick: () => showSettings(null) }, '⚙');
  const closeBtn = h('button', { class: 'hdr-btn', title: t(lang, 'header.close'), onclick: () => api.hide() }, '×');
  const hint = timingText || t(lang, 'header.hint', { toggle: settings.toggleHotkey || 'Esc' });
  const header = h('header', { title: t(lang, 'header.dragHint') }, sheetTabs(), h('span', { class: 'hint' }, hint), settingsBtn, closeBtn);
  const panel = interactive(h('main', { class: 'panel' }, header, ...children));
  draggable(panel, header);
  return panel;
}

/** My faction, the neutral filter and the roster filter, right in the result panel: a forgotten setting is one click away. */
function optionBar(): HTMLElement {
  const factions = ['all', ...FACTIONS.filter((f) => f !== 'none')] as (Faction | 'all')[];
  const chip = (label: string, on: boolean, patch: Partial<Settings>) =>
    h('button', { class: `opt-chip${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => void applySettings(patch) }, `${on && patch.myFaction === undefined ? '✓ ' : ''}${label}`);
  return h(
    'div',
    { class: 'opt-bar' },
    h('span', { class: 'opt-label' }, t(lang, 'settings.faction')),
    ...factions.map((f) => chip(t(lang, `faction.${f}`), settings.myFaction === f, { myFaction: f })),
    h('span', { class: 'opt-sep' }),
    chip(t(lang, 'settings.excludeNeutral'), settings.excludeNeutral, { excludeNeutral: !settings.excludeNeutral }),
    roster && chip(t(lang, 'option.useRoster'), settings.useRoster, { useRoster: !settings.useRoster }),
    roster && settings.useRoster && minOwnedField(),
  );
}

/** 至少 N 隻 beside the roster chip: a troop the player has fewer of is left out of the plan. */
function minOwnedField(): HTMLElement {
  const input = h('input', { class: 'opt-num', type: 'number', min: '1', max: String(MAX_MIN_OWNED), step: '1', value: String(settings.minOwned), title: t(lang, 'settings.minOwnedHint') });
  input.addEventListener('change', () => {
    const n = Math.round(Number(input.value));
    void applySettings({ minOwned: Number.isFinite(n) ? Math.min(MAX_MIN_OWNED, Math.max(1, n)) : 1 });
  });
  input.addEventListener('keydown', (e) => e.key === 'Enter' && input.blur());
  return h('label', { class: 'opt-label' }, t(lang, 'option.minOwnedBefore'), input, t(lang, 'option.minOwnedAfter'));
}

/** Re-plans the army on screen and keeps the choice for the next hotkey press. */
async function applySettings(patch: Partial<Settings>): Promise<void> {
  settings = { ...settings, ...patch };
  options = planOptions(settings, roster);
  recompute();
  timingText = '';
  render();
  const res = await api.saveSettings(settings);
  settings = res.settings;
}

function recompute(): void {
  try {
    plan = computeCounterPlan(army, TROOPS, { ...options, skip, siege: battle.siege });
  } catch (e) {
    console.error('recompute failed', e);
  }
}

function setSlot(i: number, v: { troopId: string; count: number } | null): void {
  army = army.map((s, k) => (k === i ? v : s));
  confidence = confidence.map((c, k) => (k === i ? null : c));
  recompute();
  timingText = '';
}

let bodyEl: HTMLElement | null = null;
const makeBody = (): HTMLElement =>
  renderBody({
    lang,
    troops: TROOP_BY_ID,
    army,
    confidence,
    plan,
    owned: roster ? ownedMap(roster) : null,
    onEditSlot: (i) => ((pickerSlot = i), render()),
    detailsOpen: settings.detailsOpen,
    skipped: (row, col) => skip[slotKey(row, col)]?.length ?? 0,
    onNext: (row, col, troopId) => {
      const k = slotKey(row, col);
      skip = { ...skip, [k]: [...(skip[k] ?? []), troopId] };
      recompute();
      render();
    },
    onRestore: (row, col) => {
      const { [slotKey(row, col)]: _, ...rest } = skip;
      skip = rest;
      recompute();
      render();
    },
    minPower: battle.minPower,
    siege: battle.siege,
    onToggleSiege: () => {
      battle = { ...battle, siege: !battle.siege };
      recompute();
      render();
    },
    onToggleDetails: () => {
      rememberUi({ detailsOpen: !settings.detailsOpen });
      render();
    },
  });

/** Redraw the boards and lists only, so an open picker keeps its focus while a count changes. */
function refreshBody(): void {
  const next = makeBody();
  bodyEl?.replaceWith(next);
  bodyEl = next;
}

const emptySheet = (key: StringKey): HTMLElement => h('div', { class: 'body' }, h('div', { class: 'muted pad' }, t(lang, key, { hotkey: settings.hotkey })));

function render(): void {
  let panel: HTMLElement;
  if (sheet === 'roster') {
    bodyEl = null;
    panel = frame(roster ? renderRoster(lang, TROOP_BY_ID, roster, settings.minOwned) : emptySheet('roster.none'));
  } else if (!hasResult) {
    bodyEl = null;
    panel = frame(optionBar(), emptySheet('plan.none'));
  } else {
    bodyEl = makeBody();
    panel = frame(optionBar(), bodyEl);
  }
  if (sheet === 'plan' && hasResult && pickerSlot !== null) {
    const i = pickerSlot;
    panel.append(
      renderPicker({
        lang,
        troops: TROOPS,
        current: army[i],
        onPick: (troopId, count) => {
          setSlot(i, { troopId, count: clampCount(count) });
          pickerSlot = null;
          render();
        },
        onCount: (count) => {
          const cur = army[i];
          if (cur) {
            setSlot(i, { troopId: cur.troopId, count });
            refreshBody();
          }
        },
        onClear: () => {
          setSlot(i, null);
          pickerSlot = null;
          render();
        },
        onClose: () => ((pickerSlot = null), render()),
      }),
    );
  }
  root.replaceChildren(panel);
  place(panel);
}

function showMessage(key: StringKey, detail?: string): void {
  const toast = h('div', { class: 'toast' }, t(lang, key), detail && h('div', { class: 'muted small' }, detail));
  root.replaceChildren(toast);
  api.setInteractive(false);
}

function showSettings(error: string | null): void {
  pickerSlot = null;
  const about = appInfo && renderAbout(lang, appInfo, () => void api.checkUpdate(), () => api.applyUpdate());
  const panel = interactive(
    h(
      'main',
      { class: 'panel settings-panel' },
      renderSettings({
        settings,
        error,
        about: about?.el ?? null,
        onCancel: () => api.hide(),
        onSave: async (next) => {
          const res = await api.saveSettings(next);
          settings = res.settings;
          lang = settings.language;
          if (!res.ok) return showSettings(res.error ? t(lang, res.error) : null);
          options = planOptions(settings, roster);
          api.hide();
        },
      }),
    ),
  );
  root.replaceChildren(panel);
  showUpdate = about?.set ?? null;
  panel.style.left = `${Math.max(8, (screen.width - panel.offsetWidth) / 2)}px`;
  panel.style.top = `${Math.max(8, screen.height * 0.2)}px`;
}

api.onUpdate((s) => {
  if (appInfo) appInfo = { ...appInfo, update: s };
  showUpdate?.(s);
});

api.onShow(async (ev: ShowEvent) => {
  screen = { width: window.innerWidth, height: window.innerHeight };
  showUpdate = null;
  if (ev.kind === 'message') showMessage(ev.key, ev.detail);
  else if (ev.kind === 'settings') showSettings(null);
  else if (ev.kind === 'roster') {
    roster = ev.roster;
    sheet = 'roster';
    pickerSlot = null;
    timingText = '';
    render();
  } else if (ev.kind === 'reshow') {
    if (!hasResult && roster) sheet = 'roster';
    render();
  } else {
    const r = ev.result;
    army = r.army;
    confidence = r.confidence;
    plan = r.plan;
    options = r.options;
    roster = r.roster;
    anchor = r.panel;
    hasResult = true;
    skip = {};
    battle = { minPower: r.minPower, siege: r.siege };
    sheet = 'plan';
    pickerSlot = null;
    timingText = r.timings ? t(lang, 'timing.total', { ms: Math.round(r.timings.totalMs) }) : '';
    render();
  }
  await Promise.all(Array.from(document.images).map((i) => i.decode().catch(() => undefined)));
  if (ev.kind === 'result' || ev.kind === 'roster' || ev.kind === 'reshow') render(); // re-place now the images have their final size
  api.rendered();
});

window.addEventListener('keydown', (e) => e.key === 'Escape' && api.hide());

void Promise.all([api.getSettings(), api.appInfo()]).then(([s, info]) => {
  appInfo = info;
  settings = s;
  lang = s.language;
  options = planOptions(s, roster);
  api.ready();
});
