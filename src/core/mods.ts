// Turns a troop's English mod text (poe2db, the game's wording) into counters, traits and buffs.
// One table row per phrase the game uses; a phrase no row knows is an error, so a patch that adds
// troop mods fails the data build instead of silently losing an effect.
import type { Buff, CounterTag, Trait } from './types';

export interface ModEffects {
  counters: CounterTag[];
  traits: Trait[];
  buffs: Buff[];
}

type Effect = { counter: CounterTag } | { trait: Trait } | { buff: Buff };

const PHRASES: [RegExp, Effect][] = [
  [/^Deals 100% more Damage to Gargantuan$/, { counter: 'gargantuan' }],
  [/^Deals 100% more Damage to Lightweight$/, { counter: 'lightweight' }],
  [/^Deals 100% more Damage to Undead$/, { counter: 'undead' }],
  [/^Deals 100% more Damage to Beasts$/, { counter: 'beast' }],
  [/^Deals 100% more Damage to Humans$/, { counter: 'human' }],
  [/^Deals 100% more Damage to Troops Vulnerable to Fire\.\s*Deals 50% less Damage to Troops Resistant to Fire$/, { trait: 'dmg_fire' }],
  [/^Deals 100% more Damage to Troops Vulnerable to Cold\.\s*Deals 50% less Damage to Troops Resistant to Cold$/, { trait: 'dmg_cold' }],
  [/^Deals 100% more Damage to Troops Vulnerable to Lightning\.\s*Deals 50% less Damage to Troops Resistant to Lightning$/, { trait: 'dmg_lightning' }],
  [/^Uses Unholy Magic$/, { trait: 'dmg_unholy' }],
  [/^75% less Damage taken from Enemy Ranged Damage$/, { trait: 'anti_ranged' }],
  [/^(50|90)% less Physical Damage Taken$/, { trait: 'phys_res' }],
  [/^Takes no damage from Unholy Magic$/, { trait: 'immune_unholy' }],
  [/^Cannot be Dazed$/, { trait: 'immune_daze' }],
  [/^Resistant to Lightning$/, { trait: 'resist_lightning' }],
  [/^Dazes close Enemy Troops, preventing them from taking actions$/, { trait: 'daze_close' }],
  [/^Dazes distant Enemy Troops, preventing them from taking actions$/, { trait: 'daze_distant' }],
  [/^Targets distant Enemy Troops$/, { trait: 'snipe_back' }],
  [/^Deals Damage twice$/, { trait: 'double_hit' }],
  [/^Adjacent Enemy Troops cannot Block Damage$/, { trait: 'anti_block' }],
  [/^Limited range but counts as Melee$/, { trait: 'reach' }],
  [/^20% more Damage and Life for each other Vampiric army placement$/, { trait: 'blood_bond' }],
  [/^100% more Damage and Life if there are no Adjacent Allied Troops$/, { trait: 'lone' }],
  [/^Not removed from army on death$/, { trait: 'undying' }],
  [/^Dies at the end of battle$/, { trait: 'dies_after' }],
  [/^Allied Troops in front are Invigorated$/, { buff: 'front_invigorate' }],
  [/^Allied Troops in front are Intangible$/, { buff: 'front_intangible' }],
  [/^Aligned Allied Troops are Inspired$/, { buff: 'aligned_inspire' }],
  [/^Aligned Enemy Troops are Siphoned$/, { buff: 'aligned_siphon' }],
  [/^Adjacent Allied Troops have Endurance$/, { buff: 'adj_endurance' }],
  [/^Empowers Adjacent Melee Troops with Fire Damage$/, { buff: 'adj_fire' }],
  [/^Empowers Adjacent Melee Troops with Lightning Damage$/, { buff: 'adj_lightning' }],
];

/** Splits one poe2db mod block into the game's mod lines. ", preventing" belongs to the daze line. */
export function splitEnglishMods(block: string): string[] {
  return block
    .split(/, (?!preventing)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Splits a zh mod block; the game joins mods with an ASCII ", " and uses a full-width comma inside one. */
export function splitZhMods(block: string): string[] {
  return block
    .split(', ')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function modEffects(englishMods: string[]): ModEffects {
  const out: ModEffects = { counters: [], traits: [], buffs: [] };
  for (const mod of englishMods) {
    const text = mod.replace(/\s+/g, ' ').trim();
    const row = PHRASES.find(([re]) => re.test(text));
    if (!row) throw new Error(`Unknown troop mod: "${text}"`);
    const effect = row[1];
    if ('counter' in effect) out.counters.push(effect.counter);
    else if ('trait' in effect) out.traits.push(effect.trait);
    else out.buffs.push(effect.buff);
  }
  // A troop with no elemental or unholy damage deals physical damage.
  const damageTraits: Trait[] = ['dmg_fire', 'dmg_cold', 'dmg_lightning', 'dmg_unholy'];
  if (!out.traits.some((t) => damageTraits.includes(t))) out.traits.unshift('dmg_phys');
  return out;
}
