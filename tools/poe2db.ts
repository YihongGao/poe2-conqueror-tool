// Parses the "Troops" card list on poe2db's Conquerors of Wraeclast league page
// (https://poe2db.tw/<lang>/Conquerors_of_Wraeclast_league). One card per troop; a few troops are
// listed twice (once with an extra Bastion Cost), so cards are deduplicated by portrait.

export interface Poe2dbTroop {
  /** Portrait key: folder and name below Portraits/, e.g. `Neutral/SavageSpear`. */
  portrait: string;
  name: string;
  faction: string;
  tags: string[];
  power: number;
  life: number;
  damage: number;
  /** Null for troops that cannot be bought on the atlas (the Twilight Order). */
  atlasCost: number | null;
  /** One entry per explicitMod block, tags stripped, the line break inside a mod kept as "\n". */
  modBlocks: string[];
}

const stripTags = (html: string) =>
  html
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();

export function troopsSection(html: string): string {
  const start = html.indexOf('<h5 class="card-header">Troops /');
  if (start < 0) throw new Error('poe2db page has no Troops section');
  const end = html.indexOf('<h5 class="card-header">', start + 10);
  return html.slice(start, end < 0 ? undefined : end);
}

const optionalStat = (card: string, label: string): number | null => {
  const m = card.match(new RegExp(`<span class="text-secondary">${label}:</span>\\s*([\\d,]+)`));
  return m ? Number(m[1].replace(/,/g, '')) : null;
};

const stat = (card: string, label: string): number => {
  const n = optionalStat(card, label);
  if (n === null) throw new Error(`poe2db troop card has no ${label}: ${card.slice(0, 200)}`);
  return n;
};

export function parseTroops(html: string): Poe2dbTroop[] {
  const section = troopsSection(html);
  const cards = section.split('<div class="col">').slice(1);
  const byPortrait = new Map<string, Poe2dbTroop>();
  for (const card of cards) {
    const portrait = card.match(/Conquerors\/Portraits\/([^/"]+)\/SmallPortrait([^/".]+)\.webp/);
    if (!portrait) throw new Error(`poe2db troop card has no portrait: ${card.slice(0, 200)}`);
    const key = `${portrait[1]}/${portrait[2]}`;
    if (byPortrait.has(key)) continue;
    const body = card.slice(card.indexOf('<div class="flex-grow-1 ms-2">') + '<div class="flex-grow-1 ms-2">'.length);
    const name = stripTags(body.slice(0, body.indexOf('<div>')));
    const faction = stripTags(body.match(/<span class="text-secondary">Faction:<\/span>([^<]*)<\/div>/)?.[1] ?? '');
    const afterFaction = body.slice(body.indexOf('</div>', body.indexOf('Faction:')) + 6);
    // The tag line may wrap a tag in a keyword-popup span, e.g. <span ...>Beast</span>, Gargantuan, Melee.
    const tagLine = afterFaction.match(/^<div>((?:(?!<div)[\s\S])*?)<\/div>/)?.[1] ?? '';
    if (tagLine.includes('text-secondary')) throw new Error(`poe2db troop card has no tag line: ${name}`);
    const tags = stripTags(tagLine)
      .split(/,\s*/)
      .filter(Boolean);
    const modBlocks = [...body.matchAll(/<div class="explicitMod">([\s\S]*?)<\/div>/g)].map((m) => stripTags(m[1]));
    byPortrait.set(key, {
      portrait: key,
      name,
      faction,
      tags,
      power: stat(body, 'Power'),
      life: stat(body, 'Life'),
      damage: stat(body, 'Damage'),
      atlasCost: optionalStat(body, 'Atlas Cost'),
      modBlocks,
    });
  }
  return [...byPortrait.values()];
}

export const portraitUrl = (key: string, size: 'Small' | 'Medium' | 'Large') => {
  const [folder, name] = key.split('/');
  return `https://cdn.poe2db.tw/image/Art/2DArt/UIImages/InGame/Conquerors/Portraits/${folder}/${size}Portrait${name}.webp`;
};
