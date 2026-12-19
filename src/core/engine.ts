// The counter engine: scores every candidate troop against the enemy army and lays out a 2×4
// formation. Pure TypeScript, no I/O.
//
// The scoring is a table of rules (data), not an if-chain: each rule says when it applies to a
// candidate, how much of the enemy army it speaks to (its weight), the weight it must exceed, and
// how many points that weight is worth. Adding or tuning a rule is one row.
import { COUNTER_TAGS, slotKey } from './types';
import type { Buff, CounterPlan, EnemyArmy, FormationRow, FormationSlot, PlanOptions, ScoreNote, ScoredTroop, Tag, Trait, Troop } from './types';

/** Everything the rules read about the enemy army. Shares are fractions of the weighted army, 0..1. */
interface ArmyStats {
  totalWeight: number;
  totalPower: number;
  activeCount: number;
  tagWeight: Map<string, number>;
  traitWeight: Map<string, number>;
  /** Weight of enemy troops that beat a given key (see beats()). */
  counterWeight: Map<string, number>;
  backShare: number;
}

interface Active {
  row: 'front' | 'back';
  col: number;
  troop: Troop;
  count: number;
}

/** The enemy troop of one column; when set, its own tags and traits count in full. */
type Focus = Troop | null;

/** What a troop beats: its 100%-more-damage tags plus the defensive traits that blunt an enemy kind. */
function beats(t: Troop): string[] {
  const out: string[] = [...t.counters];
  const defensive: [Trait, string][] = [
    ['anti_ranged', 'ranged'],
    ['anti_block', 'block'],
    ['phys_res', 'physical'],
    ['immune_unholy', 'unholy'],
    ['immune_daze', 'daze'],
    ['resist_lightning', 'lightning'],
    ['resist_fire', 'fire'],
    ['resist_cold', 'cold'],
  ];
  for (const [trait, key] of defensive) if (t.traits.includes(trait)) out.push(key);
  for (const e of ELEMENTS) if (t.traits.includes(e.dmg)) out.push(e.vuln);
  return out;
}

/** Each element: the trait that deals it, the one that takes 100% more of it, the one that takes 50% less. */
const ELEMENTS = [
  { key: 'fire', dmg: 'dmg_fire', vuln: 'vuln_fire', resist: 'resist_fire' },
  { key: 'cold', dmg: 'dmg_cold', vuln: 'vuln_cold', resist: 'resist_cold' },
  { key: 'lightning', dmg: 'dmg_lightning', vuln: 'vuln_lightning', resist: 'resist_lightning' },
] as const satisfies readonly { key: string; dmg: Trait; vuln: Trait; resist: Trait }[];

/** What an enemy can beat in a troop besides its tags: the element it is weak to, the damage it deals. */
function exposedKeys(t: Troop): string[] {
  const out: string[] = ELEMENTS.filter((e) => t.traits.includes(e.vuln)).map((e) => e.vuln);
  if (t.traits.includes('dmg_unholy')) out.push('unholy');
  if (t.traits.includes('dmg_phys')) out.push('physical');
  for (const e of ELEMENTS) if (t.traits.includes(e.dmg)) out.push(e.key);
  return out;
}

/** Seen from a column, an enemy kind that column's troop does not have counts at this fraction of its army share. */
const FOCUS_DISCOUNT = 0.45;

interface Measure {
  /** Army share of enemy troops that beat `key`; in a formation slot, one per enemy of its column that does, else the rest discounted. */
  beatenShare: (key: string) => number;
  /** Trait share for the warnings: the whole army, or in a formation slot one per enemy of its column with it, else the rest discounted. */
  warnTraitShare: (key: string) => number;
  tagShare: (key: string) => number;
  traitShare: (key: string) => number;
  stats: ArmyStats;
}

/**
 * `lane`: the enemies of a formation slot's column, front and back. SK judges what beats a troop over the whole army;
 * in the game a slot is weak against each enemy of its column that beats it (one red arrow each, 2026-12-20 screenshots),
 * and only a little against the rest of the army.
 */
