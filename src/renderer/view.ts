// Draws the result panel: enemy army, recommended formation, lists and the composition bar.
import type { CounterPlan, EnemyArmy, FormationRow, FormationSlot, ScoredTroop, Tag, Troop } from '../core/types';
import { noteText, t, type StringKey } from '../shared/strings';
import { SIEGE_COLUMNS } from '../core/engine';
import type { Lang } from '../core/types';
import type { SavedRoster } from '../shared/roster';
import { h, portraitUrl } from './dom';

/** Below this match confidence a slot is flagged for the player to check. */
export const LOW_CONFIDENCE = 0.6;
const LIST_CAP = 6;

const TAG_COLOR: Record<Tag, string> = {
  human: '#c9a463',
  undead: '#a06bd6',
  beast: '#6fbf73',
  gargantuan: '#e0584b',
  lightweight: '#4fb8c9',
  melee: '#8a93a6',
  ranged: '#5d7fd1',
};

export interface ViewCtx {
  lang: Lang;
  troops: Map<string, Troop>;
  army: EnemyArmy;
  confidence: (number | null)[];
  plan: CounterPlan | null;
  /** The player's troops from the last roster read, or null before the first one. */
  owned: Readonly<Record<string, number>> | null;
  onEditSlot: (index: number) => void;
  /** 推薦兵種, 輔助兵種, 避雷 and 敵方組成 are shown; folded by default to keep the panel short. */
  detailsOpen: boolean;
  onToggleDetails: () => void;
  /** How many troops the player turned down for a formation slot. */
  skipped: (row: FormationRow, col: number) => number;
  /** 換一個: turn down the slot's troop and show the next best. */
  onNext: (row: FormationRow, col: number, troopId: string) => void;
  /** 還原: forget the turned-down troops of a slot. */
  onRestore: (row: FormationRow, col: number) => void;
  /** The least 戰力 our side needs to attack, as the battle's 需求 box shows it; null when unread. */
  minPower: number | null;
  /** The battle requires a Siege Weapon (it takes back slot 1 or 2); the player can flip it. */
  siege: boolean;
  onToggleSiege: () => void;
  /** 只用我有的兵種 is on but there is no roster yet: no plan, only the way to the 兵種庫 sheet. */
  needRoster: boolean;
  onGoRoster: () => void;
}

/** In place of a plan while there is no roster: why, and the one click to the 兵種庫 sheet. */
export function rosterGuide(lang: Lang, onGoRoster: () => void): HTMLElement {
  return h(
    'div',
    { class: 'roster-guide' },
    h('div', {}, t(lang, 'plan.needRoster')),
    h('button', { class: 'btn primary analyze-big', onclick: onGoRoster }, t(lang, 'plan.goRoster')),
  );
}

function portrait(tr: Troop | undefined, cls = ''): HTMLElement {
  return tr ? h('img', { class: `portrait ${cls}`, src: portraitUrl(tr.portrait), alt: '', draggable: false }) : h('div', { class: `portrait empty ${cls}` });
}

function enemyBoard(c: ViewCtx): HTMLElement {
  const board = h('div', { class: 'board' });
  for (const [label, base] of [[t(c.lang, 'row.back'), 0], [t(c.lang, 'row.front'), 4]] as const) {
    board.append(h('div', { class: 'row-label' }, label));
    const row = h('div', { class: 'row' });
    for (let col = 0; col < 4; col++) {
      const i = base + col;
      const slot = c.army[i];
      const tr = slot ? c.troops.get(slot.troopId) : undefined;
      const conf = c.confidence[i];
      const unsure = slot !== null && conf !== null && conf !== undefined && conf < LOW_CONFIDENCE;
      const card = h(
        'button',
        { class: `card enemy${slot ? '' : ' blank'}${unsure ? ' unsure' : ''}`, title: unsure ? t(c.lang, 'slot.unsure') : t(c.lang, 'slot.edit'), onclick: () => c.onEditSlot(i) },
        portrait(tr),
        h('div', { class: 'name' }, tr ? tr.name[c.lang] : t(c.lang, 'slot.empty')),
        slot && countBadge(slot.count),
        unsure && h('span', { class: 'warn-badge' }, '?'),
      );
      row.append(card);
    }
    board.append(row);
  }
  return board;
}

