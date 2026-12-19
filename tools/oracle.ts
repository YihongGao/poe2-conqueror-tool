// Dev-only answer key: runs SK's computeCounterPlan (downloaded into .cache/sk/, never committed)
// next to ours on the same random armies and reports where they differ. Never imported by src/.
//   npm run oracle -- [--n 2000] [--seed 1] [--self] [--show 5]
// --self runs SK's function on OUR data converted to SK's shape, to tell data differences
// from logic differences. Two differences are on purpose (seed 3): a formation slot judges what beats
// it by both enemies of its column and then swaps slots within a row (front about 86%, back 69% agree), and an element resistance warns the troops
// that deal that element, which SK skips (avoid 93%, recommended 99%, supports 98%).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { computeCounterPlan } from '../src/core/engine';
import type { CounterPlan, EnemyArmy, Faction, PlanOptions, Troop, TroopTable } from '../src/core/types';

const SK_BASE = 'https://sk-poe2-planner.l-sk860722.workers.dev';
const CACHE = path.join('.cache', 'sk');
const EPS = 1e-9;

interface SkTroop {
  id: string;
  faction: string;
  tags: string[];
  counters: string[];
  traits: string[];
  buffs: string[];
  power: number;
  en: { n: string };
}
interface SkItem {
  troop: SkTroop;
  score: number;
}
interface SkPlan {
  totalPower: number;
  activeCount: number;
  breakdown: { tag: string; pct: number }[];
  recFront: ({ troop: SkTroop; tagKey: string | null } | null)[];
  recBack: ({ troop: SkTroop; tagKey: string | null } | null)[];
  recommendedList: SkItem[];
  buffUnits: SkItem[];
  avoidList: SkItem[];
}
type SkFn = (slots: { troopId: string | null; count: number }[], db: { troops: SkTroop[]; byId: Map<string, SkTroop> }, faction: string, excludeNeutral: boolean) => SkPlan | null;

async function cached(name: string, url: string): Promise<string> {
  const file = path.join(CACHE, name);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(CACHE, { recursive: true });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    fs.writeFileSync(file, await res.text());
  }
  return fs.readFileSync(file, 'utf8');
}

/** Cuts SK's function out of its view script and evaluates only that. */
function loadSkFunction(source: string): SkFn {
  const start = source.indexOf('function computeCounterPlan');
  const end = source.indexOf('// ==================== COUNTER MATRIX DEFINITION');
  if (start < 0 || end < start) throw new Error('SK source no longer has the expected markers');
  const ctx = vm.createContext({});
  vm.runInContext(source.slice(start, end), ctx);
  return vm.runInContext('computeCounterPlan', ctx) as SkFn;
}

const RENAME: Record<string, string> = { reach: 'mid_range', resist_lightning: 'lightning_res', blood_bond: 'vampiric', lone: 'lone_wolf' };
const DEFENSIVE: [string, string][] = [
  ['anti_ranged', 'ranged'],
  ['anti_block', 'block'],
  ['phys_res', 'physical'],
  ['immune_unholy', 'unholy'],
  ['immune_daze', 'daze'],
  ['resist_lightning', 'lightning'],
];

/** Our troop in SK's shape: defensive traits are listed among its counters again, trait names renamed. */
function toSk(t: Troop): SkTroop {
  return {
    id: t.id,
    faction: t.faction,
    tags: [...t.tags],
    counters: [...t.counters, ...DEFENSIVE.filter(([trait]) => t.traits.includes(trait as never)).map(([, c]) => c)],
    traits: t.traits.map((x) => RENAME[x] ?? x),
    buffs: [...t.buffs],
    power: t.power,
    en: { n: t.name.en },
  };
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FACTIONS: (Faction | 'all')[] = ['all', 'none', 'ezomyte', 'maraketh', 'karui', 'sanguar'];

interface Case {
  slots: ({ name: string; count: number } | null)[];
  options: PlanOptions;
}

function genCase(rand: () => number, names: string[]): Case {
  const slots: Case['slots'] = Array(8).fill(null);
  const filled = 1 + Math.floor(rand() * 8);
  const idx = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => rand() - 0.5).slice(0, filled);
  for (const i of idx) slots[i] = { name: names[Math.floor(rand() * names.length)]!, count: 1 + Math.floor(rand() * 2000) };
  return { slots, options: { myFaction: FACTIONS[Math.floor(rand() * FACTIONS.length)]!, excludeNeutral: rand() < 0.3, owned: null, splitStacks: true } };
}

const FIELDS = ['front', 'back', 'tagKey', 'recommended', 'supports', 'avoid', 'breakdown', 'totals'] as const;
type Field = (typeof FIELDS)[number];