function measure(stats: ArmyStats, focus: Focus, lane: Troop[] | null = null): Measure {
  const share = (m: Map<string, number>, k: string) => (stats.totalWeight > 0 ? (m.get(k) ?? 0) / stats.totalWeight : 0);
  const inLane = (has: (foe: Troop) => boolean, rest: number): number => {
    if (!lane) return rest;
    const n = lane.filter(has).length;
    return n > 0 ? n : rest * FOCUS_DISCOUNT;
  };
  return {
    stats,
    beatenShare: (k) => inLane((foe) => beats(foe).includes(k), share(stats.counterWeight, k)),
    warnTraitShare: (k) => inLane((foe) => foe.traits.includes(k as Trait), share(stats.traitWeight, k)),
    tagShare: (k) => (focus ? (focus.tags.includes(k as Tag) ? 1 : share(stats.tagWeight, k) * FOCUS_DISCOUNT) : share(stats.tagWeight, k)),
    traitShare: (k) => (focus ? (focus.traits.includes(k as Trait) ? 1 : share(stats.traitWeight, k) * FOCUS_DISCOUNT) : share(stats.traitWeight, k)),
  };
}

interface Rule {
  key: string;
  applies: (t: Troop) => boolean;
  /** How much of the enemy army the rule speaks to; the rule fires when this exceeds `above`. */
  weight: (m: Measure) => number;
  above: number;
  /** Score points for a firing weight; negative for a warning. */
  points: (weight: number) => number;
}

const has = (trait: Trait) => (t: Troop) => t.traits.includes(trait);
/** Trait share for a warning: the whole army, unless a formation slot measures what it faces. */
const warnTraitShare = (k: string) => (m: Measure) => m.warnTraitShare(k);

/** Reasons, in SK's order. Weights see the focus column when there is one. */
const REASON_RULES: Rule[] = [
  ...COUNTER_TAGS.map(
    (tag): Rule => ({ key: tag, applies: (t) => t.counters.includes(tag), weight: (m) => m.tagShare(tag), above: 0.05, points: (w) => 110 * w }),
  ),
  { key: 'unholy', applies: has('immune_unholy'), weight: (m) => m.traitShare('dmg_unholy'), above: 0.05, points: (w) => 95 * w },
  { key: 'ranged', applies: has('anti_ranged'), weight: (m) => m.tagShare('ranged'), above: 0.08, points: (w) => 80 * w },
  { key: 'physical', applies: has('phys_res'), weight: (m) => m.traitShare('dmg_phys'), above: 0.15, points: (w) => 62 * w },
  {
    key: 'daze',
    applies: has('immune_daze'),
    weight: (m) => Math.min(1, m.traitShare('daze_close') + m.traitShare('daze_distant')),
    above: 0.05,
    points: (w) => 65 * w,
  },
  {
    key: 'elem_vs_phys',
    applies: (t) => t.traits.some((x) => x === 'dmg_fire' || x === 'dmg_cold' || x === 'dmg_lightning'),
    weight: (m) => m.traitShare('phys_res'),
    above: 0.08,
    points: (w) => 75 * w,
  },
  ...ELEMENTS.map(
    (e): Rule => ({ key: e.vuln, applies: has(e.dmg), weight: (m) => m.traitShare(e.vuln), above: 0.05, points: (w) => 110 * w }),
  ),
  { key: 'snipe_back', applies: has('snipe_back'), weight: (m) => m.stats.backShare, above: 0.2, points: (w) => 42 * w },
  { key: 'double_hit', applies: has('double_hit'), weight: () => 0.2, above: 0, points: () => 10 },
];

