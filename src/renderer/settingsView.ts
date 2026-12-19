import { FACTIONS, type Faction, type Lang } from '../core/types';
import { acceleratorFromKey, ENABLED_LANGS, MAX_MIN_OWNED, type Settings } from '../shared/settings';
import type { AppInfo, UpdateStatus } from '../shared/ipc';
import { t } from '../shared/strings';
import { EDITION_KEY, updateLine } from '../shared/update';
import { h } from './dom';

export interface SettingsOpts {
  settings: Settings;
  onSave: (s: Settings) => void;
  onCancel: () => void;
  error: string | null;
  /** The version and update section, drawn above the buttons. */
  about: HTMLElement | null;
}

export function renderSettings(o: SettingsOpts): HTMLElement {
  const lang = o.settings.language;
  const draft: Settings = { ...o.settings };

  // Click a field, then press the new keys. The toggle key may be cleared with Delete or Backspace.
  const keyField = (field: 'hotkey' | 'toggleHotkey', clearable: boolean) => {
    const input = h('input', { class: 'hotkey', type: 'text', readonly: true, value: draft[field] || t(lang, 'settings.noKey') });
    input.addEventListener('keydown', (e) => {
      e.preventDefault();
      const bare = !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
      if (clearable && bare && (e.code === 'Delete' || e.code === 'Backspace')) {
        draft[field] = '';
        input.value = t(lang, 'settings.noKey');
        return;
      }
      const accel = acceleratorFromKey(e);
      if (accel) {
        draft[field] = accel;
        input.value = accel;
      }
    });
    return input;
  };
  const hotkey = keyField('hotkey', false);
  const toggleHotkey = keyField('toggleHotkey', true);

  const faction = h('select', { class: 'select' });
  for (const f of ['all', ...FACTIONS.filter((x) => x !== 'none')] as (Faction | 'all')[]) {
    faction.append(h('option', { value: f, selected: f === draft.myFaction }, t(lang, `faction.${f}`)));
  }
  faction.addEventListener('change', () => (draft.myFaction = faction.value as Faction | 'all'));

  const neutral = h('input', { type: 'checkbox', checked: draft.excludeNeutral });
  neutral.addEventListener('change', () => (draft.excludeNeutral = neutral.checked));

  const useRoster = h('input', { type: 'checkbox', checked: draft.useRoster });
  useRoster.addEventListener('change', () => (draft.useRoster = useRoster.checked));

  const minOwned = h('input', { class: 'select num', type: 'number', min: '1', max: String(MAX_MIN_OWNED), step: '1', value: String(draft.minOwned) });
  minOwned.addEventListener('change', () => {
    const n = Math.round(Number(minOwned.value));
    draft.minOwned = Number.isFinite(n) ? Math.min(MAX_MIN_OWNED, Math.max(1, n)) : 1;
    minOwned.value = String(draft.minOwned);
  });

  const split = h('input', { type: 'checkbox', checked: draft.splitStacks });
  split.addEventListener('change', () => (draft.splitStacks = split.checked));

  const language = h('select', { class: 'select' });
  for (const l of ['tw', 'cn', 'en'] as Lang[]) {
    language.append(h('option', { value: l, selected: l === draft.language, disabled: !ENABLED_LANGS.includes(l) }, t(lang, `lang.${l}`)));
  }
  language.addEventListener('change', () => (draft.language = language.value as Lang));

  return h(
    'div',
    { class: 'settings' },
    h('div', { class: 'section-title gold' }, t(lang, 'settings.title')),
    h('label', { class: 'field' }, t(lang, 'settings.hotkey'), hotkey),
    h('label', { class: 'field' }, t(lang, 'settings.toggleHotkey'), toggleHotkey),
    h('div', { class: 'muted small' }, t(lang, 'settings.hotkeyHint')),
    h('label', { class: 'field' }, t(lang, 'settings.faction'), faction),
    h('label', { class: 'field check' }, neutral, t(lang, 'settings.excludeNeutral')),
    h('label', { class: 'field check' }, useRoster, t(lang, 'option.useRoster')),
    h('label', { class: 'field' }, t(lang, 'settings.minOwned'), minOwned),
    h('div', { class: 'muted small' }, t(lang, 'settings.minOwnedHint')),
    h('label', { class: 'field check' }, split, t(lang, 'settings.splitStacks')),
    h('label', { class: 'field' }, t(lang, 'settings.language'), language),
    o.about,
    o.error && h('div', { class: 'error' }, o.error),
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: o.onCancel }, t(lang, 'settings.cancel')), h('button', { class: 'btn primary', onclick: () => o.onSave(draft) }, t(lang, 'settings.save'))),
  );
}

/** The version line and the update check; `set` redraws it when the main process reports a new status. */
export function renderAbout(lang: Lang, info: AppInfo, onCheck: () => void, onApply: () => void): { el: HTMLElement; set(s: UpdateStatus): void } {
  const status = h('span', { class: 'update-status muted' });
  const check = h('button', { class: 'btn', onclick: onCheck }, t(lang, 'update.check'));
  const action = h('button', { class: 'btn primary', onclick: onApply });
  const set = (s: UpdateStatus): void => {
    const line = updateLine(s);
    status.textContent = line.key ? t(lang, line.key, { version: line.version ?? '' }) : '';
    check.disabled = !line.canCheck;
    action.hidden = line.action === null;
    if (line.action) action.textContent = t(lang, line.action === 'restart' ? 'update.restart' : 'update.download');
  };
  set(info.update);
  const el = h(
    'div',
    { class: 'about' },
    h('div', { class: 'field' }, h('span', {}, `${t(lang, 'settings.about')} v${info.version}（${t(lang, EDITION_KEY[info.edition])}）`), check),
    h('div', { class: 'about-update' }, status, action),
  );
  return { el, set };
}
