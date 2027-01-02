import { deriveEquipmentFilters } from './equipmentFilters';
import type { ModKind, ParsedItem, ParsedMod, ProfileId, StatFilter, TradeStat, UnmatchedMod } from './types';

export interface StatsIndex {
  byCanonical: Map<string, TradeStat[]>;
  byId: Map<string, TradeStat>;
}

const indexCache = new WeakMap<TradeStat[], StatsIndex>();

/**
 * Turn a trade stat or item mod line into a comparable form.
 * "+#% to Fire Resistance", "+45% to Fire Resistance", "45(30-45)% to Fire Resistance"
 * all become "#% to fire resistance".
 */
export function canonicalStatText(input: string): string {
  let s = input.trim();
  if (!s) return '';
  // Trade-site markup: [Strength|Strength] / [Charm] -> visible text.
  s = s.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1');
  s = s.replace(/\r?\n/g, ' ');
  // Advanced-description roll ranges: 103(101-110)% -> 103%
  s = s.replace(/\(\s*\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?\s*\)/g, '');
  // Annotations: (rune), (implicit), (Local), (augmented)... and PoE 2's
  // trailing "— Unscalable Value" display annotation.
  s = s.replace(/\s*[–—−-]\s*\(?\s*unscalable value\s*\)?\s*$/i, '');
  s = s.replace(/\([^()]*\)/g, ' ');
  s = s.replace(/[–—−]/g, '-');
  // Signs before a number or placeholder are not significant for matching.
  s = s.replace(/[+\-]\s*(?=\d|#)/g, '');
  // All numbers become '#'.
  s = s.replace(/\d[\d,]*(?:\.\d+)?/g, '#');
  s = s.replace(/#\s+#/g, '# to #');
  s = s.toLowerCase();
  // Normalize punctuation & whitespace.
  s = s
    .replace(/[’']/g, "'")
    .replace(/[.;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

export function buildStatsIndex(stats: TradeStat[]): StatsIndex {
  const cached = indexCache.get(stats);
  if (cached) return cached;
  const byCanonical = new Map<string, TradeStat[]>();
  const byId = new Map<string, TradeStat>();
  for (const stat of stats) {
    byId.set(stat.id, stat);
    const key = canonicalStatText(stat.text);
    if (!key) continue;
    const bucket = byCanonical.get(key);
    if (bucket) {
      if (!bucket.some((s) => s.id === stat.id)) bucket.push(stat);
    } else {
      byCanonical.set(key, [stat]);
    }
  }
  const index = { byCanonical, byId };
  indexCache.set(stats, index);
  return index;
}

const PREFERRED_TYPE: Record<ModKind, string[]> = {
  implicit: ['implicit', 'explicit'],
  explicit: ['explicit', 'crafted', 'fractured', 'desecrated', 'rune'],
  crafted: ['crafted', 'explicit'],
  fractured: ['fractured', 'explicit'],
  enchant: ['enchant', 'explicit'],
  rune: ['rune', 'explicit', 'crafted'],
  desecrated: ['desecrated', 'explicit'],
  scourge: ['scourge', 'explicit', 'implicit'],
  veiled: ['veiled', 'explicit'],
};

function reducedToIncreasedCanonical(canonical: string): string | null {
  const match = canonical.match(/^#(%?) reduced (.+)$/);
  return match ? `#${match[1]} increased ${match[2]}` : null;
}

export function resolveStat(
  modText: string,
  kind: ModKind,
  index: StatsIndex,
  item?: Pick<ParsedItem, 'category'>,
): TradeStat | undefined {
  const canonical = canonicalStatText(modText);
  if (!canonical) return undefined;
  let candidates = index.byCanonical.get(canonical);
  if (!candidates?.length) {
    // Trade stats often store "reduced X" as "increased X" with negative values
    // (e.g. 25% reduced Attribute Requirements -> #% increased Attribute
    // Requirements, value -25).
    const inverted = reducedToIncreasedCanonical(canonical);
    if (inverted) candidates = index.byCanonical.get(inverted);
  }
  if (!candidates?.length) {
    // Some stats include extra qualifiers on the item line; try a loose fallback
    // only for exact "to all elemental resistances" style spelling differences.
    return undefined;
  }
  const preferences = PREFERRED_TYPE[kind] ?? ['explicit'];
  const filtered = candidates.filter((c) => c.type !== 'pseudo');
  if (!filtered.length) return undefined;

  // Local defence/offence rolls on weapons and armour use the `(Local)` trade
  // stat (for example "+27 to maximum Energy Shield" on gloves is
  // `# to maximum Energy Shield (Local)`, while the same line on a ring is the
  // global stat). Prefer local candidates on weapons and armour, and global
  // ones elsewhere.
  const prefersLocal = item?.category === 'weapon' || item?.category === 'armour';
  const localAware = filtered.filter((c) => {
    const local = /\(local\)/i.test(c.text);
    return prefersLocal ? local : !local;
  });
  const pool = localAware.length ? localAware : filtered;

  for (const type of preferences) {
    const match = pool.find((c) => c.type === type);
    if (match) return match;
  }
  // Any non-pseudo is better than nothing (e.g. mercenary/ultimatum stats).
  return (
    pool.find((c) =>
      ['explicit', 'implicit', 'crafted', 'fractured', 'rune', 'enchant', 'desecrated'].includes(c.type),
    ) ?? pool[0]
  );
}

const EXPLICIT_LIKE: ModKind[] = ['explicit', 'crafted', 'fractured', 'desecrated'];

interface PseudoRule {
  id: string;
  label: string;
  weight: number;
  /** Which canonical base stats count as a contributor */
  matches: (canonical: string) => 'direct' | 'element' | 'attribute' | 'resistance' | null;
  /** Optional contribution multiplier for stats that imply another value (e.g. Strength -> Life). */
  factor?: (canonical: string, item: ParsedItem) => number;
  family: 'resistance' | 'attribute' | 'resource';
}

const PSEUDO_RULES: PseudoRule[] = [
  {
    id: 'pseudo.pseudo_total_elemental_resistance',
    label: 'Total Elemental Resistance',
    weight: 88,
    family: 'resistance',
    matches: (c) =>
      c === '#% to fire resistance' ||
      c === '#% to cold resistance' ||
      c === '#% to lightning resistance' ||
      c === '#% to all elemental resistances' ||
      c === '#% to all resistances'
        ? 'element'
        : c === '#% to chaos resistance'
          ? 'resistance'
          : null,
  },
  {
    id: 'pseudo.pseudo_total_resistance',
    label: 'Total Resistance',
    weight: 70,
    family: 'resistance',
    matches: (c) =>
      /^#% to (fire|cold|lightning|chaos) resistance$/.test(c) ||
      c === '#% to all elemental resistances' ||
      c === '#% to all resistances'
        ? 'resistance'
        : null,
  },
  {
    id: 'pseudo.pseudo_total_all_elemental_resistances',
    label: 'All Elemental Resistances',
    weight: 42,
    family: 'resistance',
    matches: (c) => (c === '#% to all elemental resistances' || c === '#% to all resistances' ? 'direct' : null),
  },
  {
    id: 'pseudo.pseudo_total_chaos_resistance',
    label: 'Total Chaos Resistance',
    weight: 40,
    family: 'resistance',
    matches: (c) => (c === '#% to chaos resistance' || c === '#% to all resistances' ? 'direct' : null),
  },
  {
    id: 'pseudo.pseudo_total_life',
    label: 'Total maximum Life',
    weight: 52,
    family: 'resource',
    // PoE 2 Strength grants 2 maximum Life per point; PoE 1 grants 0.5.
    // Include all-attribute and Strength hybrid rolls because they also add Strength.
    matches: (c) =>
      c === '# to maximum life' ||
      c === '# to strength' ||
      c === '# to all attributes' ||
      c === '# to strength and dexterity' ||
      c === '# to strength and intelligence'
        ? 'direct'
        : null,
    factor: (c, item) => (c === '# to maximum life' ? 1 : item.game === 'poe2' ? 2 : 0.5),
  },
  {
    id: 'pseudo.pseudo_total_mana',
    label: 'Total maximum Mana',
    weight: 34,
    family: 'resource',
    matches: (c) => (c === '# to maximum mana' ? 'direct' : null),
  },
  {
    id: 'pseudo.pseudo_total_energy_shield',
    label: 'Total maximum Energy Shield',
    weight: 36,
    family: 'resource',
    matches: (c) => (c === '# to maximum energy shield' ? 'direct' : null),
  },
  {
    id: 'pseudo.pseudo_total_attributes',
    label: 'Total Attributes',
    weight: 30,
    family: 'attribute',
    matches: (c) =>
      c === '# to strength' || c === '# to dexterity' || c === '# to intelligence' || c === '# to all attributes'
        ? 'attribute'
        : null,
  },
  {
    id: 'pseudo.pseudo_total_strength',
    label: 'Total Strength',
    weight: 26,
    family: 'attribute',
    matches: (c) => (c === '# to strength' || c === '# to all attributes' ? 'direct' : null),
  },
  {
    id: 'pseudo.pseudo_total_dexterity',
    label: 'Total Dexterity',
    weight: 26,
    family: 'attribute',
    matches: (c) => (c === '# to dexterity' || c === '# to all attributes' ? 'direct' : null),
  },
  {
    id: 'pseudo.pseudo_total_intelligence',
    label: 'Total Intelligence',
    weight: 26,
    family: 'attribute',
    matches: (c) => (c === '# to intelligence' || c === '# to all attributes' ? 'direct' : null),
  },
];

type WeaponStyle = 'attack' | 'caster' | 'other';

interface WeightContext {
  weaponStyle: WeaponStyle;
  flatElementalCount: number;
}

function buildWeightContext(item: ParsedItem, canonicals: string[]): WeightContext {
  if (item.category !== 'weapon') return { weaponStyle: 'other', flatElementalCount: 0 };
  const itemClass = (item.itemClass ?? '').toLowerCase().trim();
  const casterClass = /\b(wands?|sceptres?|staves?|rune daggers?)\b/.test(itemClass);
  // Weighted signals rather than a simple count: dedicated spell-skill levels
  // are the strongest caster signal, while attack skills / local weapon damage
  // / attack speed lean attack. Generic "+levels to all skills" is neutral and
  // lets the item class break the tie.
  let casterScore = 0;
  let attackScore = 0;
  for (const c of canonicals) {
    if (/to level of all .*spell/.test(c)) casterScore += 3;
    else if (/spell damage|cast speed/.test(c)) casterScore += 2;
    else if (/minion|curse effect|aura effect|reservation/.test(c)) casterScore += 1;
    if (/to level of all .*attack/.test(c)) attackScore += 3;
    else if (/increased attack speed|^adds # to # (?:physical|fire|cold|lightning) damage$/.test(c)) {
      attackScore += 2;
    } else if (/increased physical damage|weapon damage|attack/.test(c)) attackScore += 1;
  }
  const flatElementalCount = canonicals.filter((c) => /^adds # to # (?:fire|cold|lightning) damage$/.test(c)).length;
  const weaponStyle: WeaponStyle =
    casterScore > attackScore ? 'caster' : attackScore > casterScore ? 'attack' : casterClass ? 'caster' : 'attack';
  return { weaponStyle, flatElementalCount };
}

function statWeight(canonical: string, mod: ParsedMod, item: ParsedItem, context: WeightContext): number {
  let w = 8;
  const c = canonical;
  if (/to level of all .*skill gems|to level of all .*skills|to level of all skill gems/.test(c)) w = 105;
  else if (/to level of (all|socketed)/.test(c)) w = 92;
  else if (c === '# to maximum life') w = 64;
  else if (c === '#% to all elemental resistances' || c === '#% to all resistances') w = 84;
  else if (c === '#% to fire resistance' || c === '#% to cold resistance' || c === '#% to lightning resistance') w = 40;
  else if (c === '#% to chaos resistance') w = 34;
  else if (c === '# to maximum energy shield' || c === '#% increased maximum energy shield') w = 44;
  else if (c === '# to maximum mana') w = 26;
  else if (c === '# to spirit' || c === '# to maximum spirit' || c === '# maximum spirit') w = 58;
  else if (c === '# to all attributes') w = 28;
  else if (c === '# to strength' || c === '# to dexterity' || c === '# to intelligence') w = 22;
  else if (/increased movement speed/.test(c) && !/monster|minion|enemy|while|when|if/.test(c)) w = 62;
  else if (/increased attack speed/.test(c) && !/monster|minion|enemy|while|when|if/.test(c)) w = 54;
  else if (/increased cast speed/.test(c) && !/monster|minion|enemy|while|when|if/.test(c)) w = 44;
  else if (
    /critical strike chance|critical hit chance|critical damage bonus|critical strike multiplier/.test(c) &&
    !/monster|enemy|minion/.test(c)
  ) {
    w = item.category === 'weapon' ? 46 : 36;
  } else if (/adds # to # .*damage/.test(c) && !/monster|minion|enemy/.test(c)) w = 38;
  else if (/increased .*damage/.test(c) && !/monster|minion|enemy|taken|against|when|while|if/.test(c)) {
    w = item.category === 'weapon' ? 42 : 34;
  } else if (/increased .*rarity/.test(c)) w = 14;
  else if (/increased .*effect|flask/.test(c) && item.category === 'flask') w = 30;
  else if (/tailwind|stealth|charm slot/.test(c)) w = 30;
  else if (/can have # additional crafted modifier/.test(c)) w = 12;
  else if (/increased .*armour|increased .*evasion/.test(c) && item.category === 'armour') w = 35;
  else if (/regenerat|leech|gain .* on|life gained/.test(c)) w = 15;
  else if (/reduced|less|fewer/.test(c)) w = 16;
  else if (/light radius|stun recovery|thorns|reflect|blind|knockback|culling|rampage/.test(c)) w = 4;
  else if (/additional|extra|chain|fork|pierce|projectile|totem|trap|mine|curse|golem|skeleton|zombie|spectre/.test(c))
    w = 46;
  else if (mod.kind === 'implicit') w = Math.max(w, 18);

  // Weapon-style context: local physical/added damage matters most on attack
  // weapons; caster weapons value spell levels, cast speed and spell damage
  // while attack-only rolls are much less relevant. Multiple elemental flat
  // damage rolls on an attack weapon are a real damage package, so lift them.
  let capAfterBonuses: number | undefined;
  if (context.weaponStyle === 'attack') {
    if (/^#% increased physical damage$/.test(c) || /^adds # to # physical damage$/.test(c)) {
      w = Math.max(w, 48);
    } else if (/^adds # to # (?:fire|cold|lightning) damage$/.test(c)) {
      w = Math.max(w, context.flatElementalCount >= 2 ? 46 : 40);
    } else if (/increased attack speed/.test(c)) {
      w = Math.max(w, 54);
    }
    if (/spell damage|spell skills?|cast speed/.test(c)) capAfterBonuses = 22;
  } else if (context.weaponStyle === 'caster') {
    if (/increased cast speed/.test(c)) w = Math.max(w, 50);
    else if (/increased spell damage/.test(c)) w = Math.max(w, 48);
    else if (/^adds # to # .*damage to spells$/.test(c)) w = Math.max(w, 46);
    if (
      /increased attack speed|^adds # to # (?:physical|fire|cold|lightning) damage$|increased physical damage|attack skills?|weapon damage/.test(
        c,
      )
    ) {
      capAfterBonuses = 22;
    }
  }

  // Higher rolled affix tiers (T1–T3) are intrinsically more valuable. This
  // is a bonus on top of the modifier weight, not a replacement: genuinely
  // low-impact T1 mods (e.g. Light Radius) still stay below the auto-enable
  // threshold. Caster/attack mismatches keep their explicit lower cap.
  const tierMatch = mod.tier?.match(/^T(\d+)$/i);
  const tier = tierMatch ? Number(tierMatch[1]) : null;
  const tierBonus = tier === 1 ? 10 : tier === 2 ? 7 : tier === 3 ? 4 : 0;
  w += tierBonus;
  w += Math.min(mod.value ?? 0, 20) * 0.05;
  if (capAfterBonuses != null) w = Math.min(w, capAfterBonuses);
  // Rune / augment modifiers are removable socketable customizations, not
  // intrinsic rolled affixes. Keep them below every meaningful rolled stat
  // and never let them auto-enable or steal a Quick/Broad slot.
  if (mod.kind === 'rune') w = Math.min(w, 10);
  return w;
}

function suggestedMin(value: number | undefined, canonical: string, factor: number): number | undefined {
  if (value == null) return undefined;
  if (factor >= 1) return value;
  if (value <= 3) return value;
  if (/to level of|# to level|maximum #|additional|chain|fork|pierce/.test(canonical)) return value;
  return Math.max(1, Math.floor(value * factor));
}

export interface BuildFiltersResult {
  filters: StatFilter[];
  unmatched: UnmatchedMod[];
  /** canonical -> stat id, for impact analysis */
  canonicalById: Map<string, string>;
}

/**
 * The official trade site compares "Adds X to Y ..." stats by their average
 * added damage. Use the average of the item's two rolled numbers for the
 * filter value, so both min and max thresholds match trade-site results.
 */
function filterValue(mod: ParsedMod, stat: TradeStat): { value?: number; averaged?: boolean } {
  if (mod.value == null) return {};
  if (
    mod.values.length >= 2 &&
    /^adds # to # /i.test(canonicalStatText(stat.text)) &&
    Number.isFinite(mod.values[0]) &&
    Number.isFinite(mod.values[1])
  ) {
    return { value: Number(((mod.values[0] + mod.values[1]) / 2).toFixed(2)), averaged: true };
  }
  return { value: mod.value };
}

/** True for real implicit-mod filters (not pseudo sums or open-slot options). */
export function isImplicitSlotFilter(filter: StatFilter): boolean {
  return filter.kind === 'implicit' && !filter.pseudo && !filter.openAffix;
}

const OPEN_AFFIX_TARGETS: Array<{
  id: 'prefix' | 'suffix';
  statId: string;
  label: string;
}> = [
  { id: 'prefix', statId: 'pseudo.pseudo_number_of_empty_prefix_mods', label: 'Empty Prefix Modifiers' },
  { id: 'suffix', statId: 'pseudo.pseudo_number_of_empty_suffix_mods', label: 'Empty Suffix Modifiers' },
];

/** Crafting-slot options: at least N empty prefix/suffix modifiers on a listing. */
function openAffixFilters(item: ParsedItem, index: StatsIndex): StatFilter[] {
  if (['currency', 'gem', 'card'].includes(item.category)) return [];
  if (item.rarity === 'unique' || item.rarity === 'gem' || item.rarity === 'currency' || item.rarity === 'quest') {
    return [];
  }
  const out: StatFilter[] = [];
  for (const target of OPEN_AFFIX_TARGETS) {
    const stat = index.byId.get(target.statId);
    if (!stat) continue;
    out.push({
      key: `open:${target.id}`,
      statId: stat.id,
      text: target.label,
      canonical: canonicalStatText(stat.text),
      kind: 'pseudo',
      value: 1,
      min: 1,
      max: undefined,
      enabled: false,
      pseudo: true,
      openAffix: target.id,
      weight: 0,
    });
  }
  return out;
}

export function buildStatFilters(item: ParsedItem, stats: TradeStat[], profile: ProfileId): BuildFiltersResult {
  const index = buildStatsIndex(stats);
  const filters: StatFilter[] = [];
  const unmatched: UnmatchedMod[] = [];
  const canonicalById = new Map<string, string>();

  if (profile === 'crafting') {
    for (const mod of item.mods) {
      if (!resolveStat(mod.text, mod.kind, index, item)) unmatched.push({ text: mod.text, kind: mod.kind });
    }
    return { filters, unmatched, canonicalById };
  }

  const factor = profile === 'quick' ? 0.85 : profile === 'broad' ? 0.65 : 1;
  const enabledCount = profile === 'exact' ? Infinity : profile === 'broad' ? 2 : 5;
  // Only auto-enable modifiers that materially affect price. Lower-weight mods
  // stay available but do not over-constrain the first search.
  const autoEnableThreshold = 26;

  interface ExplicitCandidate {
    filter: StatFilter;
    canonical: string;
    mod: ParsedMod;
    index: number;
  }
  const explicitCandidates: ExplicitCandidate[] = [];
  let order = 0;
  const weightContext = buildWeightContext(
    item,
    item.mods.map((mod) => canonicalStatText(mod.text)),
  );
  for (const mod of item.mods) {
    const stat = resolveStat(mod.text, mod.kind, index, item);
    if (!stat) {
      unmatched.push({ text: mod.text, kind: mod.kind });
      continue;
    }
    const canonical = canonicalStatText(mod.text);
    const weight = statWeight(canonical, mod, item, weightContext);
    const { value, averaged } = filterValue(mod, stat);
    const reducedAsNegative = /^#%? reduced /.test(canonical) && /^#%? increased /.test(canonicalStatText(stat.text));
    const suggested = suggestedMin(value, canonical, factor);
    const filter: StatFilter = {
      key: `stat:${mod.id}`,
      statId: stat.id,
      text: mod.text,
      canonical,
      kind: mod.kind,
      value,
      ...(averaged ? { averaged: true } : {}),
      min: reducedAsNegative ? undefined : suggested,
      max: reducedAsNegative && suggested != null ? -suggested : undefined,
      enabled: false,
      weight,
      highValue: mod.kind !== 'rune' && weight >= autoEnableThreshold,
      tier: mod.tier,
      ...(reducedAsNegative ? { reducedAsNegative: true } : {}),
      ...(mod.affix ? { affix: mod.affix } : {}),
      ...(mod.rollRange ? { rollRange: mod.rollRange } : {}),
    };
    if (!filter.min && filter.min !== 0) delete filter.min;
    explicitCandidates.push({ filter, canonical, mod, index: order++ });
    if (!canonicalById.has(canonical)) canonicalById.set(canonical, stat.id);
  }

  // Pseudo filters are sums of explicit-like modifiers.
  const explicitLike = item.mods.filter((m) => EXPLICIT_LIKE.includes(m.kind) && m.value != null);
  const contributorKeys = new Set<string>();
  const pseudoCandidates: ExplicitCandidate[] = [];
  for (const rule of PSEUDO_RULES) {
    const stat = index.byId.get(rule.id);
    if (!stat) continue;
    const contributors: ParsedMod[] = [];
    const canonicals = new Set<string>();
    for (const mod of explicitLike) {
      const canonical = canonicalStatText(mod.text);
      if (rule.matches(canonical)) {
        contributors.push(mod);
        canonicals.add(canonical);
      }
    }
    if (!contributors.length) continue;
    const factors = contributors.map((mod) => rule.factor?.(canonicalStatText(mod.text), item) ?? 1);
    const weighted = factors.some((factor) => factor !== 1);
    // A single unweighted modifier is already shown as its explicit filter;
    // pseudo rows add value when they combine multiple mods or convert a
    // related stat such as Strength into Life.
    if (contributors.length < 2 && !weighted) continue;
    const sum = contributors.reduce((acc, m, index) => acc + (m.value ?? 0) * factors[index], 0);
    if (sum <= 0) continue;
    // "Total Resistance" duplicates "Total Elemental Resistance" when there is no chaos res.
    if (rule.id === 'pseudo.pseudo_total_resistance') {
      const hasChaos = contributors.some((m) => canonicalStatText(m.text) === '#% to chaos resistance');
      if (!hasChaos) continue;
    }
    const pseudoFactor = profile === 'broad' ? 0.72 : profile === 'exact' ? 1 : 0.9;
    const filter: StatFilter = {
      key: `pseudo:${rule.id}`,
      statId: rule.id,
      text: `#% ${rule.label}`.replace('#% Total', 'Total').replace('#% ', ''),
      canonical: canonicalStatText(stat.text),
      kind: 'pseudo',
      value: sum,
      min: Math.max(1, Math.floor(sum * pseudoFactor)),
      enabled: false,
      pseudo: true,
      weight: rule.weight + Math.min(sum, 100) * 0.08,
      contributors: contributors.map((m) => m.text),
      pseudoCanonicals: [...canonicals],
      tier: stat.text,
    };
    // Label cleanup: use a human-friendly fixed label.
    filter.text = `${rule.label}: ${contributors.map((m) => m.text).join(' + ')}`;
    pseudoCandidates.push({
      filter,
      canonical: filter.canonical,
      mod: { ...contributors[0], id: 'pseudo' } as ParsedMod,
      index: order++,
    });
    for (const c of canonicals) if (!contributorKeys.has(c) && rule.family !== 'resource') contributorKeys.add(c);
  }

  // Sort by weight, pseudo filters get priority when they combine many mods.
  const all = [...pseudoCandidates, ...explicitCandidates];
  all.sort((a, b) => b.filter.weight - a.filter.weight || a.index - b.index);

  if (profile === 'exact') {
    for (const c of explicitCandidates) {
      const poe1Enchant = item.game === 'poe1' && c.filter.kind === 'enchant';
      c.filter.enabled = c.filter.kind !== 'rune' && c.filter.kind !== 'implicit' && !poe1Enchant;
    }
    for (const p of pseudoCandidates) p.filter.enabled = false;
  } else {
    let enabledPseudos = 0;
    const enabledPseudoFamilies = new Set<string>();
    for (const cand of all) {
      if (enabledPseudos >= enabledCount) break;
      const f = cand.filter;
      if (!f.pseudo) continue;
      const rule = PSEUDO_RULES.find((r) => r.id === f.statId);
      const hasTotalResistance = pseudoCandidates.some((p) => p.filter.statId === 'pseudo.pseudo_total_resistance');
      const skipElemental = f.statId === 'pseudo.pseudo_total_elemental_resistance' && hasTotalResistance;
      if (rule && !skipElemental && rule.weight >= 52) {
        f.enabled = true;
        enabledPseudoFamilies.add(rule.id);
        enabledPseudos++;
      }
    }
    // Weight is now only a visual priority signal: select every matched rolled
    // modifier by default (including implicits and resistances), keeping rune/
    // augment customizations off. Pseudo sums stay enabled above without
    // suppressing the explicit contributors.
    for (const cand of explicitCandidates) {
      // Implicits stay available as manual filters but are not selected by
      // default, so an item-class search stays broad unless the user opts in.
      // PoE 1 enchanted mods are also opt-in (they are added by the enchant
      // bench, not rolled on the item).
      if (cand.filter.kind === 'rune' || cand.filter.kind === 'implicit') continue;
      if (item.game === 'poe1' && cand.filter.kind === 'enchant') continue;
      cand.filter.enabled = true;
    }
    // If the item only has rune/implicit/enchant mods, leave them manual;
    // select a rolled affix as a last resort only if nothing else is enabled.
    if (enabledPseudos === 0 && !explicitCandidates.some((c) => c.filter.enabled)) {
      const isManualOnly = (kind: ModKind | 'pseudo') =>
        kind === 'implicit' || kind === 'rune' || (item.game === 'poe1' && kind === 'enchant');
      const fallback =
        explicitCandidates.find((c) => !isManualOnly(c.filter.kind)) ??
        explicitCandidates.find(
          (c) => c.filter.kind !== 'implicit' && !(item.game === 'poe1' && c.filter.kind === 'enchant'),
        );
      if (fallback) fallback.filter.enabled = true;
    }
  }

  // Build final list in item/clipboard order for visual coherence: implicit
  // modifiers stay grouped at the top (as on the item tooltip), then the
  // remaining matched mods in their original order, then derived pseudo sums.
  // Weights only choose which rows are enabled, never their display order.
  const orderedExplicit = explicitCandidates.map((c) => c.filter);
  const finalList = [
    ...orderedExplicit.filter(isImplicitSlotFilter),
    ...orderedExplicit.filter((filter) => !isImplicitSlotFilter(filter)),
    ...pseudoCandidates.map((c) => c.filter),
  ];
  // Derived DPS / defence thresholds are appended grayed out and disabled with
  // their exact calculated value previewed in the min box; the user opts in to
  // them individually (never auto-enabled by any profile).
  const derived = deriveEquipmentFilters(item, profile);
  // Open prefix/suffix are optional crafting-slot filters, off by default.
  const openAffix = openAffixFilters(item, index);
  filters.push(...finalList, ...derived, ...openAffix);

  return { filters, unmatched, canonicalById };
}

/** Suggest a minimum value for a user re-enabling a filter (keeps profile factor). */
export function preferredMin(value: number | undefined, canonical: string, profile: ProfileId): number | undefined {
  const factor = profile === 'quick' ? 0.85 : profile === 'broad' ? 0.65 : 1;
  return suggestedMin(value, canonical, factor);
}

/**
 * Apply a modifier-editor update. Enabling a derived pseudo threshold
 * (Physical DPS, Elemental DPS, Armour, Evasion, Energy Shield, Chance to
 * Block) fills the min box with its calculated value so the immediate search
 * uses the value shown on the row. Enabling an optional open-prefix/suffix
 * filter restores its default minimum of 1 if both boxes were cleared.
 * Enabling a pseudo sum whose min/max were cleared restores its rolled sum.
 */
export function applyFilterUpdate(filter: StatFilter, patch: Partial<StatFilter>): StatFilter {
  const merged: StatFilter = { ...filter, ...patch };
  if (patch.enabled === true && merged.value != null) {
    if (merged.derived) {
      merged.min = merged.value;
    } else if (merged.openAffix) {
      if (merged.min == null && merged.max == null) merged.min = merged.value;
    } else if (merged.reducedAsNegative) {
      if (merged.min == null && merged.max == null) merged.max = -merged.value;
    } else if (merged.pseudo && merged.min == null && merged.max == null) {
      merged.min = merged.value;
    }
  }
  return merged;
}

/**
 * Minimum value when matching "within N%" of an item's roll.
 * 100% = exact roll; discrete values (+1 to Level, low counts) are never shrunk;
 * pseudo sums use a straight percentage. `percent` is clamped to 1..100.
 */
export function toleranceMinimum(
  filter: Pick<StatFilter, 'value' | 'canonical' | 'pseudo' | 'derived' | 'tradeFilterId'>,
  percent: number,
): number | undefined {
  if (filter.value == null) return undefined;
  const clamped = Math.min(100, Math.max(1, percent));
  const factor = clamped / 100;
  if (factor >= 1) return filter.value;
  if (filter.pseudo) {
    // Derived DPS thresholds keep one decimal (e.g. 279.6 * 85% = 237.6);
    // Armour / Evasion / Energy Shield / Block stay whole numbers.
    if (
      filter.derived &&
      (filter.tradeFilterId === 'dps' || filter.tradeFilterId === 'pdps' || filter.tradeFilterId === 'edps')
    ) {
      return Math.max(1, Math.floor(filter.value * factor * 10 + 1e-9) / 10);
    }
    return Math.max(1, Math.floor(filter.value * factor));
  }
  return suggestedMin(filter.value, filter.canonical, factor);
}

/**
 * Recompute every numeric filter's minimum from the rolled value at `percent`
 * and clear maximums. Used by the overlay's 75% / 80% / 85% / 90% / 100%
 * quick-range buttons. Non-numeric (flag) filters and open-slot filters are
 * left untouched.
 */
export function applyTolerance(filters: StatFilter[], percent: number): StatFilter[] {
  return filters.map((filter) => {
    if (filter.value == null || filter.openAffix) return { ...filter };
    if (filter.reducedAsNegative) {
      const threshold = toleranceMinimum(filter, percent);
      return {
        ...filter,
        min: undefined,
        max: threshold != null ? -threshold : filter.max,
      };
    }
    return {
      ...filter,
      min: toleranceMinimum(filter, percent),
      max: undefined,
    };
  });
}

/** Rough check whether a stat is a pseudo sum. */
export function isPseudoFilter(filter: StatFilter): boolean {
  return Boolean(filter.pseudo);
}
