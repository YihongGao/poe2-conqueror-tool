// The shapes every layer shares: the troop table (data/troops.json), the enemy army read from the
// screen, and the counter plan the engine returns. Pure types, no Electron.

export const FACTIONS = ['none', 'ezomyte', 'maraketh', 'karui', 'sanguar'] as const;
export type Faction = (typeof FACTIONS)[number];

/** What a troop is. `counters` on a troop names the tags it deals more damage to. */
export const TAGS = ['human', 'undead', 'beast', 'gargantuan', 'lightweight', 'melee', 'ranged'] as const;
export type Tag = (typeof TAGS)[number];

/** The five tags a troop can deal "100% more damage" to. */
export const COUNTER_TAGS = ['gargantuan', 'undead', 'beast', 'human', 'lightweight'] as const satisfies readonly Tag[];
export type CounterTag = (typeof COUNTER_TAGS)[number];

/** What a troop does or resists in combat, derived from its mod text (see core/mods.ts). */
export const TRAITS = [
  'dmg_phys', // deals physical damage (no elemental or unholy damage mod)
  'dmg_fire',
  'dmg_cold',
  'dmg_lightning',
  'dmg_unholy', // uses unholy magic
  'anti_ranged', // takes 75% less damage from enemy ranged damage
  'phys_res', // takes 50% / 90% less physical damage
  'immune_unholy', // cannot be damaged by unholy magic
  'immune_daze', // cannot be dazed
  'resist_lightning', // resistant to lightning damage
  'resist_fire', // the next five come from data/elements.json (the game's tooltip icons), not from mod text
  'resist_cold',
  'vuln_fire', // takes 100% more damage from fire
  'vuln_cold',
  'vuln_lightning',
  'daze_close', // dazes closer enemy troops
  'daze_distant', // dazes distant enemy troops
  'snipe_back', // targets distant enemy troops
  'double_hit', // deals damage twice
  'anti_block', // adjacent enemy troops cannot block
  'reach', // limited range but counts as melee
  'blood_bond', // more damage and life per other vampire slot in the army
  'lone', // more damage and life with no adjacent allies
  'undying', // not removed from the army on death
  'dies_after', // dies at the end of the battle
] as const;
export type Trait = (typeof TRAITS)[number];

/** Effects a troop gives to the troops around it. */
export const BUFFS = [
  'front_invigorate', // allies in front are invigorated
  'front_intangible', // allies in front are intangible
  'aligned_inspire', // allies aligned with this troop are inspired
  'aligned_siphon', // enemy troops aligned with this troop are siphoned
  'adj_endurance', // adjacent allies have endurance
  'adj_fire', // empowers adjacent melee troops with fire damage
  'adj_lightning', // empowers adjacent melee troops with lightning damage
] as const;
export type Buff = (typeof BUFFS)[number];

export type Lang = 'tw' | 'cn' | 'en';

export interface Troop {
  /** Stable id from the English name, e.g. `azak_spearfighter`. */
  id: string;
  /** Portrait file stem in data/portraits/, from poe2db's Portraits/<folder>/<name>, e.g. `Neutral-SavageSpear`. */
  portrait: string;
  faction: Faction;
  tags: Tag[];
  counters: CounterTag[];
  traits: Trait[];
  buffs: Buff[];
  power: number;
  life: number;
  damage: number;
  /** Atlas cost in gold; null for troops that cannot be bought on the atlas (the Twilight Order). */
  cost: number | null;
  name: Record<Lang, string>;
  /** Mod lines as the game shows them, one entry per line. */
  mods: Record<Lang, string[]>;
}

export interface TroopTable {
  /** Where and when the table was built, e.g. `poe2db.tw 2026-12-19`. */
  source: string;
  troops: Troop[];
}

/**
 * The enemy army: 8 slots, index 0..3 = back row (II, the top row on screen) left to right,
 * 4..7 = front row (I, the bottom row). A null slot is empty.
 */
export type EnemySlot = { troopId: string; count: number } | null;
export type EnemyArmy = EnemySlot[];

export type Row = 'front' | 'back';
export const slotRow = (index: number): Row => (index < 4 ? 'back' : 'front');
export const slotCol = (index: number): number => index % 4;

/** Why a troop scored for (reason) or against (warning): a key from the counter vocabulary and its weight 0..1. */
export interface ScoreNote {
  key: string;
  weight: number;
}

export interface ScoredTroop {
  troopId: string;
  score: number;
  reasons: ScoreNote[];
  warnings: ScoreNote[];
}

export interface FormationSlot {
  troopId: string;
  /** The key that best explains the pick: a reason key or a buff. */
  tagKey: string | null;
  /** The enemy troop this slot faces when it beats ours, and what it beats it with (chip keys); null when none does. */
  /** The enemies in this column (front and back) that beat the troop here; empty when none does. */
  threats: {
    troopId: string;
    keys: string[];
    /** Set when this troop beats that enemy too (a mutual counter): the two slots' 戰力; ours is null without a roster. */
    mutual: { mine: number | null; theirs: number } | null;
  }[];
}

export interface CounterPlan {
  totalPower: number;
  /** The enemy's 戰力 as the game shows it: count × troop power, summed. */
  enemyPower: number;
  /** Ours with every owned unit of each formation troop sent in; null without a roster. */
  myPower: number | null;
  /**
   * In a siege battle, ours once the Siege Weapon takes the back-row middle slot that costs more: a troop only in
   * that slot stays out, one that fills another slot too moves its units there. Null without a roster or siege.
   */
  siegePower: number | null;
  activeCount: number;
  /** Enemy composition by tag, percent of weighted power, largest first. */
  breakdown: { tag: Tag; pct: number }[];
  /** Our front row (I), columns 0..3, facing the enemy's columns. */
  front: (FormationSlot | null)[];
  /** Our back row (II), columns 0..3. */
  back: (FormationSlot | null)[];
  recommended: ScoredTroop[];
  supports: ScoredTroop[];
  avoid: ScoredTroop[];
}

export interface PlanOptions {
  /** Restrict our candidates to one faction plus neutral troops; 'all' allows every troop. */
  myFaction: Faction | 'all';
  /** Leave neutral troops out of the candidates. */
  excludeNeutral: boolean;
  /** Troops the player owns, troop id → count; null allows every troop. */
  owned: Readonly<Record<string, number>> | null;
  /** One troop may fill several formation slots (the game lets a stack be split); with `owned`, at most one slot per unit. */
  splitStacks: boolean;
  /** Troops the player turned down for one formation slot (換一個), keyed by `slotKey`; absent means none. */
  skip?: Readonly<Record<string, readonly string[]>>;
  /** The battle requires a Siege Weapon: it takes one of our back row's two middle slots, which one is random. */
  siege?: boolean;
}

export type FormationRow = 'front' | 'back';

/** The key of a formation slot in `PlanOptions.skip`. */
export const slotKey = (row: FormationRow, col: number): string => `${row}-${col}`;

/** An RGBA image in memory, row-major, 4 bytes per pixel. */
export interface Rgba {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}