/** Warnings: what the enemy army is built to beat in this candidate. The whole army, except in a formation slot (see measure). */
const WARNING_RULES: Rule[] = [
  { key: 'ranged', applies: (t) => t.tags.includes('ranged'), weight: warnTraitShare('anti_ranged'), above: 0.15, points: (w) => -55 * w },
  { key: 'unholy', applies: has('dmg_unholy'), weight: warnTraitShare('immune_unholy'), above: 0.1, points: (w) => -90 * w },
  { key: 'physical', applies: has('dmg_phys'), weight: warnTraitShare('phys_res'), above: 0.2, points: (w) => -45 * w },
  ...ELEMENTS.map((e): Rule => ({ key: e.key, applies: has(e.dmg), weight: warnTraitShare(e.resist), above: 0.2, points: (w) => -45 * w })),
];

const byWeightDesc = (a: ScoreNote, b: ScoreNote) => b.weight - a.weight;

function evaluate(t: Troop, stats: ArmyStats, focus: Focus = null, lane: Troop[] | null = null): ScoredTroop {
  const m = measure(stats, focus, lane);
  let score = 0;
  const reasons: ScoreNote[] = [];
  const warnings: ScoreNote[] = [];
  const fire = (rule: Rule, w: number, into: ScoreNote[]) => {
    score += rule.points(w);
    into.push({ key: rule.key, weight: w });
  };

  for (const rule of REASON_RULES) {
    if (!rule.applies(t)) continue;
    const w = rule.weight(m);
    if (w > rule.above) fire(rule, w, reasons);
  }
  // One warning per tag or element weakness of the candidate that the enemy army beats (100% more damage), then the fixed ones.
  for (const tag of [...t.tags, ...ELEMENTS.filter((e) => t.traits.includes(e.vuln)).map((e) => e.vuln)]) {
    const w = m.beatenShare(tag);
    if (w > 0.05) {
      score -= 105 * w;
      warnings.push({ key: tag, weight: w });
    }
  }
  for (const rule of WARNING_RULES) {
    if (!rule.applies(t)) continue;
    const w = rule.weight(m);
    if (w > rule.above) fire(rule, w, warnings);
  }
  score += Math.min(18, t.power * 0.45);
  return { troopId: t.id, score, reasons: reasons.sort(byWeightDesc), warnings: warnings.sort(byWeightDesc) };
}

function armyStats(active: Active[]): ArmyStats {
  const stats: ArmyStats = {
    totalWeight: 0,
    totalPower: 0,
    activeCount: active.length,
    tagWeight: new Map(),
    traitWeight: new Map(),
    counterWeight: new Map(),
    backShare: 0,
  };
  let back = 0;
  const add = (m: Map<string, number>, k: string, w: number) => m.set(k, (m.get(k) ?? 0) + w);
  for (const a of active) {
    const w = a.count * Math.max(1, a.troop.power);
    stats.totalWeight += w;
    stats.totalPower += w;
    if (a.row === 'back') back += w;
    for (const k of a.troop.tags) add(stats.tagWeight, k, w);
    for (const k of a.troop.traits) add(stats.traitWeight, k, w);
    for (const k of beats(a.troop)) add(stats.counterWeight, k, w);
  }
  stats.backShare = stats.totalWeight > 0 ? back / stats.totalWeight : 0;
  return stats;
}

/** Highest score first; equal scores keep table order (Array.sort is stable). */
const byScoreDesc = (a: ScoredTroop, b: ScoredTroop) => b.score - a.score;

/**
 * Points for each of powerBonus's two terms. With TOKEN_SHARE, chosen over every fixture and option mix
 * (.cache/probe/power-sweep.ts): the formation falls short of the enemy's 戰力 where the roster could match it in
 * 6 of 192 cases (117 without), token stacks fill 0.78 slots of 8 (3.02 without, the rest have nothing better),
 * and 2.48 slots of 8 keep a counter reason (2.89 without).
 */
const POWER_POINTS = 60;
/** A slot share under enemy power / TOKEN_SHARE is a token stack: it fills a slot only when nothing else can. */
const TOKEN_SHARE = 32;

