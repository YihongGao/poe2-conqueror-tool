import { FACTIONS, type Faction, type Lang } from '../core/types';
import { acceleratorFromKey, ENABLED_LANGS, type Settings } from '../shared/settings';
import { t } from '../shared/strings';
import { h } from './dom';

export interface SettingsOpts {
  settings: Settings;
  onSave: (s: Settings) => void;
  onCancel: () => void;
  error: string | null;
}

export function renderSettings(o: SettingsOpts): HTMLElement {
  const lang = o.settings.language;
  const draft: Settings = { ...o.settings };

  const hotkey = h('input', { class: 'hotkey', type: 'text', readonly: true, value: draft.hotkey });
  hotkey.addEventListener('keydown', (e) => {
    e.preventDefault();
    const accel = acceleratorFromKey(e);
    if (accel) {
      draft.hotkey = accel;
      hotkey.value = accel;
    }
  });

  const faction = h('select', { class: 'select' });
  for (const f of ['all', ...FACTIONS.filter((x) => x !== 'none')] as (Faction | 'all')[]) {
    faction.append(h('option', { value: f, selected: f === draft.myFaction }, t(lang, `faction.${f}`)));
  }
  faction.addEventListener('change', () => (draft.myFaction = faction.value as Faction | 'all'));

  const neutral = h('input', { type: 'checkbox', checked: draft.excludeNeutral });
  neutral.addEventListener('change', () => (draft.excludeNeutral = neutral.checked));

  const useRoster = h('input', { type: 'checkbox', checked: draft.useRoster });
  useRoster.addEventListener('change', () => (draft.useRoster = useRoster.checked));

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
    h('div', { class: 'muted small' }, t(lang, 'settings.hotkeyHint')),
    h('label', { class: 'field' }, t(lang, 'settings.faction'), faction),
    h('label', { class: 'field check' }, neutral, t(lang, 'settings.excludeNeutral')),
    h('label', { class: 'field check' }, useRoster, t(lang, 'option.useRoster')),
    h('label', { class: 'field check' }, split, t(lang, 'settings.splitStacks')),
    h('label', { class: 'field' }, t(lang, 'settings.language'), language),
    o.error && h('div', { class: 'error' }, o.error),
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: o.onCancel }, t(lang, 'settings.cancel')), h('button', { class: 'btn primary', onclick: () => o.onSave(draft) }, t(lang, 'settings.save'))),
  );
}
