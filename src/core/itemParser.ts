import type { GameId, ItemCategory, ItemProperty, ModKind, ParsedItem, ParsedMod, Rarity } from './types';

const RARITY_MAP: Record<string, Rarity> = {
  normal: 'normal',
  magic: 'magic',
  rare: 'rare',
  unique: 'unique',
  currency: 'currency',
  gem: 'gem',
  'divination card': 'divination',
  'quest item': 'quest',
};

const KNOWN_PROPERTY_LABELS = new Set([
  'quality',
  'physical damage',
  'elemental damage',
  'fire damage',
  'cold damage',
  'lightning damage',
  'chaos damage',
  'critical hit chance',
  'attacks per second',
  'weapon range',
  'armour',
  'evasion rating',
  'energy shield',
  'ward',
  'runic ward',
  'block chance',
  'chance to block',
  'sockets',
  'spirit',
  'item level',
  'stack size',
  'map tier',
  'waystone tier',
  'area level',
  'level',
  'next level',
  'experience',
  'item quantity',
  'item rarity',
  'monster pack size',
  'monster rarity',
  'revives',
  'limited to',
  'radius',
  'reservation',
  'cooldown time',
  'cast time',
  'reload time',
  'attack speed',
  'critical strike chance',
  'physical damage reduction',
  'stun threshold',
  'charm slots',
  'rune sockets',
  'augment sockets',
  'required level',
]);

const PROPERTY_EXCLUSIONS = [
  /^grants skill$/i,
  /^allocates/i,
  /^trigger/i,
  /^curse/i,
  /^passive/i,
  /^minions? (have|deal|gain|attack|cast)\b/i,
  /^monsters? (have|deal|gain|are|take|reflect|fire|inflict|penetrate|poison)\b/i,
];

const FLAG_LINES = new Set([
  'corrupted',
  'mirrored',
  'split',
  'unidentified',
  'fractured item',
  'synthesised item',
  'foil unique',
  'foil',
  'crucible item',
  'mutated item',
  'sanctified',
  'twice corrupted',
  'veiled prefix',
  'veiled suffix',
  'abyssal',
]);

const INFLUENCE_LINES: Record<string, string> = {
  'shaper item': 'Shaper',
  'elder item': 'Elder',
  'crusader item': 'Crusader',
  'hunter item': 'Hunter',
  'redeemer item': 'Redeemer',
  'warlord item': 'Warlord',
};

const KIND_RANK: Record<ModKind, number> = {
  enchant: 0,
  rune: 1,
  implicit: 2,
  explicit: 3,
  crafted: 4,
  fractured: 5,
  desecrated: 6,
  scourge: 7,
  veiled: 8,
};

export function detectGame(text: string): GameId | null {
  const normalized = normalizeText(text);
  if (/^Item Class:/m.test(normalized)) return 'poe2';
  if (/^Rarity:/m.test(normalized)) return 'poe1';
  return null;
}

function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

function splitSections(text: string): string[][] {
  const sections: string[][] = [];
  let current: string[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (/^-{6,}$/.test(line)) {
      if (current.length) sections.push(current);
      current = [];
    } else if (line.length > 0) {
      current.push(line);
    }
  }
  if (current.length) sections.push(current);
  return sections;
}