/** The back-row columns a Siege Weapon may take. */
export const SIEGE_COLUMNS = [1, 2] as const;

const BACK_BUFFS: Buff[] = ['front_invigorate', 'front_intangible', 'aligned_inspire', 'aligned_siphon'];
const SUPPORT_BUFFS: Buff[] = ['front_invigorate', 'front_intangible', 'aligned_inspire'];

/** The first candidate with the best adjusted score; later equal scores lose, so ties follow table order. */
function pickBest(candidates: Troop[], adjusted: (t: Troop) => number): Troop | null {
  let best: Troop | null = null;
  let bestScore = -Infinity;
  for (const t of candidates) {
    const s = adjusted(t);
    if (best === null || s > bestScore) {
      best = t;
      bestScore = s;
    }
  }
  return best;
}

/** What an enemy troop beats in ours: our tags, the element we are weak to, and the damage its defensive traits blunt. */
function weakKeys(t: Troop, foe: Troop): string[] {
  const ours: string[] = [...t.tags, ...exposedKeys(t)];
  const theirs = beats(foe);
  return ours.filter((k) => theirs.includes(k));
}

/**
 * A mutual counter (each side's damage doubled on the other) is an even trade when our slot holds more 戰力 than the
 * enemy's, and a weakness otherwise (the user's rule, 2026-12-20). The reason it earns then does not offset its warning.
 */
const MUTUAL_LOSS_POINTS = 110;

