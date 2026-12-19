import { describe, expect, it } from 'vitest';
import { parseTroops } from './poe2db';

const card = (portrait: string, body: string) =>
  `<div class="col"><div class="d-flex border-top rounded"><div class="flex-shrink-0"><img src="https://cdn.poe2db.tw/image/Art/2DArt/UIImages/InGame/Conquerors/Portraits/${portrait}.webp" class="size64" /></div><div class="flex-grow-1 ms-2">${body}</div></div></div>`;

const page = (...cards: string[]) =>
  `<h5 class="card-header">Quest 任務 /17</h5>...<h5 class="card-header">Troops /3 </h5><div class="row">${cards.join('')}</div><h5 class="card-header">Buildings /69</h5>`;

const rhino = card(
  'Neutral/SmallPortraitRhino',
  'Elephant Tortoise<div><span class="text-secondary">Faction:</span> None</div><div><span class="KeywordPopups" data-hover="x">Beast</span>, Gargantuan, Melee</div><div><span class="text-secondary">Power:</span> 32</div><div><span class="text-secondary">Life:</span> 3,392</div><div><span class="text-secondary">Damage:</span> 120</div><div><span class="text-secondary">Atlas Cost:</span> 800 Gold</div><div class="explicitMod">Deals 100% more Damage to Lightweight</div><div>Flavour.</div>',
);
const archer = card(
  'TwilightOrder/SmallPortraitArcher',
  'Faithful Archer<div><span class="text-secondary">Faction:</span> None</div><div>Human, Ranged</div><div><span class="text-secondary">Power:</span> 9</div><div><span class="text-secondary">Life:</span> 144</div><div><span class="text-secondary">Damage:</span> 24</div><div class="explicitMod">Deals 100% more Damage to Troops Vulnerable to Fire.\nDeals 50% less Damage to Troops Resistant to Fire</div><div>Flavour.</div>',
);

describe('parseTroops', () => {
  it('reads each Troops card, including tags wrapped in keyword popups and troops without an atlas cost', () => {
    const troops = parseTroops(page(rhino, archer));
    expect(troops).toEqual([
      { portrait: 'Neutral/Rhino', name: 'Elephant Tortoise', faction: 'None', tags: ['Beast', 'Gargantuan', 'Melee'], power: 32, life: 3392, damage: 120, atlasCost: 800, modBlocks: ['Deals 100% more Damage to Lightweight'] },
      { portrait: 'TwilightOrder/Archer', name: 'Faithful Archer', faction: 'None', tags: ['Human', 'Ranged'], power: 9, life: 144, damage: 24, atlasCost: null, modBlocks: ['Deals 100% more Damage to Troops Vulnerable to Fire.\nDeals 50% less Damage to Troops Resistant to Fire'] },
    ]);
  });

  it('keeps one entry for a troop the page lists twice', () => {
    expect(parseTroops(page(rhino, rhino))).toHaveLength(1);
  });
});
