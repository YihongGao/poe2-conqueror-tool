// Element weaknesses and resistances, which poe2db does not list: the game shows them only as icons in a
// troop's tooltip. data/elements.json holds them by zh-TW name, filled in by hand from those icons.
import type { Trait, Troop } from './types';

const TRAITS_BY_LIST = {
  怕火: 'vuln_fire',
  怕冰: 'vuln_cold',
  怕電: 'vuln_lightning',
  抗火: 'resist_fire',
  抗冰: 'resist_cold',
  抗電: 'resist_lightning',
  查過沒有: null,
} as const satisfies Record<string, Trait | null>;

export type ElementLists = Partial<Record<keyof typeof TRAITS_BY_LIST, string[]>>;

/** The troops with each list's trait added. Throws on a list or a troop name the table does not have. */
export function withElements(troops: Troop[], lists: ElementLists): Troop[] {
  const added = new Map<string, Trait[]>();
  for (const [list, names] of Object.entries(lists)) {
    if (!(list in TRAITS_BY_LIST)) throw new Error(`data/elements.json: unknown list "${list}"`);
    const trait = TRAITS_BY_LIST[list as keyof typeof TRAITS_BY_LIST];
    for (const name of names ?? []) {
      const troop = troops.find((t) => t.name.tw === name);
      if (!troop) throw new Error(`data/elements.json: no troop named "${name}" in ${list}`);
      if (trait) added.set(troop.id, [...(added.get(troop.id) ?? []), trait]);
    }
  }
  return troops.map((t) => {
    const traits = added.get(t.id);
    return traits ? { ...t, traits: [...new Set([...t.traits, ...traits])] } : t;
  });
}
