import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import troopTable from '../../data/troops.json';
import { computeCounterPlan } from './engine';
import { slotKey, type EnemyArmy, type PlanOptions, type Troop, type TroopTable } from './types';

const troops = (troopTable as TroopTable).troops;
const byId = new Map(troops.map((t) => [t.id, t]));
const all: PlanOptions = { myFaction: 'all', excludeNeutral: false, owned: null, splitStacks: true };

/** Slots 0..3 = back row, 4..7 = front row. */
function army(placements: Record<number, [string, number]>): EnemyArmy {
  return Array.from({ length: 8 }, (_, i) => (placements[i] ? { troopId: placements[i]![0], count: placements[i]![1] } : null));
}
const get = (id: string): Troop => byId.get(id)!;

describe('computeCounterPlan', () => {
  it('returns null for an empty army and for slots that name no known troop', () => {
    expect(computeCounterPlan(army({}), troops, all)).toBeNull();
    expect(computeCounterPlan(army({ 4: ['no_such_troop', 10] }), troops, all)).toBeNull();
  });

  it('reports the weighted composition of the enemy', () => {
    // 10 serpent clan (beast+melee, power 6) behind 5 azak shamans (human+ranged, power 7) -> 60 vs 35.
    const plan = computeCounterPlan(army({ 4: ['serpent_clan', 10], 5: ['azak_shaman', 5] }), troops, all)!;
    expect(plan.activeCount).toBe(2);
    expect(plan.totalPower).toBe(95);
    expect(plan.breakdown).toEqual([
      { tag: 'beast', pct: 63 },
      { tag: 'melee', pct: 63 },
      { tag: 'human', pct: 37 },
      { tag: 'ranged', pct: 37 },
    ]);
  });

  it('counts an empty or zero count as one troop and a troop of power 0 as power 1', () => {
    const plan = computeCounterPlan(army({ 4: ['skulking_ghoul', 0] }), troops, all)!;
    expect(plan.totalPower).toBe(1);
  });

  it('puts beast counters on top against a beast-heavy army, with the beast reason', () => {
    const plan = computeCounterPlan(army({ 4: ['serpent_clan', 20], 5: ['bewitching_serpent', 20], 6: ['primal_spirit', 20] }), troops, all)!;
    const beastCounters = new Set(troops.filter((t) => t.counters.includes('beast')).map((t) => t.id));
    expect(plan.recommended.length).toBeGreaterThan(0);
    expect(plan.recommended.every((r) => beastCounters.has(r.troopId) || r.reasons.length > 0)).toBe(true);
    expect(plan.recommended[0]!.reasons.map((r) => r.key)).toContain('beast');
    expect(plan.recommended.some((r) => beastCounters.has(r.troopId))).toBe(true);
    // The front line against a beast front carries the beast reason.
    expect(plan.front[0]!.tagKey).toBe('beast');
  });

  it('warns about candidates the enemy is built to beat, and keeps them out of the recommendations', () => {
    // Faridun Butcher deals 100% more damage to humans.
    const plan = computeCounterPlan(army({ 4: ['faridun_butcher', 30] }), troops, all)!;
    const warned = plan.avoid.find((a) => get(a.troopId).tags.includes('human'));
    expect(warned).toBeDefined();
    expect(warned!.warnings[0]!.key).toBe('human');
    expect(plan.avoid.every((a) => a.warnings.length > 0)).toBe(true);
    for (const r of plan.recommended) expect(r.warnings).toEqual([]);
    expect(plan.recommended.some((r) => get(r.troopId).tags.includes('human'))).toBe(false);
  });

  it('treats a defensive trait as something the troop beats: anti-ranged troops warn ranged candidates', () => {
    const plan = computeCounterPlan(army({ 4: ['lost_men_brute', 30] }), troops, all)!;
    const rangedWarned = plan.avoid.filter((x) => get(x.troopId).tags.includes('ranged'));
    expect(rangedWarned.length).toBeGreaterThan(0);
    for (const x of rangedWarned) expect(x.warnings.map((w) => w.key)).toContain('ranged');
    expect(plan.recommended.some((r) => get(r.troopId).tags.includes('ranged'))).toBe(false);
  });

  it('limits candidates to the chosen faction plus neutral, and drops neutral on request', () => {
    const enemy = army({ 4: ['serpent_clan', 20], 5: ['hedge_knight', 10] });
    const factionsOf = (plan: NonNullable<ReturnType<typeof computeCounterPlan>>) => {
      const ids = [...plan.recommended, ...plan.supports, ...plan.avoid].map((x) => x.troopId);
      for (const slot of [...plan.front, ...plan.back]) if (slot) ids.push(slot.troopId);
      return new Set(ids.map((id) => get(id).faction));
    };
    const karui = computeCounterPlan(enemy, troops, { myFaction: 'karui', excludeNeutral: false, owned: null, splitStacks: true })!;
    expect([...factionsOf(karui)].every((f) => f === 'karui' || f === 'none')).toBe(true);
    const karuiOnly = computeCounterPlan(enemy, troops, { myFaction: 'karui', excludeNeutral: true, owned: null, splitStacks: true })!;
    expect([...factionsOf(karuiOnly)]).toEqual(['karui']);
  });

  it('lays out four columns in each row, built from melee in front and ranged or support behind', () => {
    const plan = computeCounterPlan(army({ 0: ['azak_shaman', 10], 4: ['serpent_clan', 10], 6: ['quadrilla', 10] }), troops, all)!;
    expect(plan.front).toHaveLength(4);
    expect(plan.back).toHaveLength(4);
    for (const slot of plan.front) expect(get(slot!.troopId).tags).toContain('melee');
    for (const slot of plan.back) {
      const t = get(slot!.troopId);
      const support = t.buffs.some((b) => ['front_invigorate', 'front_intangible', 'aligned_inspire', 'aligned_siphon'].includes(b));
      expect(t.tags.includes('ranged') || support).toBe(true);
    }
  });

  const idsIn = (plan: NonNullable<ReturnType<typeof computeCounterPlan>>) => [
    ...[...plan.recommended, ...plan.supports, ...plan.avoid].map((x) => x.troopId),
    ...[...plan.front, ...plan.back].flatMap((slot) => (slot ? [slot.troopId] : [])),
  ];
  const slotIds = (plan: NonNullable<ReturnType<typeof computeCounterPlan>>) => [...plan.front, ...plan.back].flatMap((slot) => (slot ? [slot.troopId] : []));
  const timesEach = (ids: string[]) => ids.reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map<string, number>());
  // The roster fixture's troops (fixtures/screenshots/roster-01.json), summed per troop.
  const roster: Record<string, number> = {};
  for (const c of JSON.parse(fs.readFileSync('fixtures/screenshots/roster-01.json', 'utf8')).cells as { troopId: string; count: number }[]) roster[c.troopId] = (roster[c.troopId] ?? 0) + c.count;
  const enemy = army({ 0: ['azak_shaman', 300], 1: ['cultist_archer', 200], 4: ['serpent_clan', 500], 5: ['hedge_knight', 400], 6: ['quadrilla', 100] });

  it('recommends only owned troops when given a roster', () => {
    const plan = computeCounterPlan(enemy, troops, { ...all, owned: roster })!;
    expect(idsIn(plan).length).toBeGreaterThan(0);
    for (const id of idsIn(plan)) expect(roster[id]).toBeGreaterThan(0);
  });

  it('puts a troop in at most one slot when stacks may not be split', () => {
    for (const owned of [null, roster]) {
      const plan = computeCounterPlan(enemy, troops, { ...all, owned, splitStacks: false })!;
      for (const n of timesEach(slotIds(plan)).values()) expect(n).toBe(1);
    }
  });

  it('splits a stack over no more slots than it has units', () => {
    const plan = computeCounterPlan(enemy, troops, { ...all, owned: roster })!;
    for (const [id, n] of timesEach(slotIds(plan))) expect(n).toBeLessThanOrEqual(roster[id]!);
  });

  it('leaves slots empty when the roster cannot fill them', () => {
    const plan = computeCounterPlan(enemy, troops, { ...all, owned: { jade_warrior: 19 }, splitStacks: false })!;
    expect(slotIds(plan).length).toBeLessThanOrEqual(1);
    expect(plan.front.filter((slot) => slot === null).length + plan.back.filter((slot) => slot === null).length).toBeGreaterThanOrEqual(7);
  });

  it('offers the next best troop for a slot the player turned down (換一個)', () => {
    const first = computeCounterPlan(enemy, troops, { ...all, owned: roster })!;
    const was = first.front[0]!.troopId;
    const next = computeCounterPlan(enemy, troops, { ...all, owned: roster, skip: { [slotKey('front', 0)]: [was] } })!;
    expect(next.front[0]!.troopId).not.toBe(was);
    expect(roster[next.front[0]!.troopId]).toBeGreaterThan(0);
  });

  it('leaves the slot empty once every candidate is turned down, and the rest of the formation still fills', () => {
    const plan = computeCounterPlan(enemy, troops, { ...all, owned: { jade_warrior: 19, karui_warrior: 3 }, skip: { [slotKey('front', 0)]: ['jade_warrior', 'karui_warrior'] } })!;
    expect(plan.front[0]).toBeNull();
    expect(plan.front[1]).not.toBeNull();
  });

  it('turning a troop down in one slot does not remove it from the others', () => {
    const plan = computeCounterPlan(enemy, troops, { ...all, owned: { jade_warrior: 19 }, skip: { [slotKey('front', 0)]: ['jade_warrior'] } })!;
    expect(plan.front.slice(1).map((slot) => slot?.troopId)).toEqual(['jade_warrior', 'jade_warrior', 'jade_warrior']);
  });

  it('reports the enemy 戰力 as the game does, and ours with every owned unit of the formation sent in', () => {
    const plan = computeCounterPlan(enemy, troops, { ...all, owned: roster })!;
    const power = (id: string) => troops.find((t) => t.id === id)!.power;
    expect(plan.enemyPower).toBe(300 * power('azak_shaman') + 200 * power('cultist_archer') + 500 * power('serpent_clan') + 400 * power('hedge_knight') + 100 * power('quadrilla'));
    expect(plan.myPower).toBe([...new Set(slotIds(plan))].reduce((sum, id) => sum + roster[id]! * power(id), 0));
    expect(computeCounterPlan(enemy, troops, all)!.myPower).toBeNull();
  });

  it('picks owned stacks big enough to match the enemy when the roster has them', () => {
    // Every troop the roster fixture holds, but the strongest counter (a token stack) must not win the slot over real numbers.
    const plan = computeCounterPlan(enemy, troops, { ...all, owned: roster })!;
    expect(plan.myPower!).toBeGreaterThanOrEqual(plan.enemyPower);
    const token = computeCounterPlan(enemy, troops, { ...all, owned: { ...roster, [plan.front[0]!.troopId]: 1 } })!;
    expect(token.front[0]!.troopId).not.toBe(plan.front[0]!.troopId);
  });

  it('in a siege battle, leaves out the troop of the costlier middle back slot unless it fills another slot too', () => {
    const power = (id: string) => troops.find((t) => t.id === id)!.power;
    const plan = computeCounterPlan(enemy, troops, { ...all, owned: roster, siege: true })!;
    const ids = slotIds(plan);
    const loss = (col: number) => {
      const id = plan.back[col]?.troopId;
      return id && ids.filter((x) => x === id).length === 1 ? roster[id]! * power(id) : 0;
    };
    expect(plan.siegePower).toBe(plan.myPower! - Math.max(loss(1), loss(2)));
    expect(computeCounterPlan(enemy, troops, { ...all, owned: roster })!.siegePower).toBeNull();
    // One troop in every slot: whichever slot the Siege Weapon takes, its units move to the others.
    const one = computeCounterPlan(enemy, troops, { ...all, owned: { jade_warrior: 19 }, siege: true })!;
    expect(one.siegePower).toBe(one.myPower);
  });

  it('keeps a troop out of the slot facing an enemy that beats it, while another troop can take it', () => {
    // 法里登屠斧 beats humans and stands in front of column 0 only; 阿札克長矛鬥士 is human, 黑木爆破手 is not.
    const butcher = army({ 4: ['faridun_butcher', 300], 5: ['hedge_knight', 300] });
    const owned = { azak_spearfighter: 2000, blackbark_demolisher: 2000 };
    const plan = computeCounterPlan(butcher, troops, { ...all, owned, splitStacks: false })!;
    expect(plan.front[0]!.troopId).toBe('blackbark_demolisher');
    expect(plan.front[1]!.troopId).toBe('azak_spearfighter');
    expect(plan.front.flatMap((slot) => (slot ? [slot.threats] : []))).toEqual([[], []]);
  });

  it('names the enemy a slot faces when it beats the troop there', () => {
    const butcher = army({ 4: ['faridun_butcher', 300] });
    const plan = computeCounterPlan(butcher, troops, { ...all, owned: { azak_spearfighter: 2000 }, splitStacks: false })!;
    expect(plan.front[0]).toMatchObject({ troopId: 'azak_spearfighter', threats: [{ troopId: 'faridun_butcher', keys: ['human'] }] });
  });

  it('keeps a troop weak to fire out of the slot facing a fire archer, and names it when it cannot', () => {
    // 艾茲麥神射手 shoots fire from the back of column 0; 古靈狙擊手 is weak to fire, 鐵之大奇術師 is not.
    const fireproof = troops.map((t) => (t.id === 'gemling_sniper' ? { ...t, traits: [...t.traits, 'vuln_fire' as const] } : t));
    const archers = army({ 0: ['ezomyte_sharpshooter', 400], 1: ['hedge_knight', 400] });
    const both = computeCounterPlan(archers, fireproof, { ...all, owned: { gemling_sniper: 2000, iron_thaumaturgist: 2000 }, splitStacks: false })!;
    expect(both.back[0]!.troopId).toBe('iron_thaumaturgist');
    const alone = computeCounterPlan(archers, fireproof, { ...all, owned: { gemling_sniper: 2000 }, splitStacks: false })!;
    expect(alone.back[0]).toMatchObject({ troopId: 'gemling_sniper', threats: [{ troopId: 'ezomyte_sharpshooter', keys: ['vuln_fire'] }] });
  });

  it('takes a mutual counter only when our slot holds more 戰力 than the enemy it faces', () => {
    // 鐵之大奇術師 and 艾茲麥神射手 both shoot fire and both are weak to it; 巫者族裔 is neither.
    const fireWeak = new Set(['iron_thaumaturgist', 'ezomyte_sharpshooter']);
    const elemental = troops.map((t) => (fireWeak.has(t.id) ? { ...t, traits: [...t.traits, 'vuln_fire' as const] } : t));
    // Archers in every back column, 8,000 戰力 each, so no slot can step out of their way.
    const archers = army({ 0: ['ezomyte_sharpshooter', 2000], 1: ['ezomyte_sharpshooter', 2000], 2: ['ezomyte_sharpshooter', 2000], 3: ['ezomyte_sharpshooter', 2000] });
    const plan = (iron: number) =>
      computeCounterPlan(archers, elemental, { ...all, owned: { iron_thaumaturgist: iron, shaman_kin: 60 }, splitStacks: false })!.back[0]!;
    expect(plan(100)).toMatchObject({ troopId: 'shaman_kin', threats: [] }); // 800 against 8,000: avoided
    expect(plan(2000)).toMatchObject({ troopId: 'iron_thaumaturgist', threats: [{ troopId: 'ezomyte_sharpshooter', mutual: { mine: 16000, theirs: 8000 } }] });
  });

  it('judges a back-row slot by the enemy front of its column too, as the game does', () => {
    // 石像惡魔 in front of column 0 takes 75% less from ranged troops; 古靈狙擊手 is ranged and physical, 巫者族裔's lightning
    // is not blunted by it. The 2026-12-20 battle put a ranged troop behind such a column and the game marked it red.
    const column = army({ 4: ['gargoyle_demon', 300], 0: ['spined_necromancer', 300] });
    const owned = { gemling_sniper: 2000, shaman_kin: 2000 };
    const plan = computeCounterPlan(column, troops, { ...all, owned, splitStacks: false })!;
    expect(plan.back[0]!.troopId).toBe('shaman_kin');
    const only = computeCounterPlan(column, troops, { ...all, owned: { gemling_sniper: 2000 }, splitStacks: false })!;
    expect(only.back[0]).toMatchObject({ troopId: 'gemling_sniper', threats: [{ troopId: 'gargoyle_demon', keys: ['ranged', 'physical'] }] });
  });

  it('is deterministic and does not depend on the options object being reused', () => {
    const enemy = army({ 4: ['serpent_clan', 7], 7: ['faridun_tormentor', 3] });
    expect(computeCounterPlan(enemy, troops, all)).toEqual(computeCounterPlan(enemy, troops, { ...all }));
  });
});
