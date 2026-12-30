import type { GameId, ItemCategory, Rarity } from './types';

export interface TradeCategoryInput {
  game: GameId;
  itemClass?: string;
  category?: ItemCategory;
  baseType?: string;
}

/**
 * Trade-site `type_filters.filters.category.option` values by clipboard item
 * class. These are the exact category ids from the official
 * `/api/trade{,2}/data/filters` options (for example `weapon.onesword` is
 * "Any One-Handed Sword" and `weapon.dagger` is "Any Dagger").
 */
const CLASS_TRADE_CATEGORY: Record<GameId, Record<string, string>> = {
  poe1: {
    claws: 'weapon.claw',
    daggers: 'weapon.dagger',
    'rune daggers': 'weapon.runedagger',
    wands: 'weapon.wand',
    'one hand swords': 'weapon.onesword',
    'thrusting one hand swords': 'weapon.rapier',
    'one hand axes': 'weapon.oneaxe',
    'one hand maces': 'weapon.onemace',
    sceptres: 'weapon.sceptre',
    staves: 'weapon.staff',
    warstaves: 'weapon.warstaff',
    'two hand swords': 'weapon.twosword',
    'two hand axes': 'weapon.twoaxe',
    'two hand maces': 'weapon.twomace',
    bows: 'weapon.bow',
    'fishing rods': 'weapon.rod',
    'body armours': 'armour.chest',
    boots: 'armour.boots',
    gloves: 'armour.gloves',
    helmets: 'armour.helmet',
    shields: 'armour.shield',
    quivers: 'armour.quiver',
    rings: 'accessory.ring',
    amulets: 'accessory.amulet',
    belts: 'accessory.belt',
    trinkets: 'accessory.trinket',
    jewels: 'jewel.base',
    'abyss jewels': 'jewel.abyss',
    'cluster jewels': 'jewel.cluster',
    'life flasks': 'flask',
    'mana flasks': 'flask',
    'hybrid flasks': 'flask',
    'utility flasks': 'flask',
    'critical utility flasks': 'flask',
    flasks: 'flask',
    tinctures: 'tincture',
    maps: 'map',
    'map fragments': 'map.fragment',
    'divination cards': 'card',
    'stackable currency': 'currency',
    'skill gems': 'gem.activegem',
    'support gems': 'gem.supportgem',
    'awakened support gems': 'gem.supportgemplus',
    gems: 'gem',
    'expedition logbooks': 'logbook',
    logbooks: 'logbook',
    'heist equipment': 'heistequipment',
    contracts: 'heistmission.contract',
    blueprints: 'heistmission.blueprint',
    relics: 'sanctum.relic',
    corpses: 'corpse',
    idols: 'idol',
    grafts: 'graft',
    wombgifts: 'wombgift',
    'enshrouded items': 'enshrouded',
    charts: 'chart',
    viscera: 'viscera',
  },
  poe2: {
    claws: 'weapon.claw',
    daggers: 'weapon.dagger',
    wands: 'weapon.wand',
    sceptres: 'weapon.sceptre',
    staves: 'weapon.staff',
    quarterstaves: 'weapon.warstaff',
    spears: 'weapon.spear',
    flails: 'weapon.flail',
    traps: 'weapon.trap',
    talismans: 'weapon.talisman',
    'one hand swords': 'weapon.onesword',
    'one hand axes': 'weapon.oneaxe',
    'one hand maces': 'weapon.onemace',
    'two hand swords': 'weapon.twosword',
    'two hand axes': 'weapon.twoaxe',
    'two hand maces': 'weapon.twomace',
    bows: 'weapon.bow',
    crossbows: 'weapon.crossbow',
    'fishing rods': 'weapon.rod',
    helmets: 'armour.helmet',
    'body armours': 'armour.chest',
    gloves: 'armour.gloves',
    boots: 'armour.boots',
    shields: 'armour.shield',
    'tower shields': 'armour.towershield',
    targes: 'armour.targe',
    'crest shields': 'armour.crestshield',
    bucklers: 'armour.buckler',
    foci: 'armour.focus',
    focus: 'armour.focus',
    quivers: 'armour.quiver',
    rings: 'accessory.ring',
    amulets: 'accessory.amulet',
    belts: 'accessory.belt',
    coins: 'accessory',
    coin: 'accessory',
    jewels: 'jewel',
    'life flasks': 'flask.life',
    'mana flasks': 'flask.mana',
    charms: 'flask.charm',
    flasks: 'flask',
    waystones: 'map.waystone',
    tablets: 'map.tablet',
    'map fragments': 'map.fragment',
    fragments: 'map.fragment',
    logbooks: 'map.logbook',
    breachstones: 'map.breachstone',
    baryas: 'map.barya',
    barya: 'map.barya',
    'divination cards': 'card',
    'stackable currency': 'currency',
    'uncut gems': 'currency',
    'skill gems': 'gem.activegem',
    'support gems': 'gem.supportgem',
    'meta gems': 'gem.metagem',
    gems: 'gem',
    relics: 'sanctum.relic',
  },
};

