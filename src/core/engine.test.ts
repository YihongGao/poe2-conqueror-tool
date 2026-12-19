import { describe, expect, it } from 'vitest';
import troopTable from '../../data/troops.json';
import { computeCounterPlan } from './engine';
import type { EnemyArmy, PlanOptions, Troop, TroopTable } from './types';

const troops = (troopTable as TroopTable).troops;
const byId = new Map(troops.map((t) => [t.id, t]));
const all: PlanOptions = { myFaction: 'all', excludeNeutral: false };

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
    const karui = computeCounterPlan(enemy, troops, { myFaction: 'karui', excludeNeutral: false })!;
    expect([...factionsOf(karui)].every((f) => f === 'karui' || f === 'none')).toBe(true);
    const karuiOnly = computeCounterPlan(enemy, troops, { myFaction: 'karui', excludeNeutral: true })!;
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

  it('is deterministic and does not depend on the options object being reused', () => {
    const enemy = army({ 4: ['serpent_clan', 7], 7: ['faridun_tormentor', 3] });
    expect(computeCounterPlan(enemy, troops, all)).toEqual(computeCounterPlan(enemy, troops, { ...all }));
  });
});
