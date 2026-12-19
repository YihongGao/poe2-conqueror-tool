import { describe, expect, it } from 'vitest';
import troopData from '../../data/troops.json';
import elementLists from '../../data/elements.json';
import { withElements } from './elements';
import type { TroopTable } from './types';

const raw = (troopData as TroopTable).troops;

describe('withElements', () => {
  it('reads data/elements.json: every list and name exists in the troop table', () => {
    const troops = withElements(raw, elementLists);
    expect(troops.find((t) => t.name.tw === '古靈狙擊手')!.traits).toContain('vuln_fire');
    expect(troops.find((t) => t.name.tw === '先祖嚮導')!.traits).toEqual(expect.arrayContaining(['vuln_fire', 'vuln_cold', 'vuln_lightning']));
  });

  it('refuses a name the table does not have, so a typo cannot silently drop a weakness', () => {
    expect(() => withElements(raw, { 怕火: ['古靈阻擊手'] })).toThrow('古靈阻擊手');
  });
});
