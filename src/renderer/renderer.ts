import { computeCounterPlan } from '../core/engine';
import { slotKey, type CounterPlan, type EnemyArmy, type Lang, type PlanOptions, type Troop } from '../core/types';
import { TROOPS } from '../shared/troops';
import { clampPanel, placePanel, type Size } from '../shared/geometry';
import type { Api, AppInfo, ResultPayload, ShowEvent, UpdateStatus } from '../shared/ipc';
import { DEFAULT_SETTINGS, MAX_MIN_OWNED, type Settings } from '../shared/settings';
import { t, type StringKey } from '../shared/strings';
import { h } from './dom';
import { clampCount, renderPicker } from './picker';
import { renderAbout, renderSettings } from './settingsView';
import { updateLine, updatePrompt } from '../shared/update';
import { renderBody, renderRoster, rosterGuide } from './view';
import { ownedMap, planOptions, type SavedRoster } from '../shared/roster';

declare global {
  interface Window {
    api: Api;
  }
}

const TROOP_BY_ID = new Map<string, Troop>(TROOPS.map((x) => [x.id, x]));
const api = window.api;
const root = document.getElementById('root')!;

let lang: Lang = DEFAULT_SETTINGS.language;
/** The document's language picks the font (style.css) and how text breaks. */
const setLang = (l: Lang): void => {
  lang = l;
  document.documentElement.lang = l === 'en' ? 'en' : l === 'cn' ? 'zh-Hans' : 'zh-Hant';
};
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
/** The version whose update bar the player put off with 稍後; it comes back after a restart or for a newer version. */
let putOff: string | null = null;
/** What a check started from the header's version found; shown in place of the header hint for a while. */
let updateNote: string | null = null;
let updateNoteTimer: ReturnType<typeof setTimeout> | undefined;
const UPDATE_NOTE_MS = 4000;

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

type PosKey = 'panelPos' | 'settingsPos';