function stripPropertyAnnotations(value: string): string {
  return value
    .replace(
      /\s*\((?:augmented|unmet|local|implicit|crafted|fractured|rune|fire|cold|lightning|chaos|physical|elemental)\)\s*$/gi,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function numericFrom(text: string): number | undefined {
  const m = text.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  if (!m) return undefined;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : undefined;
}

function parseRequires(lines: string[]): ParsedItem['requirements'] {
  const text = lines.join(' ');
  const reqs: ParsedItem['requirements'] = {};
  const level = text.match(/Level:\s*(\d+)/i);
  if (level) reqs.level = Number(level[1]);
  const str = text.match(/(\d+)\s*Str\b/i);
  if (str) reqs.str = Number(str[1]);
  const dex = text.match(/(\d+)\s*Dex\b/i);
  if (dex) reqs.dex = Number(dex[1]);
  const int = text.match(/(\d+)\s*Int\b/i);
  if (int) reqs.int = Number(int[1]);
  return Object.keys(reqs).length ? reqs : undefined;
}

function parsePropertyLine(
  labelRaw: string,
  valueRaw: string,
): { label: string; value: string; kind: ItemProperty['kind'] } | null {
  const label = labelRaw.trim();
  const lower = label.toLowerCase();
  if (!KNOWN_PROPERTY_LABELS.has(lower)) return null;
  if (PROPERTY_EXCLUSIONS.some((re) => re.test(label))) return null;
  const value = stripPropertyAnnotations(valueRaw.trim());
  let kind: ItemProperty['kind'] = 'misc';
  if (lower === 'quality') kind = 'quality';
  else if (/damage|critical|attacks per second|attack speed|cast time|reload time/.test(lower)) kind = 'damage';
  else if (/armour|evasion|energy shield|ward|block|reduction/.test(lower)) kind = 'defence';
  else if (/map tier|waystone tier|item quantity|item rarity|pack size|monster |area level|revives/.test(lower))
    kind = 'map';
  else if (lower === 'level' || lower === 'next level' || lower === 'experience') kind = 'gem';
  return { label, value, kind };
}

function parseFlagLines(lines: string[], item: ParsedItem): boolean {
  let allFlags = true;
  for (const line of lines) {
    const lower = line.toLowerCase().replace(/\.$/, '');
    if (FLAG_LINES.has(lower)) {
      if (lower === 'corrupted') item.isCorrupted = true;
      else if (lower === 'twice corrupted') item.isCorrupted = true;
      else if (lower === 'mirrored') item.isMirrored = true;
      else if (lower === 'split') item.isSplit = true;
      else if (lower === 'unidentified') item.isUnidentified = true;
      else if (lower === 'fractured item') item.isFractured = true;
      else if (lower === 'synthesised item') item.isSynthesised = true;
      else if (lower === 'foil unique' || lower === 'foil') item.isFoil = true;
      else if (lower === 'sanctified') {
        // Not a separate flag in ParsedItem; keep as influence-like marker.
        if (!item.influences.includes('Sanctified')) item.influences.push('Sanctified');
      }
      continue;
    }
    if (INFLUENCE_LINES[lower]) {
      const inf = INFLUENCE_LINES[lower];
      if (!item.influences.includes(inf)) item.influences.push(inf);
      continue;
    }
    allFlags = false;
  }
  return allFlags;
}

function kindFromAnnotation(tag: string): ModKind | null {
  const t = tag.toLowerCase();
  if (t.startsWith('implicit')) return 'implicit';
  if (t.startsWith('enchant')) return 'enchant';
  if (t.startsWith('crafted')) return 'crafted';
  if (t.startsWith('fractured')) return 'fractured';
  if (t.startsWith('desecrat')) return 'desecrated';
  if (t.startsWith('scourge')) return 'scourge';
  if (t.startsWith('veiled')) return 'veiled';
  if (t.startsWith('rune') || t.startsWith('soul core') || t.startsWith('augment')) return 'rune';
  return null;
}

function kindFromMetadata(meta: string): { kind?: ModKind; tier?: string; affix?: string } {
  const lower = meta.toLowerCase();
  let kind: ModKind | undefined;
  if (lower.includes('implicit')) kind = 'implicit';
  else if (lower.includes('enchant')) kind = 'enchant';
  else if (lower.includes('fractured')) kind = 'fractured';
  else if (lower.includes('desecrat')) kind = 'desecrated';
  else if (lower.includes('scourge')) kind = 'scourge';
  else if (lower.includes('veiled')) kind = 'veiled';
  else if (lower.includes('rune') || lower.includes('augment') || lower.includes('soul core')) kind = 'rune';
  else if (lower.includes('crafted')) kind = 'crafted';
  else if (/(prefix|suffix|unique|explicit) modifier/.test(lower)) kind = 'explicit';

  let tier: string | undefined;
  const tierMatch = meta.match(/Tier:\s*(\d+)/i);
  if (tierMatch) tier = `T${tierMatch[1]}`;
  let affix: string | undefined;
  const affixMatch = meta.match(/(?:Prefix|Suffix) Modifier\s+"([^"]+)"/i);
  if (affixMatch) affix = affixMatch[1];
  return { kind, tier, affix };
}

interface RawModLine {
  sectionIndex: number;
  raw: string;
  text: string;
  kind?: ModKind;
  tier?: string;
  affix?: string;
  value?: number;
  values: number[];
  rollRange?: [number, number];
}

const TRAILING_TAG_RE =
  /\s*\((implicit|enchant(?:ed)?|crafted|fractured|desecrated|scourge(?:d)?|rune|soul core|augment|veiled)\)\s*$/i;

function parseModLine(
  line: string,
  sectionIndex: number,
  inherited?: { kind?: ModKind; tier?: string; affix?: string },
): RawModLine {
  let work = line.trim();
  let kind: ModKind | undefined = inherited?.kind;

  // Trailing annotations can appear multiple times.
  for (let i = 0; i < 3; i++) {
    const m = work.match(TRAILING_TAG_RE);
    if (!m) break;
    const fromTag = kindFromAnnotation(m[1]);
    if (fromTag) kind = fromTag;
    work = work.slice(0, m.index).trim();
  }
  // Plain copy tags like (augmented) on mod lines are not meaningful.
  work = work.replace(/\s*\((?:augmented|unmet|local)\)\s*$/gi, '').trim();
  // PoE 2 appends display annotations such as "— Unscalable Value" to mods
  // with fixed/flag effects (e.g. "Corrupted Blood cannot be inflicted on you").
  work = work.replace(/\s*[—–-]\s*\(?\s*unscalable value\s*\)?\s*$/gi, '').trim();

  let rollRange: [number, number] | undefined;
  // "103(101-110)%" -> value 103 with roll range 101-110.
  const rangeRe = /\((\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)\)/g;
  let rm: RegExpExecArray | null;
  while ((rm = rangeRe.exec(work))) {
    if (!rollRange) {
      const a = Number(rm[1]);
      const b = Number(rm[2]);
      if (Number.isFinite(a) && Number.isFinite(b)) rollRange = [Math.min(a, b), Math.max(a, b)];
    }
  }
  const cleaned = work.replace(rangeRe, '').replace(/\s+/g, ' ').trim();
  const values: number[] = [];
  const numRe = /-?\d[\d,]*(?:\.\d+)?/g;
  let nm: RegExpExecArray | null;
  while ((nm = numRe.exec(cleaned))) {
    const n = Number(nm[0].replace(/,/g, ''));
    if (Number.isFinite(n)) values.push(n);
  }
  const first = values[0];
  return {
    sectionIndex,
    raw: line.trim(),
    text: cleaned,
    kind,
    tier: inherited?.tier,
    affix: inherited?.affix,
    value: first != null ? Math.abs(first) : undefined,
    values,
    rollRange,
  };
}

function resolveUntaggedKinds(rawMods: RawModLine[]): void {
  const sectionHasUntagged = new Map<number, boolean>();
  const sectionHasTagged = new Map<number, boolean>();
  for (const mod of rawMods) {
    if (mod.kind) sectionHasTagged.set(mod.sectionIndex, true);
    else sectionHasUntagged.set(mod.sectionIndex, true);
  }
  const untaggedSections = [...sectionHasUntagged.keys()]
    .filter((s) => sectionHasUntagged.get(s) && !sectionHasTagged.get(s))
    .sort((a, b) => a - b);
  const fallbackBySection = new Map<number, ModKind>();
  const n = untaggedSections.length;
  if (n === 2) {
    fallbackBySection.set(untaggedSections[0], 'implicit');
    fallbackBySection.set(untaggedSections[1], 'explicit');
  } else if (n === 3) {
    fallbackBySection.set(untaggedSections[0], 'enchant');
    fallbackBySection.set(untaggedSections[1], 'implicit');
    fallbackBySection.set(untaggedSections[2], 'explicit');
  } else if (n >= 4) {
    untaggedSections.forEach((section, index) => {
      if (index === 0) fallbackBySection.set(section, 'enchant');
      else if (index === n - 1) fallbackBySection.set(section, 'crafted');
      else if (index === 1) fallbackBySection.set(section, 'implicit');
      else fallbackBySection.set(section, 'explicit');
    });
  }
  for (const mod of rawMods) {
    // Metadata/tag-derived kinds always win. Only untagged lines fall back.
    if (!mod.kind) mod.kind = fallbackBySection.get(mod.sectionIndex) ?? 'explicit';
  }
}

function inferCategory(
  itemClass: string | undefined,
  baseType: string,
  rarity: Rarity,
  mapTier: number | undefined,
): ItemCategory {
  if (rarity === 'currency') return 'currency';
  if (rarity === 'divination') return 'card';
  if (rarity === 'gem') return 'gem';
  const text = `${itemClass ?? ''} ${baseType}`.toLowerCase();

  if (itemClass) {
    const c = itemClass.toLowerCase();
    if (c.includes('waystone')) return 'map';
    if (c.includes('tablet')) return 'tablet';
    if (c.includes('map')) return 'map';
    if (c.includes('currency')) return 'currency';
    if (c.includes('gem')) return 'gem';
    if (c.includes('divination')) return 'card';
    if (/ring|amulet|belt|trinket|coin/.test(c)) return 'accessory';
    if (c.includes('jewel')) return 'jewel';
    if (c.includes('flask') || c.includes('charm') || c.includes('tincture')) return 'flask';
    if (c.includes('quiver')) return 'quiver';
    if (/body armour|helmet|glove|boot|shield|buckler|focus/.test(c)) return 'armour';
    if (
      /bow|crossbow|wand|sceptre|staff|spear|flail|dagger|claw|sword|axe|mace|trap|talisman|quarterstaff|weapon/.test(c)
    ) {
      return 'weapon';
    }
  }
  if (mapTier != null) return 'map';
  if (/waystone/i.test(baseType)) return 'map';
  if (/tablet$/i.test(baseType)) return 'tablet';
  if (/\b(ring|band)\b/i.test(baseType)) return 'accessory';
  if (/amulet|talisman$|pendant/i.test(baseType) && !/talisman.*weapon/i.test(text)) return 'accessory';
  if (/belt|sash/i.test(baseType)) return 'accessory';
  if (/jewel/i.test(baseType)) return 'jewel';
  if (/flask|tincture/i.test(baseType)) return 'flask';
  if (/quiver/i.test(baseType)) return 'quiver';
  if (/shield|buckler|focus/i.test(baseType)) return 'armour';
  if (
    /body armour|robe|vest|cuirass|plate|mail|garb|tunic|coat|regalia|brigandine|carapace|leather|scale|lamellar|doublet|jerkin|buckskin|trickster|silks|raiment|vestment|garment|wraps/i.test(
      baseType,
    )
  ) {
    return 'armour';
  }
  if (
    /helmet|helm|hood|mask|cap|crown|circlet|hat|burgonet|sallet|bascinet|greathelm|diadem|tiara|mitre/i.test(baseType)
  ) {
    return 'armour';
  }
  if (/gloves|gauntlets|mitts|grips|handwraps/i.test(baseType)) return 'armour';
  if (/boots|greaves|shoes|slippers|treads|striders|sandals/i.test(baseType)) return 'armour';
  if (/bow|crossbow|wand|sceptre|staff|spear|flail|dagger|claw|sword|axe|mace|quarterstaff|trap/i.test(baseType)) {
    return 'weapon';
  }
  return 'other';
}

export function parseItem(rawInput: string, opts?: { game?: GameId }): ParsedItem {
  const rawText = normalizeText(rawInput ?? '');
  if (!rawText) throw new Error('Clipboard is empty. Hover an item in-game and press your price-check hotkey.');
  const sections = splitSections(rawText);
  if (!sections.length) throw new Error('No item data found.');

  const header = sections[0];
  let itemClass: string | undefined;
  let rarityLine = '';
  const nameLines: string[] = [];
  for (const line of header) {
    if (/^Item Class:/i.test(line)) {
      itemClass = line.replace(/^Item Class:\s*/i, '').trim();
    } else if (/^Rarity:/i.test(line)) {
      rarityLine = line.replace(/^Rarity:\s*/i, '').trim();
    } else {
      nameLines.push(line);
    }
  }
  if (!rarityLine) {
    throw new Error('Not a Path of Exile item: missing "Rarity:" line.');
  }
  const detected = detectGame(rawText);
  const game: GameId = detected ?? opts?.game ?? 'poe1';
  const rarityKey = rarityLine.toLowerCase().replace(/\s+/g, ' ');
  const rarity: Rarity = RARITY_MAP[rarityKey] ?? 'other';

  let name: string | undefined;
  let baseType = '';
  if (rarity === 'rare' || rarity === 'unique') {
    if (nameLines.length >= 2) {
      name = nameLines[0];
      baseType = nameLines.slice(1).join(' ');
    } else {
      name = nameLines[0] ?? rarityLine;
      baseType = nameLines[0] ?? rarityLine;
    }
  } else if (rarity === 'magic') {
    if (nameLines.length >= 2) {
      name = nameLines[0];
      baseType = nameLines.slice(1).join(' ');
    } else {
      name = nameLines[0];
      baseType = nameLines[0] ?? rarityLine;
    }
  } else {
    baseType = nameLines.join(' ').replace(/\s+/g, ' ').trim() || rarityLine;
  }
  if (!baseType) baseType = rarityLine;

  // PoE 2 "Coin" items have a single base type, Prospero's Coin. Magic copies
  // append the affix to the same line ("Prospero's Coin - Intricate Sigils"),
  // which is not a valid trade-site base type on its own.
  if (game === 'poe2' && itemClass && itemClass.trim().toLowerCase() === 'coin') {
    baseType = "Prospero's Coin";
  }

  const item: ParsedItem = {
    game,
    rawText,
    itemClass,
    rarity,
    rarityLine,
    name,
    baseType,
    typeLine: baseType,
    category: 'other',
    properties: [],
    enchantMods: [],
    runeMods: [],
    implicitMods: [],
    explicitMods: [],
    craftedMods: [],
    fracturedMods: [],
    desecratedMods: [],
    mods: [],
    isCorrupted: false,
    isMirrored: false,
    isUnidentified: false,
    isFractured: false,
    isSynthesised: false,
    isSplit: false,
    isFoil: false,
    influences: [],
    flavourText: [],
  };

  const rawMods: RawModLine[] = [];
  let modSectionCounter = 0;

  for (let s = 1; s < sections.length; s++) {
    const lines = sections[s];
    const first = lines[0];

    if (
      /^Requirements?:/i.test(first) ||
      lines.every((line) => /^(Requirements?:|Level:|[\d,]+\s*(Str|Dex|Int)\b)/i.test(line))
    ) {
      item.requirements = parseRequires(lines);
      continue;
    }

    if (
      lines.every(
        (line) =>
          FLAG_LINES.has(line.toLowerCase().replace(/\.$/, '')) ||
          INFLUENCE_LINES[line.toLowerCase().replace(/\.$/, '')],
      )
    ) {
      parseFlagLines(lines, item);
      continue;
    }

    // Property section: every line is a known "Label: value" property.
    const props: Array<{ label: string; value: string; kind: ItemProperty['kind'] }> = [];
    let allProps = true;
    for (const line of lines) {
      const m = line.match(/^([^:]{2,40}):\s*(.+)$/);
      if (!m) {
        allProps = false;
        break;
      }
      const prop = parsePropertyLine(m[1], m[2]);
      if (!prop) {
        allProps = false;
        break;
      }
      props.push(prop);
    }

    if (allProps && props.length) {
      for (const prop of props) {
        const lower = prop.label.toLowerCase();
        if (lower === 'item level') {
          item.itemLevel = numericFrom(prop.value);
        } else if (lower === 'quality') {
          const q = numericFrom(prop.value);
          if (q != null) item.quality = q;
        } else if (lower === 'sockets') {
          item.sockets = prop.value;
          // Longest linked group: "R-R-G-B B" => 4, "S S S" => 1.
          const groups = prop.value.split(/\s+/);
          let maxLinks = 0;
          for (const group of groups) {
            const n = group.split('-').filter((x) => x.length > 0).length;
            maxLinks = Math.max(maxLinks, n);
          }
          if (maxLinks > 0) item.links = maxLinks;
        } else if (lower === 'stack size') {
          const m = prop.value.match(/([\d,]+)\s*\/\s*([\d,]+)/);
          if (m) {
            item.stackSize = {
              current: Number(m[1].replace(/,/g, '')),
              max: Number(m[2].replace(/,/g, '')),
            };
          }
        } else if (lower === 'map tier' || lower === 'waystone tier') {
          item.mapTier = numericFrom(prop.value);
        } else if (lower === 'area level') {
          item.areaLevel = numericFrom(prop.value);
        } else if (lower === 'level' && rarity === 'gem') {
          item.gemLevel = numericFrom(prop.value);
        }
        if (lower === 'stack size' || lower === 'map tier' || lower === 'waystone tier') {
          // Still exposed as a property for tooltips.
        }
        item.properties.push(prop);
      }
      // Flags can share a section with "Item Level" etc. in malformed copies; ignore.
      continue;
    }

    // Currency, divination cards and quest items use free-form description
    // sections (usage text, flavour). They never carry tradeable modifiers.
    if (rarity === 'currency' || rarity === 'divination' || rarity === 'quest') {
      item.flavourText.push(...lines);
      continue;
    }

    // Mod section.
    const sectionIndex = modSectionCounter++;
    const sectionMods: RawModLine[] = [];
    let pending: { kind?: ModKind; tier?: string; affix?: string } | undefined;
    let parsedAny = false;
    const localFlags: string[] = [];
    for (const line of lines) {
      if (/^\{.*\}$/.test(line)) {
        pending = kindFromMetadata(line.slice(1, -1));
        continue;
      }
      const lower = line.toLowerCase().replace(/\.$/, '');
      if (FLAG_LINES.has(lower) || INFLUENCE_LINES[lower]) {
        localFlags.push(line);
        continue;
      }
      const mod = parseModLine(line, sectionIndex, pending);
      if (!mod.text) continue;
      sectionMods.push(mod);
      parsedAny = true;
      // Metadata applies to the next line only in advanced descriptions.
      pending = undefined;
    }
    if (localFlags.length) parseFlagLines(localFlags, item);
    if (!parsedAny) {
      modSectionCounter--;
      continue;
    }
    rawMods.push(...sectionMods);
  }

  resolveUntaggedKinds(rawMods);
  rawMods.sort((a, b) => {
    const ka = KIND_RANK[a.kind ?? 'explicit'];
    const kb = KIND_RANK[b.kind ?? 'explicit'];
    if (ka !== kb) return ka - kb;
    return a.sectionIndex - b.sectionIndex;
  });

  rawMods.forEach((raw, index) => {
    const mod: ParsedMod = {
      id: `mod-${index}-${raw.kind}`,
      text: raw.text,
      raw: raw.raw,
      kind: raw.kind ?? 'explicit',
      tier: raw.tier,
      affix: raw.affix,
      value: raw.value,
      values: raw.values,
      rollRange: raw.rollRange,
    };
    item.mods.push(mod);
    switch (mod.kind) {
      case 'enchant':
        item.enchantMods.push(mod.text);
        break;
      case 'rune':
        item.runeMods.push(mod.text);
        break;
      case 'implicit':
        item.implicitMods.push(mod.text);
        break;
      case 'crafted':
        item.craftedMods.push(mod.text);
        break;
      case 'fractured':
        item.fracturedMods.push(mod.text);
        break;
      case 'desecrated':
        item.desecratedMods.push(mod.text);
        break;
      default:
        item.explicitMods.push(mod.text);
        break;
    }
  });

  item.mods.sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind]);

  item.category = inferCategory(itemClass, baseType, rarity, item.mapTier);

  // Normal/currency items sometimes report a gem level but aren't gems; no harm.
  if (!item.warning) {
    if (
      item.mods.length === 0 &&
      ['rare', 'unique', 'magic', 'normal'].includes(item.rarity) &&
      item.category !== 'currency'
    ) {
      item.warning =
        'No modifiers were copied. Enable "Advanced Descriptions" in game options (Ctrl + Alt + C while hovering) for the best search.';
    }
  }
  return item;
}

export function displayModsByKind(item: ParsedItem, kind: ModKind): ParsedMod[] {
  return item.mods.filter((m) => m.kind === kind);
}