/** Per-field comparison by English troop name. `tie` is set when the only difference is between exactly equal scores. */
function compare(sk: SkPlan, ours: CounterPlan, nameOf: Map<string, string>): Partial<Record<Field, { sk: unknown; ours: unknown; tie: boolean }>> {
  const out: Partial<Record<Field, { sk: unknown; ours: unknown; tie: boolean }>> = {};
  const n = (id: string) => nameOf.get(id) ?? id;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const skItems = (xs: SkItem[]) => xs.map((x) => x.troop.en.n);
  const ourItems = (xs: { troopId: string }[]) => xs.map((x) => n(x.troopId));
  const listField = (f: Field, a: string[], b: string[], skScores: number[], ourScores: number[]) => {
    const close = skScores.length === ourScores.length && skScores.every((x, i) => Math.abs(x - ourScores[i]!) < EPS);
    if (same(a, b) && close) return;
    if (same(a, b)) {
      out[f] = { sk: skScores, ours: ourScores, tie: false };
      return;
    }
    // A tie: the score sequences agree, so only the order among equal scores moved.
    const tie = close;
    out[f] = { sk: a, ours: b, tie };
  };
  const rows = (name: 'front' | 'back') => {
    const a = sk[name === 'front' ? 'recFront' : 'recBack'];
    const b = ours[name];
    const sn = a.map((x) => x?.troop.en.n ?? null);
    const on = b.map((x) => (x ? n(x.troopId) : null));
    if (!same(sn, on)) out[name] = { sk: sn, ours: on, tie: false };
    const st = a.map((x) => x?.tagKey ?? null);
    const ot = b.map((x) => x?.tagKey ?? null);
    if (!same(st, ot) && !out.tagKey) out.tagKey = { sk: { [name]: st }, ours: { [name]: ot }, tie: same(sn, on) ? false : true };
  };
  rows('front');
  rows('back');
  listField('recommended', skItems(sk.recommendedList), ourItems(ours.recommended), sk.recommendedList.map((x) => x.score), ours.recommended.map((x) => x.score));
  listField('supports', skItems(sk.buffUnits), ourItems(ours.supports), sk.buffUnits.map((x) => x.score), ours.supports.map((x) => x.score));
  listField('avoid', skItems(sk.avoidList), ourItems(ours.avoid), sk.avoidList.map((x) => x.score), ours.avoid.map((x) => x.score));
  if (!same(sk.breakdown, ours.breakdown)) out.breakdown = { sk: sk.breakdown, ours: ours.breakdown, tie: false };
  if (sk.totalPower !== ours.totalPower || sk.activeCount !== ours.activeCount)
    out.totals = { sk: [sk.totalPower, sk.activeCount], ours: [ours.totalPower, ours.activeCount], tie: false };
  return out;
}

function arg(name: string, dflt: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : dflt;
}

async function main() {
  const self = process.argv.includes('--self');
  const n = arg('n', 2000);
  const seed = arg('seed', 1);
  const show = arg('show', 5);

  const fn = loadSkFunction(await cached('conquerorsView.js', `${SK_BASE}/src/conquerorsView.js`));
  const ourTable = JSON.parse(fs.readFileSync(path.join('data', 'troops.json'), 'utf8')) as TroopTable;
  const ourTroops = ourTable.troops;
  const skTroops: SkTroop[] = self
    ? ourTroops.map(toSk)
    : (JSON.parse(await cached('conquerors_troops.json', `${SK_BASE}/data/conquerors_troops.json?v=2`)) as { troops: SkTroop[] }).troops;
  const db = { troops: skTroops, byId: new Map(skTroops.map((t) => [t.id, t])) };

  const skIdByName = new Map(skTroops.map((t) => [t.en.n, t.id]));
  const ourIdByName = new Map(ourTroops.map((t) => [t.name.en, t.id]));
  const nameOf = new Map(ourTroops.map((t) => [t.id, t.name.en]));
  const names = ourTroops.map((t) => t.name.en).filter((x) => skIdByName.has(x));
  if (names.length !== ourTroops.length) console.log(`note: ${ourTroops.length - names.length} troops have no SK counterpart by name`);

  const rand = rng(seed);
  const bad: Record<Field, number> = Object.fromEntries(FIELDS.map((f) => [f, 0])) as Record<Field, number>;
  const ties: Record<Field, number> = Object.fromEntries(FIELDS.map((f) => [f, 0])) as Record<Field, number>;
  const shown: string[] = [];
  let nulls = 0;

  for (let i = 0; i < n; i++) {
    const c = genCase(rand, names);
    const skSlots = c.slots.map((s) => ({ troopId: s ? skIdByName.get(s.name)! : null, count: s?.count ?? 0 }));
    const ourArmy: EnemyArmy = c.slots.map((s) => (s ? { troopId: ourIdByName.get(s.name)!, count: s.count } : null));
    const sk = fn(skSlots, db, c.options.myFaction, c.options.excludeNeutral);
    const ours = computeCounterPlan(ourArmy, ourTroops, c.options);
    if (!sk || !ours) {
      if (!sk !== !ours) bad.totals++;
      nulls++;
      continue;
    }
    const diff = compare(sk, ours, nameOf);
    let real = false;
    for (const f of FIELDS) {
      const d = diff[f];
      if (!d) continue;
      if (d.tie) ties[f]++;
      else {
        bad[f]++;
        real = true;
      }
    }
    if (Object.keys(diff).length && shown.length < show) shown.push(`case ${i} ${real ? 'DIFF' : 'tie'} ${JSON.stringify(c)}\n${JSON.stringify(diff, null, 1)}`);
  }

  console.log(`mode: ${self ? 'SK function on OUR data (logic only)' : 'SK function on SK data vs ours (data + logic)'}; n=${n} seed=${seed}; empty armies skipped: ${nulls}`);
  const compared = n - nulls;
  for (const f of FIELDS) {
    const agree = ((compared - bad[f]) / compared) * 100;
    console.log(`${f.padEnd(12)} ${agree.toFixed(2)}% agree  (${bad[f]} differ, ${ties[f]} pure ties)`);
  }
  for (const s of shown) console.log('\n' + s);
  process.exitCode = FIELDS.some((f) => bad[f] > 0) ? 1 : 0;
}

void main();