/** 對面的法里登屠斧剋人類: the enemy this slot faces and what it beats in ours. */
function threatText(c: ViewCtx, s: FormationSlot): string {
  return s.threats
    .map((th) => {
      const foe = c.troops.get(th.troopId);
      const line = t(c.lang, 'slot.threat', { foe: foe ? foe.name[c.lang] : th.troopId, what: th.keys.map((k) => noteText(c.lang, 'chip', k)).join(t(c.lang, 'list.sep')) });
      const m = th.mutual;
      if (!m) return line;
      const vars = { mine: m.mine === null ? '?' : Math.round(m.mine).toLocaleString(), theirs: m.theirs.toLocaleString() };
      return `${line}\n${t(c.lang, m.mine !== null && m.mine > m.theirs ? 'slot.mutualEven' : 'slot.mutualLoss', vars)}`;
    })
    .join('\n');
}

function formationBoard(c: ViewCtx, plan: CounterPlan): HTMLElement {
  const board = h('div', { class: 'board formation' });
  // As the game's own army panel lays it out: front row I on top, back row II below. The enemy popup is the mirror image.
  const rows: [FormationRow, string, (FormationSlot | null)[]][] = [['front', t(c.lang, 'row.front'), plan.front], ['back', t(c.lang, 'row.back'), plan.back]];
  for (const [rowKey, label, slots] of rows) {
    board.append(h('div', { class: 'row-label' }, label));
    const row = h('div', { class: 'row' });
    for (let col = 0; col < 4; col++) {
      const s = slots[col] ?? null;
      const tr = s ? c.troops.get(s.troopId) : undefined;
      const skipped = c.skipped(rowKey, col);
      const siegeRisk = c.siege && rowKey === 'back' && (SIEGE_COLUMNS as readonly number[]).includes(col);
      const restore = (cls: string, label: string) =>
        h('button', { class: cls, title: t(c.lang, 'slot.restoreHint'), onclick: () => c.onRestore(rowKey, col) }, label);
      if (!s && skipped > 0) {
        // Every candidate for this slot was turned down: say so, and offer the way back.
        row.append(h('div', { class: 'card mine blank exhausted' }, h('div', { class: 'name' }, t(c.lang, 'slot.noMore')), restore('slot-restore wide', t(c.lang, 'slot.restore'))));
        continue;
      }
      row.append(
        h(
          'div',
          // The reason (剋野獸, 抗物理…) is a tooltip: the card needs its room for 換一個.
          {
            class: `card mine${s ? '' : ' blank'}${skipped > 0 ? ' swapped' : ''}${siegeRisk ? ' siege-risk' : ''}${s?.threats.length ? ' threatened' : ''}`,
            title: [s?.tagKey ? noteText(c.lang, 'chip', s.tagKey) : '', s && threatText(c, s), siegeRisk ? t(c.lang, 'siege.slot') : ''].filter(Boolean).join('\n'),
          },
          portrait(tr),
          h('div', { class: 'name' }, s?.threats.length ? h('span', { class: 'weak-mark' }, '⚠'.repeat(s.threats.length) + ' ') : null, tr ? tr.name[c.lang] : t(c.lang, 'slot.empty')),
          s && c.owned && ownedBadge(c.lang, c.owned[s.troopId] ?? 0),
          s && skipped > 0 && restore('slot-undo', '↶'),
          s && h('div', { class: 'slot-actions' }, h('button', { class: 'slot-btn', title: t(c.lang, 'slot.nextHint'), onclick: () => c.onNext(rowKey, col, s.troopId) }, t(c.lang, 'slot.next'))),
        ),
      );
    }
    board.append(row);
  }
  return board;
}

/** A troop count on a portrait, the same on our slots, the enemy's and the roster: ×1,234. */
const countBadge = (n: number): HTMLElement => h('span', { class: 'count' }, `×${n.toLocaleString('en-US')}`);

function ownedBadge(lang: Lang, n: number): HTMLElement {
  return n > 0 ? countBadge(n) : h('span', { class: 'count none' }, t(lang, 'card.notOwned'));
}

