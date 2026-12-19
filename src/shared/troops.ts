// The troop table every process uses: poe2db's data plus the hand-kept element icons.
import troopData from '../../data/troops.json';
import elementLists from '../../data/elements.json';
import { withElements } from '../core/elements';
import type { TroopTable } from '../core/types';

export const TROOPS = withElements((troopData as TroopTable).troops, elementLists);
