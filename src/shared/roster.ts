// The player's troops as last read from the army roster screen, kept between runs.
import type { PlanOptions } from '../core/types';
import type { Settings } from './settings';

export interface SavedRoster {
  /** ISO time of the read. */
  scannedAt: string;
  /** One entry per troop, its count summed over every army and the reserves. */
  troops: { troopId: string; count: number }[];
}

/** troop id → count, for the planner's `owned` option; troops with fewer than `min` are left out. */
export const ownedMap = (r: SavedRoster, min = 1): Record<string, number> =>
  Object.fromEntries(r.troops.filter((x) => x.count >= min).map((x) => [x.troopId, x.count]));

/** Never throws: anything that is not a roster of known troops reads as no roster. */
export function parseRoster(raw: unknown, knownIds: ReadonlySet<string>): SavedRoster | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.scannedAt !== 'string' || !Array.isArray(o.troops)) return null;
  const troops = o.troops.flatMap((x: unknown) => {
    const e = x as Record<string, unknown> | null;
    return e && typeof e.troopId === 'string' && knownIds.has(e.troopId) && Number.isInteger(e.count) && (e.count as number) > 0 ? [{ troopId: e.troopId, count: e.count as number }] : [];
  });
  return troops.length > 0 ? { scannedAt: o.scannedAt, troops } : null;
}

/** The planner options a run uses: the settings, plus the roster when it is on and there is one. */
export function planOptions(s: Settings, roster: SavedRoster | null): PlanOptions {
  // Every troop the roster holds is ours to use, whatever its faction.
  return { myFaction: 'all', excludeNeutral: false, owned: s.useRoster && roster ? ownedMap(roster, s.minOwned) : null, splitStacks: s.splitStacks };
}

/** One entry per troop over all roster cells, the largest count first. */
export function rosterFromCells(cells: readonly { troopId: string; count: number }[], scannedAt: string): SavedRoster {
  const total = new Map<string, number>();
  for (const c of cells) total.set(c.troopId, (total.get(c.troopId) ?? 0) + c.count);
  return { scannedAt, troops: [...total].map(([troopId, count]) => ({ troopId, count })).sort((a, b) => b.count - a.count || a.troopId.localeCompare(b.troopId)) };
}
