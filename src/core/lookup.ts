import type { GameId } from './types';

export type LookupLinkKind = 'wiki' | 'poedb-item' | 'poedb-class';

export interface LookupLink {
  id: string;
  kind: LookupLinkKind;
  /** Long label used in the Ctrl + Q chooser. */
  label: string;
  /** Compact label used in the Price Check item panel. */
  shortLabel: string;
  detail: string;
  url: string;
  game: GameId;
}

interface ClassPage {
  /** Path segment on PoE2DB / PoEDB, e.g. "Daggers" or "One_Hand_Swords". */
  page: string;
  label: string;
  /** Whether the page has a `#ModifiersCalc` section. */
  mods: boolean;
}

/**
 * Current PoE 1 and PoE 2 clipboard items both include `Item Class: ...`, so
 * the class page can be resolved directly for either game. Only pages that
 * actually expose a `#ModifiersCalc` section get that anchor;
 * armour/jewellery/flask list pages link without it.
 */
const POE2_CLASS_PAGES: Record<string, ClassPage> = {
  daggers: { page: 'Daggers', label: 'Daggers', mods: true },
  claws: { page: 'Claws', label: 'Claws', mods: true },
  bows: { page: 'Bows', label: 'Bows', mods: true },
  crossbows: { page: 'Crossbows', label: 'Crossbows', mods: true },
  wands: { page: 'Wands', label: 'Wands', mods: true },
  sceptres: { page: 'Sceptres', label: 'Sceptres', mods: true },
  staves: { page: 'Staves', label: 'Staves', mods: true },
  quarterstaves: { page: 'Quarterstaves', label: 'Quarterstaves', mods: true },
  spears: { page: 'Spears', label: 'Spears', mods: true },
  flails: { page: 'Flails', label: 'Flails', mods: true },
  traps: { page: 'Traps', label: 'Traps', mods: true },
  talismans: { page: 'Talismans', label: 'Talismans', mods: true },
  'one hand swords': { page: 'One_Hand_Swords', label: 'One Hand Swords', mods: true },
  'two hand swords': { page: 'Two_Hand_Swords', label: 'Two Hand Swords', mods: true },
  'one hand axes': { page: 'One_Hand_Axes', label: 'One Hand Axes', mods: true },
  'two hand axes': { page: 'Two_Hand_Axes', label: 'Two Hand Axes', mods: true },
  'one hand maces': { page: 'One_Hand_Maces', label: 'One Hand Maces', mods: true },
  'two hand maces': { page: 'Two_Hand_Maces', label: 'Two Hand Maces', mods: true },
  rings: { page: 'Rings', label: 'Rings', mods: true },
  amulets: { page: 'Amulets', label: 'Amulets', mods: true },
  belts: { page: 'Belts', label: 'Belts', mods: true },
  quivers: { page: 'Quivers', label: 'Quivers', mods: true },
  foci: { page: 'Foci', label: 'Foci', mods: true },
  bucklers: { page: 'Bucklers', label: 'Bucklers', mods: true },
  charms: { page: 'Charms', label: 'Charms', mods: true },
  coin: { page: 'Coin', label: 'Coin', mods: false },
  coins: { page: 'Coin', label: 'Coin', mods: false },
  'body armours': { page: 'Body_Armours', label: 'Body Armours', mods: false },
  helmets: { page: 'Helmets', label: 'Helmets', mods: false },
  gloves: { page: 'Gloves', label: 'Gloves', mods: false },
  boots: { page: 'Boots', label: 'Boots', mods: false },
  shields: { page: 'Shields', label: 'Shields', mods: false },
  jewels: { page: 'Jewels', label: 'Jewels', mods: false },
  flasks: { page: 'Flasks', label: 'Flasks', mods: false },
  'life flasks': { page: 'Life_Flasks', label: 'Life Flasks', mods: false },
  'mana flasks': { page: 'Mana_Flasks', label: 'Mana Flasks', mods: false },
  'utility flasks': { page: 'Utility_Flasks', label: 'Utility Flasks', mods: false },
  waystones: { page: 'Waystones', label: 'Waystones', mods: false },
  tablets: { page: 'Tablets', label: 'Tablets', mods: false },
  // PoE 1-only class names
  'thrusting one hand swords': { page: 'Thrusting_One_Hand_Swords', label: 'Thrusting One Hand Swords', mods: true },
  'rune daggers': { page: 'Rune_Daggers', label: 'Rune Daggers', mods: true },
  warstaves: { page: 'Warstaves', label: 'Warstaves', mods: true },
  tinctures: { page: 'Tinctures', label: 'Tinctures', mods: false },
};