/** Returns null when the army has no troops. */
export function computeCounterPlan(army: EnemyArmy, troops: Troop[], options: PlanOptions): CounterPlan | null {
  const byId = new Map(troops.map((t) => [t.id, t]));
  const active: Active[] = [];
  army.forEach((slot, i) => {
    const troop = slot ? byId.get(slot.troopId) : undefined;
    if (slot && troop) active.push({ row: i < 4 ? 'back' : 'front', col: i % 4, troop, count: Math.max(1, Number(slot.count) || 1) });
  });
  if (active.length === 0) return null;

  const stats = armyStats(active);
  const owned = options.owned;
  const pool = troops.filter(
    (t) =>
      !(options.excludeNeutral && t.faction === 'none') &&
      (options.myFaction === 'all' || t.faction === options.myFaction || t.faction === 'none') &&
      (owned === null || (owned[t.id] ?? 0) > 0),
  );

  const evaluated = pool.map((t) => ({ t, ev: evaluate(t, stats) }));
  const top = evaluated.filter((x) => x.ev.reasons.length > 0 && x.ev.warnings.length === 0).map((x) => x.ev).sort(byScoreDesc).slice(0, 10);
  const recommended = top.length >= 4 ? top : evaluated.filter((x) => x.ev.warnings.length === 0).map((x) => x.ev).sort(byScoreDesc).slice(0, 10);
  const supports = evaluated
    .filter((x) => x.t.buffs.length > 0 && x.ev.warnings.length === 0)
    .sort((a, b) => b.t.buffs.length * 15 + b.ev.score - (a.t.buffs.length * 15 + a.ev.score))
    .map((x) => x.ev)
    .slice(0, 6);
  const avoid = evaluated
    .filter((x) => x.ev.warnings.length > 0)
    .map((x) => x.ev)
    .sort((a, b) => a.score - b.score)
    .slice(0, 10);

  // Formation: each column takes the best melee troop in front and the best ranged/support troop behind.
  const frontPool = pool.filter((t) => t.tags.includes('melee'));
  const backPool = pool.filter((t) => t.tags.includes('ranged') || t.buffs.some((b) => BACK_BUFFS.includes(b)));
  const usedFront = new Map<string, number>();
  const usedBack = new Map<string, number>();
  // How many more slots a troop may take: one without splitting, one per owned unit with a roster.
  const slotsUsed = new Map<string, number>();
  const free = (t: Troop): boolean => {
    const used = slotsUsed.get(t.id) ?? 0;
    if (!options.splitStacks) return used === 0;
    return owned === null || used < (owned[t.id] ?? 0);
  };
  const take = (t: Troop): void => void slotsUsed.set(t.id, (slotsUsed.get(t.id) ?? 0) + 1);
  // With a roster every unit goes in (all-in): a troop's stack is shared by the slots it fills. A candidate earns
  // points for the power it adds to the formation and for the power its slot would hold, each in full from an eighth
  // of the enemy's power up. A token stack then neither takes a slot from real numbers nor leaves us far weaker.
  const enemyPower = active.reduce((sum, a) => sum + a.count * a.troop.power, 0);
  const powerUnit = Math.max(1, enemyPower / 8);
  const stackPower = (t: Troop): number => (owned?.[t.id] ?? 0) * t.power;
  const powerBonus = (t: Troop): number => {
    if (owned === null) return 0;
    const used = slotsUsed.get(t.id) ?? 0;
    const added = used > 0 ? 0 : Math.min(1, stackPower(t) / powerUnit);
    const inSlot = Math.min(1, stackPower(t) / (used + 1) / powerUnit);
    return POWER_POINTS * (added + inSlot);
  };
  // A slot never offers a troop the player turned down for it.
  // The candidates for a slot: never a troop the player turned down for it, and no token stack (a slot share under
  // a 32nd of the enemy's power) while a real one is left.
  const candidates = (pool: Troop[], row: FormationRow, col: number): Troop[] => {
    const skipped = options.skip?.[slotKey(row, col)] ?? [];
    const open = pool.filter((t) => free(t) && !skipped.includes(t.id));
    const real = open.filter((t) => owned === null || stackPower(t) / ((slotsUsed.get(t.id) ?? 0) + 1) >= enemyPower / TOKEN_SHARE);
    return real.length > 0 ? real : open;
  };
  /** The 戰力 a troop would put in its next slot; null without a roster. */
  const slotPower = (t: Troop): number | null => (owned === null ? null : stackPower(t) / ((slotsUsed.get(t.id) ?? 0) + 1));
  /** The enemies of a column that beat `t`; `mine` is the 戰力 `t` would hold there (null without a roster). */
  const threats = (t: Troop, lane: Active[], mine: number | null): FormationSlot['threats'] =>
    lane.flatMap((foe) => {
      const keys = weakKeys(t, foe.troop);
      if (keys.length === 0) return [];
      const mutual = weakKeys(foe.troop, t).length > 0 ? { mine, theirs: foe.count * foe.troop.power } : null;
      return [{ troopId: foe.troop.id, keys, mutual }];
    });
  /** Points off for each enemy of the column a slot trades counters with and does not outweigh (see MUTUAL_LOSS_POINTS). */
  const mutualLoss = (t: Troop, lane: Active[], mine: number | null): number =>
    threats(t, lane, mine).filter(({ mutual: m }) => m && (m.mine ?? 0) <= m.theirs).length * MUTUAL_LOSS_POINTS;

  const columns = [0, 1, 2, 3].map((col) => {
    const eFrontA = active.find((a) => a.row === 'front' && a.col === col) ?? null;
    const eBackA = active.find((a) => a.row === 'back' && a.col === col) ?? null;
    const eFront = eFrontA?.troop ?? null;
    const eBack = eBackA?.troop ?? null;
    const lane = [eFrontA, eBackA].filter((a): a is Active => a !== null);
    // Reasons see the enemy straight across; weaknesses see the whole column (measure's `lane`).
    return { lane, laneTroops: lane.map((a) => a.troop), focus: { front: eFront ?? eBack, back: eBack ?? eFront } };
  });
  /** How well `t` fits a slot, apart from its 戰力 (which does not depend on the column). */
  const fit = (row: FormationRow, col: number, t: Troop, mine: number | null): { score: number; ev: ScoredTroop } => {
    const c = columns[col]!;
    const ev = evaluate(t, stats, c.focus[row], c.laneTroops);
    let score = ev.score - mutualLoss(t, c.lane, mine);
    if (row === 'back') {
      if ((col === 1 || col === 2) && t.buffs.some((b) => SUPPORT_BUFFS.includes(b))) score += 38;
      if (t.buffs.includes('aligned_siphon') && c.lane.length > 0) score += 28;
    }
    return { score, ev };
  };

  // 1. Each column in turn takes the best troop for its front, then for its back.
  const picks: Record<FormationRow, (Troop | null)[]> = { front: [], back: [] };
  for (let col = 0; col < 4; col++) {
    for (const [row, pool, used, repeat] of [
      ['front', frontPool, usedFront, 14],
      ['back', backPool, usedBack, 16],
    ] as const) {
      const best = pickBest(candidates(pool, row, col), (t) => fit(row, col, t, slotPower(t)).score + powerBonus(t) - repeat * (used.get(t.id) ?? 0));
      if (best) {
        used.set(best.id, (used.get(best.id) ?? 0) + 1);
        take(best);
      }
      picks[row].push(best);
    }
  }

  // 2. Within a row, swap two slots while that fits better: a column early in step 1 may have taken the troop a later
  // column needed most. A swap keeps the same troops, so the 戰力 does not change.
  const share = (t: Troop): number | null => (owned === null ? null : stackPower(t) / (slotsUsed.get(t.id) ?? 1));
  const canTake = (row: FormationRow, col: number, t: Troop) => !(options.skip?.[slotKey(row, col)] ?? []).includes(t.id);
  for (const row of ['front', 'back'] as const) {
    const p = picks[row];
    for (let improved = true; improved; ) {
      improved = false;
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          const a = p[i];
          const b = p[j];
          if (!a || !b || a.id === b.id || !canTake(row, i, b) || !canTake(row, j, a)) continue;
          const gain =
            fit(row, i, b, share(b)).score + fit(row, j, a, share(a)).score - fit(row, i, a, share(a)).score - fit(row, j, b, share(b)).score;
          if (gain > 1e-9) {
            p[i] = b;
            p[j] = a;
            improved = true;
          }
        }
      }
    }
  }

  // 3. The slots as shown.
  const slot = (row: FormationRow, col: number, t: Troop | null): FormationSlot | null => {
    if (!t) return null;
    const { ev } = fit(row, col, t, share(t));
    const buff = t.buffs[0];
    const tagKey = row === 'back' && (col === 1 || col === 2) && buff ? buff : (ev.reasons[0]?.key ?? buff ?? null);
    return { troopId: t.id, tagKey, threats: threats(t, columns[col]!.lane, share(t)) };
  };
  const front: CounterPlan['front'] = picks.front.map((t, col) => slot('front', col, t));
  const back: CounterPlan['back'] = picks.back.map((t, col) => slot('back', col, t));

  const breakdown = [...stats.tagWeight]
    .map(([tag, w]) => ({ tag: tag as Tag, pct: Math.round((w / stats.totalWeight) * 100) }))
    .filter((x) => x.pct > 0)
    .sort((a, b) => b.pct - a.pct);

  const myPower = owned === null ? null : [...slotsUsed.keys()].reduce((sum, id) => sum + stackPower(byId.get(id)!), 0);
  // The Siege Weapon takes back slot 1 or 2 (SIEGE_COLUMNS); count the one that costs more.
  const slotsOf = (id: string) => [...front, ...back].filter((s) => s?.troopId === id).length;
  const siegeLoss = (col: number): number => {
    const s = back[col];
    return s && slotsOf(s.troopId) === 1 ? stackPower(byId.get(s.troopId)!) : 0;
  };
  const siegePower = myPower === null || !options.siege ? null : myPower - Math.max(...SIEGE_COLUMNS.map(siegeLoss));
  return { totalPower: stats.totalPower, enemyPower, myPower, siegePower, activeCount: stats.activeCount, breakdown, front, back, recommended, supports, avoid };
}
