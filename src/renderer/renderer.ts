import { computeCounterPlan } from '../core/engine';
import { FACTIONS, type CounterPlan, type EnemyArmy, type Faction, type Lang, type PlanOptions, type Troop, type TroopTable } from '../core/types';
import troopData from '../../data/troops.json';
import { placePanel, type Size } from '../shared/geometry';
import type { Api, AppInfo, ResultPayload, ShowEvent, UpdateStatus } from '../shared/ipc';
import { DEFAULT_SETTINGS, type Settings } from '../shared/settings';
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
let appInfo: AppInfo | null = null;
/** Redraws the open settings panel's update line; null when the panel is closed. */
let showUpdate: ((s: UpdateStatus) => void) | null = null;

/** While the pointer is over a panel the window takes clicks; elsewhere they pass to the game. */
function interactive(el: HTMLElement): HTMLElement {
  el.addEventListener('mouseenter', () => api.setInteractive(true));
  el.addEventListener('mouseleave', () => api.setInteractive(false));
  return el;
}

function frame(title: string, hint: StringKey, ...children: (Node | null)[]): HTMLElement {
  const settingsBtn = h('button', { class: 'hdr-btn', title: t(lang, 'header.settings'), onclick: () => showSettings(null) }, '⚙');
  const closeBtn = h('button', { class: 'hdr-btn', title: t(lang, 'header.close'), onclick: () => api.hide() }, '×');
  return interactive(
    h(
      'main',
      { class: 'panel' },
      h('header', {}, h('span', { class: 'title' }, title), h('span', { class: 'hint' }, timingText || t(lang, hint)), settingsBtn, closeBtn),
      ...children,
    ),
  );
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
  );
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
    plan = computeCounterPlan(army, TROOPS, options);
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
  renderBody({ lang, troops: TROOP_BY_ID, army, confidence, plan, owned: roster ? ownedMap(roster) : null, onEditSlot: (i) => ((pickerSlot = i), render()) });

/** Redraw the boards and lists only, so an open picker keeps its focus while a count changes. */
function refreshBody(): void {
  const next = makeBody();
  bodyEl?.replaceWith(next);
  bodyEl = next;
}

function render(): void {
  bodyEl = makeBody();
  const panel = frame(t(lang, 'header.title'), 'header.hint', optionBar(), bodyEl);
  if (pickerSlot !== null) {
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
  const pos = placePanel(anchor, { width: panel.offsetWidth, height: panel.offsetHeight }, screen);
  panel.style.left = `${pos.x}px`;
  panel.style.top = `${pos.y}px`;
}

function showMessage(key: StringKey, detail?: string): void {
  const toast = h('div', { class: 'toast' }, t(lang, key), detail && h('div', { class: 'muted small' }, detail));
  root.replaceChildren(toast);
  api.setInteractive(false);
}

function showRoster(r: SavedRoster): void {
  roster = r;
  pickerSlot = null;
  timingText = '';
  const panel = frame(t(lang, 'roster.title'), 'header.hintClose', renderRoster(lang, TROOP_BY_ID, r));
  panel.classList.add('roster-panel');
  root.replaceChildren(panel);
  const pos = placePanel(null, { width: panel.offsetWidth, height: panel.offsetHeight }, screen);
  panel.style.left = `${pos.x}px`;
  panel.style.top = `${pos.y}px`;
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
  else if (ev.kind === 'roster') showRoster(ev.roster);
  else {
    const r = ev.result;
    army = r.army;
    confidence = r.confidence;
    plan = r.plan;
    options = r.options;
    roster = r.roster;
    anchor = r.panel;
    pickerSlot = null;
    timingText = r.timings ? t(lang, 'timing.total', { ms: Math.round(r.timings.totalMs) }) : '';
    render();
  }
  await Promise.all(Array.from(document.images).map((i) => i.decode().catch(() => undefined)));
  if (ev.kind === 'result') render(); // re-place now the images have their final size
  else if (ev.kind === 'roster') showRoster(ev.roster);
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
