// npm run data: rebuilds data/troops.json and data/portraits/*.png from poe2db.
// The troop table and portraits come from poe2db.tw (CC BY-NC-SA 3.0); see data/README.md.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { modEffects, splitEnglishMods, splitZhMods } from '../src/core/mods';
import { FACTIONS, TAGS, type Faction, type Lang, type Tag, type Troop, type TroopTable } from '../src/core/types';
import { parseTroops, portraitUrl, type Poe2dbTroop } from './poe2db';

const PAGE = 'Conquerors_of_Wraeclast_league';
const SITE_LANG: Record<Lang, string> = { tw: 'tw', cn: 'cn', en: 'us' };
const UA = { 'User-Agent': 'Mozilla/5.0 (poe2-conqueror-tool data build)' };

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function faction(name: string): Faction {
  const f = (name === 'None' ? 'none' : name.toLowerCase()) as Faction;
  if (!FACTIONS.includes(f)) throw new Error(`Unknown faction "${name}"`);
  return f;
}

function tag(name: string): Tag {
  const t = name.toLowerCase().replace(/s$/, '') as Tag;
  if (!TAGS.includes(t)) throw new Error(`Unknown troop tag "${name}"`);
  return t;
}

/** Portrait key → file stem, e.g. Neutral/SavageSpear → Neutral-SavageSpear. */
export const portraitFile = (key: string) => key.replace('/', '-');

async function main() {
  const pages = {} as Record<Lang, Poe2dbTroop[]>;
  for (const lang of Object.keys(SITE_LANG) as Lang[]) {
    const html = await (await get(`https://poe2db.tw/${SITE_LANG[lang]}/${PAGE}`)).text();
    pages[lang] = parseTroops(html);
  }
  const zhBy = (lang: 'tw' | 'cn') => new Map(pages[lang].map((t) => [t.portrait, t]));
  const tw = zhBy('tw');
  const cn = zhBy('cn');

  const troops: Troop[] = pages.en.map((en) => {
    const t = tw.get(en.portrait);
    const c = cn.get(en.portrait);
    if (!t || !c) throw new Error(`${en.portrait} missing on the tw or cn page`);
    const enMods = en.modBlocks.flatMap(splitEnglishMods);
    const effects = modEffects(enMods);
    return {
      id: slug(en.name),
      portrait: portraitFile(en.portrait),
      faction: faction(en.faction),
      tags: en.tags.map(tag),
      ...effects,
      power: en.power,
      life: en.life,
      damage: en.damage,
      cost: en.atlasCost,
      name: { tw: t.name, cn: c.name, en: en.name },
      mods: { tw: t.modBlocks.flatMap(splitZhMods), cn: c.modBlocks.flatMap(splitZhMods), en: enMods },
    };
  });

  const ids = new Set<string>();
  for (const t of troops) {
    if (ids.has(t.id)) throw new Error(`Duplicate troop id ${t.id}`);
    ids.add(t.id);
    if (!t.tags.includes('melee') && !t.tags.includes('ranged')) throw new Error(`${t.id} is neither melee nor ranged: ${t.tags}`);
  }

  const table: TroopTable = { source: `poe2db.tw ${new Date().toISOString().slice(0, 10)}`, troops };
  fs.mkdirSync('data/portraits', { recursive: true });
  fs.writeFileSync('data/troops.json', JSON.stringify(table, null, 2) + '\n');

  for (const en of pages.en) {
    const out = path.join('data/portraits', `${portraitFile(en.portrait)}.png`);
    const webp = Buffer.from(await (await get(portraitUrl(en.portrait, 'Medium'))).arrayBuffer());
    await sharp(webp).png().toFile(out);
  }
  console.log(`${troops.length} troops → data/troops.json, portraits → data/portraits/`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
