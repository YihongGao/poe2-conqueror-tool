// The troop picker for one enemy slot: a search box, a portrait grid and a count input.
import type { Lang, Troop } from '../core/types';
import { t } from '../shared/strings';
import { h, portraitUrl } from './dom';

/** Matches the query against every language's name and the mod text, case-insensitive. */
export function matchTroop(tr: Troop, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [...Object.values(tr.name), ...Object.values(tr.mods).flat(), tr.id].join('\n').toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

/** Enemy stacks run to thousands (3,818 seen); this leaves room for more. */
export const MAX_COUNT = 99_999;
export const clampCount = (n: number): number => (Number.isFinite(n) ? Math.min(MAX_COUNT, Math.max(1, Math.round(n))) : 1);

export interface PickerOpts {
  lang: Lang;
  troops: Troop[];
  current: { troopId: string; count: number } | null;
  onPick: (troopId: string, count: number) => void;
  onCount: (count: number) => void;
  onClear: () => void;
  onClose: () => void;
}

export function renderPicker(o: PickerOpts): HTMLElement {
  let count = o.current?.count ?? 1;
  const grid = h('div', { class: 'picker-grid' });
  const search = h('input', { class: 'search', type: 'text', placeholder: t(o.lang, 'picker.search'), spellcheck: false });
  const countInput = h('input', { class: 'count-input', type: 'number', min: 1, max: MAX_COUNT, value: count });
  countInput.addEventListener('input', () => {
    count = clampCount(countInput.valueAsNumber);
    if (o.current) o.onCount(count);
  });

  const fill = () => {
    grid.replaceChildren();
    const hits = o.troops.filter((tr) => matchTroop(tr, search.value));
    if (hits.length === 0) grid.append(h('div', { class: 'muted pad' }, t(o.lang, 'picker.noMatch')));
    for (const tr of hits) {
      grid.append(
        h(
          'button',
          { class: `pick${o.current?.troopId === tr.id ? ' selected' : ''}`, title: tr.mods[o.lang].join('\n'), onclick: () => o.onPick(tr.id, count) },
          h('img', { class: 'portrait small', src: portraitUrl(tr.portrait), alt: '', draggable: false }),
          h('span', {}, tr.name[o.lang]),
        ),
      );
    }
  };
  search.addEventListener('input', fill);
  fill();

  const box = h(
    'div',
    { class: 'picker' },
    h(
      'div',
      { class: 'picker-head' },
      h('span', { class: 'section-title gold' }, t(o.lang, 'picker.title')),
      search,
      h('label', { class: 'count-label' }, t(o.lang, 'picker.count'), countInput),
      h('button', { class: 'btn', onclick: o.onClear }, t(o.lang, 'picker.clear')),
      h('button', { class: 'btn primary', onclick: o.onClose }, t(o.lang, 'picker.done')),
    ),
    grid,
  );
  queueMicrotask(() => search.focus());
  return box;
}
