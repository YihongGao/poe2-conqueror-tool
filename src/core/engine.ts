// The counter engine: scores every candidate troop against the enemy army and lays out a 2×4
// formation. Pure TypeScript, no I/O.
import type { CounterPlan, EnemyArmy, PlanOptions, Troop } from './types';

/** Returns null when the army has no troops. */
export function computeCounterPlan(army: EnemyArmy, troops: Troop[], options: PlanOptions): CounterPlan | null {
  void army;
  void troops;
  void options;
  throw new Error('computeCounterPlan: not implemented yet');
}
