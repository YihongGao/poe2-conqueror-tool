import { describe, expect, it } from 'vitest';
import { modEffects, splitEnglishMods, splitZhMods } from './mods';

describe('splitEnglishMods', () => {
  it('keeps the daze line whole and splits the rest on ", "', () => {
    expect(splitEnglishMods('Dazes distant Enemy Troops, preventing them from taking actions, Uses Unholy Magic')).toEqual([
      'Dazes distant Enemy Troops, preventing them from taking actions',
      'Uses Unholy Magic',
    ]);
  });
});

describe('splitZhMods', () => {
  it('splits on the ASCII separator only', () => {
    expect(splitZhMods('使距離較遠的敵方部隊目眩，使其無法行動, 使用不潔魔法')).toEqual(['使距離較遠的敵方部隊目眩，使其無法行動', '使用不潔魔法']);
  });
});

describe('modEffects', () => {
  it('reads counters, traits and buffs, and marks a troop without elemental or unholy damage as physical', () => {
    expect(modEffects(['Deals 100% more Damage to Beasts', 'Adjacent Allied Troops have Endurance'])).toEqual({
      counters: ['beast'],
      traits: ['dmg_phys'],
      buffs: ['adj_endurance'],
    });
  });

  it('reads the two-line elemental mod as that element', () => {
    const fx = modEffects(['Deals 100% more Damage to Troops Vulnerable to Fire.\nDeals 50% less Damage to Troops Resistant to Fire']);
    expect(fx.traits).toEqual(['dmg_fire']);
  });

  it('rejects a mod it does not know', () => {
    expect(() => modEffects(['Summons a dragon'])).toThrow(/Unknown troop mod/);
  });
});