function normalizeClass(itemClass: string | undefined): string {
  return (itemClass ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function broadCategoryOption(game: GameId, category: ItemCategory | undefined): string | null {
  switch (category) {
    case 'weapon':
      return 'weapon';
    case 'armour':
      return 'armour';
    case 'quiver':
      return 'armour.quiver';
    case 'accessory':
      return 'accessory';
    case 'jewel':
      return 'jewel';
    case 'flask':
      return 'flask';
    case 'gem':
      return 'gem';
    case 'currency':
      return 'currency';
    case 'map':
      return 'map';
    case 'tablet':
      return game === 'poe2' ? 'map.tablet' : 'map';
    case 'card':
      return 'card';
    default:
      return null;
  }
}

/** Conservative base-type fallback for copies without an Item Class line. */
function inferCategoryFromBaseType(game: GameId, baseType: string | undefined): string | null {
  const b = (baseType ?? '').trim().toLowerCase();
  if (!b) return null;
  if (/\bring$/.test(b)) return 'accessory.ring';
  if (/\bamulet$/.test(b) || (game === 'poe1' && /\btalisman$/.test(b))) return 'accessory.amulet';
  if (/\b(belt|sash)$/.test(b)) return 'accessory.belt';
  if (/\bquiver$/.test(b)) return 'armour.quiver';
  if (game === 'poe2' && /\bbuckler$/.test(b)) return 'armour.buckler';
  if (game === 'poe2' && /\b(focus|foci)$/.test(b)) return 'armour.focus';
  if (/\bshield$/.test(b)) return 'armour.shield';
  if (/\b(boots|greaves|shoes|slippers|treads|striders|sandals)$/.test(b)) return 'armour.boots';
  if (/\b(gloves|gauntlets|mitts|grips|handwraps)$/.test(b)) return 'armour.gloves';
  if (
    /\b(helmet|helm|hood|mask|cap|crown|circlet|hat|burgonet|sallet|bascinet|greathelm|diadem|tiara|mitre)$/.test(b)
  ) {
    return 'armour.helmet';
  }
  if (
    /\b(robe|vest|cuirass|plate|mail|garb|tunic|coat|regalia|brigandine|carapace|leather|scale|lamellar|doublet|jerkin|buckskin|trickster|silks|raiment|vestment|garment|wraps)$/.test(
      b,
    )
  ) {
    return 'armour.chest';
  }
  if (/\b(jewel|emerald|diamond|ruby|sapphire|timeless jewel)$/.test(b)) {
    return game === 'poe1' ? 'jewel.base' : 'jewel';
  }
  if (/\bflask$/.test(b)) return 'flask';
  if (/\btincture$/.test(b)) return 'tincture';
  if (/\bdagger$/.test(b) || /\b(knife|kris|dirk|shank)$/.test(b)) return 'weapon.dagger';
  if (/\bclaw$/.test(b)) return 'weapon.claw';
  if (/\bwand$/.test(b)) return 'weapon.wand';
  if (/\bsceptre$/.test(b)) return 'weapon.sceptre';
  if (/\bquarterstaff$/.test(b) || /\bquarterstave$/.test(b))
    return game === 'poe2' ? 'weapon.warstaff' : 'weapon.staff';
  if (/\b(staff|stave)$/.test(b)) return 'weapon.staff';
  if (/\bbow$/.test(b)) return 'weapon.bow';
  if (game === 'poe2' && /\bcrossbow$/.test(b)) return 'weapon.crossbow';
  if (/\bhatchet$/.test(b)) return 'weapon.oneaxe';
  if (/\bmesser$/.test(b)) return 'weapon.onesword';
  if (/\bspear$/.test(b)) return 'weapon.spear';
  if (/\bflail$/.test(b)) return 'weapon.flail';
  // One/two-handed swords, axes and maces cannot be told apart reliably from
  // the base name alone; keep the seller page at the broad weapon category.
  if (/\b(sword|sabre|rapier|foil|axe|mace|maul|hammer|hatchet)$/.test(b)) return 'weapon';
  if (/\bwaystone\b/.test(b)) return 'map.waystone';
  if (/\btablet\b/.test(b)) return 'map.tablet';
  if (/\bscarab\b/.test(b)) return game === 'poe1' ? 'map.scarab' : 'map';
  if (/\bmap$/.test(b)) return 'map';
  return null;
}

/**
 * Best trade-site category option for an item, used by the Instant Buyout
 * Seller link so it shows the seller's matching items of the same category
 * (for example all of their one-handed swords or daggers) rather than their
 * entire shop.
 */
export function tradeCategoryOption(item: TradeCategoryInput): string | null {
  const cls = normalizeClass(item.itemClass);
  if (cls) {
    const mapped = CLASS_TRADE_CATEGORY[item.game][cls];
    if (mapped) return mapped;
    // Some item class labels are shared between games; try the other map too.
    const other = item.game === 'poe1' ? CLASS_TRADE_CATEGORY.poe2[cls] : CLASS_TRADE_CATEGORY.poe1[cls];
    if (other) return other;
  }
  return inferCategoryFromBaseType(item.game, item.baseType) ?? broadCategoryOption(item.game, item.category);
}

/** Trade-site `type_filters.filters.rarity.option` for the item's rarity. */
export function tradeRarityOption(item: { game: GameId; rarity: Rarity; isFoil?: boolean }): string | null {
  switch (item.rarity) {
    case 'normal':
      return 'normal';
    case 'magic':
      return 'magic';
    case 'rare':
      return 'rare';
    case 'unique':
      return item.game === 'poe2' && item.isFoil ? 'uniquefoil' : 'unique';
    default:
      return null;
  }
}

/** Read an explicit trade category from a built search query, if any. */
export function tradeCategoryFromQuery(query: unknown): string | null {
  const category = (query as any)?.query?.filters?.type_filters?.filters?.category?.option;
  return typeof category === 'string' && category ? category : null;
}

/** Read an explicit trade rarity filter from a built search query, if any. */
export function tradeRarityFromQuery(query: unknown): string | null {
  const rarity = (query as any)?.query?.filters?.type_filters?.filters?.rarity?.option;
  return typeof rarity === 'string' && rarity ? rarity : null;
}