/** The troops read from the army roster screen; those below `minOwned` are dimmed, as the plan leaves them out. */
/** A button that asks once more before it acts: the first click arms it for a few seconds, the second one acts. */
function confirmButton(label: string, confirm: string, onConfirm: () => void): HTMLElement {
  const b = h('button', { class: 'btn confirm-btn' }, label);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const disarm = (): void => {
    timer = null;
    b.textContent = label;
    b.classList.remove('armed');
  };
  b.addEventListener('click', () => {
    if (timer === null) {
      b.textContent = confirm;
      b.classList.add('armed');
      timer = setTimeout(disarm, 4000);
      return;
    }
    clearTimeout(timer);
    disarm();
    onConfirm();
  });
  return b;
}

export function renderRoster(lang: Lang, troops: Map<string, Troop>, roster: SavedRoster, minOwned: number, onClear: () => void): HTMLElement {
  const total = roster.troops.reduce((a, x) => a + x.count, 0);
  const min = minOwned.toLocaleString('en-US');
  const grid = h('div', { class: 'roster-grid' });
  for (const x of roster.troops) {
    const tr = troops.get(x.troopId);
    const few = x.count < minOwned;
    grid.append(
      h(
        'div',
        { class: `card mine${few ? ' few' : ''}` },
        portrait(tr),
        h('div', { class: 'name' }, tr ? tr.name[lang] : x.troopId),
        countBadge(x.count),
        few && h('span', { class: 'chip' }, t(lang, 'roster.belowMin', { n: min })),
      ),
    );
  }
  const enough = roster.troops.filter((x) => x.count >= minOwned).length;
  const summary = t(lang, 'roster.summary', { kinds: roster.troops.length, total: total.toLocaleString('en-US') }) + (minOwned > 1 ? t(lang, 'roster.summaryMin', { kinds: enough, n: min }) : '');
  return h(
    'div',
    { class: 'body' },
    h('div', { class: 'roster-head' }, h('div', { class: 'roster-summary' }, summary), confirmButton(t(lang, 'roster.clear'), t(lang, 'roster.clearConfirm'), onClear)),
    h('div', { class: 'muted small' }, t(lang, 'roster.hint')),
    grid,
  );
}

function troopList(c: ViewCtx, title: string, items: ScoredTroop[], kind: 'good' | 'support' | 'bad'): HTMLElement {
  const box = h('div', { class: `list ${kind}` }, h('div', { class: 'section-title' }, title));
  if (items.length === 0) box.append(h('div', { class: 'muted' }, t(c.lang, 'list.empty')));
  for (const it of items.slice(0, LIST_CAP)) {
    const tr = c.troops.get(it.troopId);
    const lines =
      kind === 'support'
        ? (tr?.buffs ?? []).map((b) => noteText(c.lang, 'buff', b))
        : (kind === 'bad' ? it.warnings : it.reasons)
            .slice()
            .sort((a, b) => b.weight - a.weight)
            // The engine can raise one key twice (the ranged warning scores both the tag and the trait); say it once.
            .filter((n, i, all) => all.findIndex((m) => m.key === n.key) === i)
            .slice(0, 2)
            .map((n) => noteText(c.lang, kind === 'bad' ? 'warning' : 'reason', n.key, n.weight));
    box.append(
      h(
        'div',
        { class: 'item' },
        portrait(tr, 'small'),
        h('div', { class: 'item-text' }, h('div', { class: 'item-name' }, tr ? tr.name[c.lang] : it.troopId), ...lines.map((line) => h('div', { class: 'reason' }, line))),
      ),
    );
  }
  return box;
}

function breakdown(c: ViewCtx, plan: CounterPlan): HTMLElement {
  const bar = h('div', { class: 'bar' });
  const legend = h('div', { class: 'legend' });
  for (const b of plan.breakdown) {
    bar.append(h('div', { class: 'seg', style: `width:${b.pct}%;background:${TAG_COLOR[b.tag]}`, title: `${t(c.lang, `tag.${b.tag}`)} ${Math.round(b.pct)}%` }));
    legend.append(h('span', { class: 'legend-item' }, h('i', { style: `background:${TAG_COLOR[b.tag]}` }), `${t(c.lang, `tag.${b.tag}`)} ${Math.round(b.pct)}%`));
  }
  return h('div', { class: 'breakdown' }, h('div', { class: 'section-title' }, t(c.lang, 'section.breakdown')), bar, legend);
}