/** Drag a panel by its header and remember where under `key`; double-click forgets it, and `reset` puts the panel back. */
function draggable(panel: HTMLElement, handle: HTMLElement, key: PosKey, reset: () => void): void {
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
      rememberUi({ [key]: { x: panel.offsetLeft, y: panel.offsetTop } });
      const r = panel.getBoundingClientRect();
      if (u.clientX < r.left || u.clientX > r.right || u.clientY < r.top || u.clientY > r.bottom) api.setInteractive(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
  handle.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    rememberUi({ [key]: null });
    reset();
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

/** Says at the top of the panel that a newer version is out, and lets the player take it now or later. */
function updateBar(): HTMLElement | null {
  const p = appInfo && updatePrompt(appInfo.update, appInfo.edition, putOff);
  if (!p?.key) return null;
  const version = p.version ?? '';
  return h(
    'div',
    { class: 'update-bar' },
    h('span', {}, t(lang, p.key, { version, percent: p.percent ?? 0 })),
    p.action && h('button', { class: 'btn primary', onclick: () => api.applyUpdate() }, t(lang, p.action === 'install' ? 'update.install' : 'update.download')),
    p.action && h('button', { class: 'btn', onclick: () => ((putOff = version), refreshUpdateBar()) }, t(lang, 'prompt.later')),
  );
}

function headerHint(): string {
  return updateNote ?? (timingText || t(lang, 'header.hint', { toggle: settings.toggleHotkey || 'Esc' }));
}

function setUpdateNote(note: string | null): void {
  updateNote = note;
  const hint = root.querySelector('main.panel:not(.settings-panel) > header .hint');
  if (hint) hint.textContent = headerHint();
}

/** The header's version, clicked: checks now and says what it found; a newer version also brings back the update bar. */
async function checkFromHeader(): Promise<void> {
  if (!appInfo) return;
  clearTimeout(updateNoteTimer);
  putOff = null;
  setUpdateNote(t(lang, 'update.checking'));
  const s = await api.checkUpdate();
  appInfo = { ...appInfo, update: s };
  const line = updateLine(s, appInfo.edition);
  setUpdateNote(line.key ? t(lang, line.key, { version: line.version ?? '', percent: line.percent ?? 0 }) : null);
  refreshUpdateBar();
  updateNoteTimer = setTimeout(() => setUpdateNote(null), UPDATE_NOTE_MS);
}

/** Redraws the update bar of the panel on show, as the download moves on. */
function refreshUpdateBar(): void {
  const header = root.querySelector('main.panel:not(.settings-panel) > header');
  if (!header) return;
  header.parentElement!.querySelector(':scope > .update-bar')?.remove();
  const bar = updateBar();
  if (bar) header.after(bar);
}

function frame(...children: (Node | null)[]): HTMLElement {
  const analyzeBtn = h('button', { class: 'btn primary analyze-btn', title: t(lang, 'analyze.title', { hotkey: settings.hotkey }), onclick: () => api.analyze() }, t(lang, 'analyze.button'));
  const settingsBtn = h('button', { class: 'hdr-btn', title: t(lang, 'header.settings'), onclick: () => showSettings(null) }, '⚙');
  const closeBtn = h('button', { class: 'hdr-btn', title: t(lang, 'header.close'), onclick: () => api.hide() }, '×');
  const versionBtn = appInfo && h('button', { class: 'hdr-version', title: t(lang, 'update.check'), onclick: () => void checkFromHeader() }, `v${appInfo.version}`);
  const header = h('header', { title: t(lang, 'header.dragHint') }, sheetTabs(), h('span', { class: 'hint' }, headerHint()), versionBtn, analyzeBtn, settingsBtn, closeBtn);
  const panel = interactive(h('main', { class: 'panel' }, header, updateBar(), ...children));
  draggable(panel, header, 'panelPos', () => place(panel));
  return panel;
}

/** The roster filter right in the result panel, so a forgotten setting is one change away. Without a roster there is nothing to filter. */
function optionBar(): HTMLElement | null {
  return roster && h('div', { class: 'opt-bar' }, minOwnedField());
}

/** 只用數量至少 N 隻的兵種: a troop the player has fewer of is left out of the plan. */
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
    needRoster: needRoster(),
    onGoRoster: goRoster,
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

/** Plans use only the roster, so with nothing remembered they wait for one. */
const needRoster = (): boolean => !roster;

function goRoster(): void {
  sheet = 'roster';
  pickerSlot = null;
  render();
}

/** 清除兵種庫: plans draw from every troop again, and the roster sheet asks for a new read. */
async function forgetRoster(): Promise<void> {
  await api.clearRoster();
  roster = null;
  options = planOptions(settings, null);
  skip = {};
  if (hasResult) recompute();
  render();
}

/** Redraw the boards and lists only, so an open picker keeps its focus while a count changes. */
function refreshBody(): void {
  const next = makeBody();
  bodyEl?.replaceWith(next);
  bodyEl = next;
}

/** A sheet with nothing to show yet: what to open in the game, and the button that reads it. */
const emptySheet = (key: StringKey): HTMLElement =>
  h(
    'div',
    { class: 'body empty-sheet' },
    h('div', { class: 'muted' }, t(lang, key, { hotkey: settings.hotkey })),
    h('button', { class: 'btn primary analyze-big', onclick: () => api.analyze() }, t(lang, 'analyze.big', { hotkey: settings.hotkey })),
  );

function render(): void {
  let panel: HTMLElement;
  if (sheet === 'roster') {
    bodyEl = null;
    panel = frame(roster ? renderRoster(lang, TROOP_BY_ID, roster, settings.minOwned, () => void forgetRoster()) : emptySheet('roster.none'));
  } else if (!hasResult) {
    bodyEl = null;
    panel = frame(optionBar(), needRoster() ? h('div', { class: 'body' }, rosterGuide(lang, goRoster)) : emptySheet('plan.none'));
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

function showMessage(key: StringKey, detail?: string, action?: 'frame'): void {
  const offer =
    action === 'frame' &&
    h('div', { class: 'toast-action' }, h('span', { class: 'muted' }, t(lang, 'frame.ask')), h('button', { class: 'frame-btn', onclick: () => api.startFrame() }, t(lang, 'frame.button')));
  const toast = h('div', { class: 'toast' }, t(lang, key), detail && h('div', { class: 'muted small' }, detail), offer);
  root.replaceChildren(offer ? interactive(toast) : toast);
  api.setInteractive(false);
}

/** The captured screen, frozen, to drag a box on round the enemy grid; the box goes to main in window DIP. */
function showFrame(image: string): void {
  const box = h('div', { class: 'frame-box' });
  box.hidden = true;
  const layer = h('div', { class: 'frame-layer' }, h('img', { class: 'frame-shot', src: image, draggable: 'false' }), h('div', { class: 'frame-guide' }, t(lang, 'frame.guide')), box);
  let start: { x: number; y: number } | null = null;
  const rect = (e: MouseEvent) => ({ x: Math.min(start!.x, e.clientX), y: Math.min(start!.y, e.clientY), width: Math.abs(e.clientX - start!.x), height: Math.abs(e.clientY - start!.y) });
  layer.addEventListener('mousedown', (e) => {
    start = { x: e.clientX, y: e.clientY };
    box.hidden = false;
    Object.assign(box.style, { left: `${e.clientX}px`, top: `${e.clientY}px`, width: '0', height: '0' });
  });
  layer.addEventListener('mousemove', (e) => {
    if (!start) return;
    const r = rect(e);
    Object.assign(box.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` });
  });
  layer.addEventListener('mouseup', (e) => {
    if (!start) return;
    const r = rect(e);
    start = null;
    // A click with no drag is no box: draw again.
    if (r.width < 20 || r.height < 20) return void (box.hidden = true);
    api.framed(r);
  });
  root.replaceChildren(layer);
}

function showSettings(error: string | null): void {
  pickerSlot = null;
  const about = appInfo && renderAbout(lang, appInfo, () => void api.checkUpdate(), () => api.applyUpdate());
  const panel = interactive(
    h(
      'main',
      { class: 'panel settings-panel' },
      h('header', { title: t(lang, 'header.dragSettings') }, h('span', { class: 'title' }, t(lang, 'settings.title'))),
      renderSettings({
        settings,
        error,
        about: about?.el ?? null,
        onCancel: () => api.hide(),
        onSave: async (next) => {
          // Where the panels sit is the renderer's, not the form's: a drag since the form opened must not be undone.
          const res = await api.saveSettings({ ...next, panelPos: settings.panelPos, settingsPos: settings.settingsPos, detailsOpen: settings.detailsOpen });
          settings = res.settings;
          setLang(settings.language);
          if (!res.ok) return showSettings(res.error ? t(lang, res.error) : null);
          options = planOptions(settings, roster);
          api.hide();
        },
      }),
    ),
  );
  root.replaceChildren(panel);
  showUpdate = about?.set ?? null;
  const placeSettings = (): void => {
    const size = { width: panel.offsetWidth, height: panel.offsetHeight };
    const centre = { x: Math.max(8, (screen.width - size.width) / 2), y: Math.max(8, screen.height * 0.2) };
    const pos = clampPanel(settings.settingsPos ?? centre, size, screen);
    panel.style.left = `${pos.x}px`;
    panel.style.top = `${pos.y}px`;
  };
  draggable(panel, panel.querySelector('header')!, 'settingsPos', placeSettings);
  placeSettings();
}

api.onUpdate((s) => {
  if (appInfo) appInfo = { ...appInfo, update: s };
  showUpdate?.(s);
  refreshUpdateBar();
});

api.onShow(async (ev: ShowEvent) => {
  screen = { width: window.innerWidth, height: window.innerHeight };
  showUpdate = null;
  if (ev.kind === 'message') showMessage(ev.key, ev.detail, ev.action);
  else if (ev.kind === 'frame') showFrame(ev.image);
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
  setLang(s.language);
  options = planOptions(s, roster);
  api.ready();
});