/** Strip suffixes such as " (Tier 15)" from a base type before building a URL. */
export function normalizeItemTypeName(baseType: string): string {
  return baseType
    .replace(/\s*\(Tier\s*[^)]*\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function wikiSlug(name: string): string {
  return encodeURIComponent(name.trim().replace(/\s+/g, '_'));
}

function inferClassPage(itemClass: string | undefined, baseType: string): ClassPage | undefined {
  if (itemClass) {
    const key = itemClass.trim().toLowerCase();
    const mapped = POE2_CLASS_PAGES[key];
    if (mapped) return mapped;
    // Currency, gem and card pages on PoE2DB / PoEDB are browse lists rather
    // than item-type pages, so only the Wiki + direct item page are offered
    // for those.
    if (/currency|gem|card/i.test(itemClass)) return undefined;
  }
  // Older PoE 1 copies have no Item Class line; infer unambiguous suffixes.
  const b = baseType.toLowerCase();
  if (/\bring$/i.test(b)) return { page: 'Rings', label: 'Rings', mods: true };
  if (/\bamulet$/i.test(b)) return { page: 'Amulets', label: 'Amulets', mods: true };
  if (/\bbelt$/i.test(b)) return { page: 'Belts', label: 'Belts', mods: true };
  if (/\bquiver$/i.test(b)) return { page: 'Quivers', label: 'Quivers', mods: true };
  if (/\bdagger$/i.test(b)) return { page: 'Daggers', label: 'Daggers', mods: true };
  if (/\bclaw$/i.test(b)) return { page: 'Claws', label: 'Claws', mods: true };
  if (/\bwand$/i.test(b)) return { page: 'Wands', label: 'Wands', mods: true };
  if (/\bsceptre$/i.test(b)) return { page: 'Sceptres', label: 'Sceptres', mods: true };
  if (/\bstaff$/i.test(b)) return { page: 'Staves', label: 'Staves', mods: true };
  if (/\bbow$/i.test(b)) return { page: 'Bows', label: 'Bows', mods: true };
  if (/\b(shield|buckler|focus)$/i.test(b)) return { page: 'Shields', label: 'Shields', mods: false };
  if (/\b(boots|greaves|shoes|slippers|treads|striders|sandals)$/i.test(b)) {
    return { page: 'Boots', label: 'Boots', mods: false };
  }
  if (/\b(gloves|gauntlets|mitts|grips|handwraps)$/i.test(b)) {
    return { page: 'Gloves', label: 'Gloves', mods: false };
  }
  if (
    /\b(helmet|helm|hood|mask|cap|crown|circlet|hat|burgonet|sallet|bascinet|greathelm|diadem|tiara|mitre)$/i.test(b)
  ) {
    return { page: 'Helmets', label: 'Helmets', mods: false };
  }
  if (/\bjewel$/i.test(b)) return { page: 'Jewels', label: 'Jewels', mods: false };
  if (/\b(flask|tincture)$/i.test(b)) return { page: 'Flasks', label: 'Flasks', mods: false };
  return undefined;
}

/**
 * Build the Ctrl + Q lookup links for an item:
 *   1. Community wiki page for the unique item name, or the base type otherwise.
 *   2. Direct PoE2DB / PoEDB item page for the same target.
 *   3. PoE2DB / PoEDB class page - with `#ModifiersCalc` when that class page
 *      has a modifier calculator (e.g. https://poe2db.tw/us/Daggers#ModifiersCalc).
 */
export function buildLookupLinks(item: {
  game: GameId;
  baseType: string;
  name?: string;
  rarity?: string;
  itemClass?: string;
}): LookupLink[] {
  const typeName = normalizeItemTypeName(item.baseType) || item.baseType;
  // Unique items have their own wiki/database pages (e.g. a unique Diamond
  // jewel "Pale Sovereign's Demand" is not the base Diamond page). Magic and
  // rare display names use the resolved base type instead.
  const uniqueName = item.rarity?.trim().toLowerCase() === 'unique' ? normalizeItemTypeName(item.name ?? '') : '';
  const targetName = uniqueName || typeName;
  const slug = wikiSlug(targetName);
  const game = item.game;
  const wikiHost = game === 'poe2' ? 'https://www.poe2wiki.net/wiki/' : 'https://www.poewiki.net/wiki/';
  const dbHost = game === 'poe2' ? 'https://poe2db.tw/us/' : 'https://poedb.tw/us/';
  const wikiName = game === 'poe2' ? 'PoE2 Wiki' : 'PoE Wiki';
  const dbName = game === 'poe2' ? 'PoE2DB' : 'PoEDB';

  const links: LookupLink[] = [
    {
      id: 'wiki',
      kind: 'wiki',
      label: `${wikiName} - ${targetName}`,
      shortLabel: 'Wiki',
      detail: uniqueName
        ? `Unique item page for ${targetName} on ${wikiName}`
        : `Item type page for ${targetName} on ${wikiName}`,
      url: `${wikiHost}${slug}`,
      game,
    },
    {
      id: 'poedb-item',
      kind: 'poedb-item',
      label: `${dbName} - ${targetName}`,
      shortLabel: dbName,
      detail: uniqueName
        ? `${targetName} unique item: stats and modifiers`
        : `${targetName} base item: stats, requirements and modifiers`,
      url: `${dbHost}${slug}`,
      game,
    },
  ];

  const classPage = inferClassPage(item.itemClass, typeName);
  if (classPage) {
    links.push({
      id: 'poedb-class',
      kind: 'poedb-class',
      label: `${dbName} — ${classPage.label}${classPage.mods ? ' modifiers' : ''}`,
      shortLabel: `${classPage.label}${classPage.mods ? ' mods' : ''}`,
      detail: classPage.mods
        ? `All ${classPage.label} modifiers with the crafting calculator`
        : `${classPage.label} base items and modifiers`,
      url: `${dbHost}${classPage.page}${classPage.mods ? '#ModifiersCalc' : ''}`,
      game,
    });
  }
  return links;
}