/** The scrolling body of the result panel. */
/** 戰力 beside a board's title; ours is red when it falls short of the enemy's. */
function powerTag(lang: Lang, power: number, key: StringKey, weaker = false, hint?: StringKey, kind = ''): HTMLElement {
  return h('span', { class: `power${weaker ? ' weaker' : ''}${kind ? ` ${kind}` : ''}`, title: hint ? t(lang, hint) : '' }, t(lang, key, { n: Math.round(power).toLocaleString('en-US') }));
}

/**
 * Our 戰力 beside the formation's title: all-in, and in a siege battle what is left once the Siege Weapon takes its
 * slot. The number that counts (the siege one when there is one) turns red below the enemy's, with a warning below
 * the 需求 to attack.
 */
function myPowerTags(c: ViewCtx, plan: CounterPlan): (HTMLElement | false)[] {
  if (plan.myPower === null) return [];
  const counts = plan.siegePower ?? plan.myPower;
  return [
    powerTag(c.lang, plan.myPower, 'power.mine', counts < plan.enemyPower, 'power.mineHint'),
    // What the Siege Weapon leaves us, always in red: the number to keep clear of the enemy's.
    plan.siegePower !== null && powerTag(c.lang, plan.siegePower, 'power.siege', true, 'power.siegeHint', 'siege'),
    c.minPower !== null && counts < c.minPower && h('span', { class: 'power weaker' }, t(c.lang, 'power.belowMin')),
  ];
}

function enemyPowerTags(c: ViewCtx, plan: CounterPlan | null): (HTMLElement | false | null)[] {
  return [
    plan && powerTag(c.lang, plan.enemyPower, 'power.enemy'),
    c.minPower !== null && h('span', { class: 'power need' }, t(c.lang, 'power.min', { n: c.minPower.toLocaleString('en-US') })),
    h('button', { class: `siege-chip${c.siege ? ' on' : ''}`, title: t(c.lang, 'siege.hint'), onclick: c.onToggleSiege }, t(c.lang, c.siege ? 'siege.on' : 'siege.off')),
  ];
}

export function renderBody(c: ViewCtx): HTMLElement {
  // Without a roster the engine would pick from every troop; the enemy's 戰力 still shows.
  const plan = c.needRoster ? null : c.plan;
  const boards = h(
    'div',
    { class: 'boards' },
    h('div', { class: 'board-wrap rec' }, h('div', { class: 'section-title gold' }, t(c.lang, 'section.formation'), ...(plan ? myPowerTags(c, plan) : [])), plan ? formationBoard(c, plan) : c.needRoster ? rosterGuide(c.lang, c.onGoRoster) : h('div', { class: 'muted pad' }, t(c.lang, 'plan.unavailable'))),
    h('div', { class: 'board-wrap' }, h('div', { class: 'section-title' }, t(c.lang, 'section.enemy'), ...enemyPowerTags(c, c.plan), h('span', { class: 'section-hint' }, t(c.lang, 'section.enemyHint'))), enemyBoard(c)),
  );
  const body = h('div', { class: 'body' }, boards);
  if (plan) {
    body.append(h('button', { class: 'details-toggle', 'aria-expanded': String(c.detailsOpen), onclick: c.onToggleDetails }, t(c.lang, c.detailsOpen ? 'details.hide' : 'details.show')));
    if (c.detailsOpen) {
      body.append(
        h('div', { class: 'lists' }, troopList(c, t(c.lang, 'section.recommended'), plan.recommended, 'good'), troopList(c, t(c.lang, 'section.supports'), plan.supports, 'support'), troopList(c, t(c.lang, 'section.avoid'), plan.avoid, 'bad')),
        breakdown(c, plan),
      );
    }
  }
  return body;
}
