import type { ParsedItem, ProfileId, StatFilter } from './types';

interface DamageRange {
  min: number;
  max: number;
}

function propertyValue(item: ParsedItem, label: string): string | undefined {
  const target = label.toLowerCase();
  const hit = item.properties.find((prop) => prop.label.trim().toLowerCase() === target);
  return hit?.value;
}

/** Parse "1,234" / "1.60" / "+92%" into a number. */
function firstNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = raw.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

/**
 * Extract damage ranges from a property value. Handles the clipboard formats
 * "17-68", "5-10, 20-30", "5 to 10, 20 to 30" and wiki-style "83-97 to 123-153".
 */
export function parseDamageRanges(raw: string | undefined): DamageRange[] {
  if (!raw) return [];
  const ranges: DamageRange[] = [];
  const re = /(\d+(?:\.\d+)?)\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      ranges.push({ min: Math.min(a, b), max: Math.max(a, b) });
    }
  }
  return ranges;
}

function averageDamage(ranges: DamageRange[]): number {
  return ranges.reduce((sum, range) => sum + (range.min + range.max) / 2, 0);
}

function formatRange(range: DamageRange): string {
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(1))));
  return `${fmt(range.min)}–${fmt(range.max)}`;
}

function formatAps(aps: number): string {
  return Number.isInteger(aps) ? String(aps) : String(Number(aps.toFixed(2)));
}

/** Compact display of a calculated derived value (up to 2 decimals, trimmed). */
export function formatDerivedValue(value: number): string {
  return String(Number(value.toFixed(2)));
}

function derivedFilter(
  item: ParsedItem,
  id: 'dps' | 'pdps' | 'edps' | 'ar' | 'ev' | 'es' | 'ward' | 'spirit' | 'block',
  label: string,
  rawValue: number,
  contributors: string[],
): StatFilter | null {
  const isDps = id === 'dps' || id === 'pdps' || id === 'edps';
  // DPS keeps up to 2 decimals (e.g. 279.6) because the official trade filter
  // accepts decimals; thresholds like Armour / Block stay whole numbers.
  const value = isDps ? Number(rawValue.toFixed(2)) : Math.floor(Number(rawValue.toFixed(2)) + 1e-9);
  if (!Number.isFinite(value) || value <= 0) return null;
  const contributorLines =
    isDps && contributors.length ? [`${contributors[0]} = ${formatDerivedValue(value)} DPS`] : contributors;
  const weaponFilter = id === 'dps' || id === 'pdps' || id === 'edps';
  const tradeGroup = item.game === 'poe2' ? 'equipment_filters' : weaponFilter ? 'weapon_filters' : 'armour_filters';
  return {
    key: `equipment:${id}`,
    statId: `equipment:${id}`,
    text: label,
    canonical: label.toLowerCase(),
    kind: 'pseudo',
    value,
    // The grayed-out row previews the exact calculated value in its min box.
    // Ticking it searches with this value immediately; the overlay's Within
    // chips can still scale it (e.g. 85% -> 294 for 345.95 PDPS).
    min: value,
    max: undefined,
    enabled: false,
    pseudo: true,
    derived: true,
    tradeGroup,
    tradeFilterId: id,
    weight: 50,
    contributors: contributorLines,
  };
}

/**
 * Build the grayed-out, off-by-default threshold options derived from the
 * clipboard properties:
 *  - weapons: Physical DPS, Elemental DPS and - for mixed damage types such as
 *    physical + chaos - Total DPS (all damage types × attacks per second)
 *  - armour / shields / foci: Armour, Evasion Rating, Energy Shield
 *
 * The profile parameter is kept for call-site compatibility; derived rows
 * always preview their exact calculated value so the box matches the badge.
 */
export function deriveEquipmentFilters(item: ParsedItem, _profile: ProfileId): StatFilter[] {
  const out: StatFilter[] = [];
  const aps = firstNumber(propertyValue(item, 'attacks per second'));
  if (aps != null && aps > 0) {
    const physical = parseDamageRanges(propertyValue(item, 'physical damage'));
    const physicalAvg = averageDamage(physical);
    if (physicalAvg > 0) {
      const filter = derivedFilter(item, 'pdps', 'Physical DPS', physicalAvg * aps, [
        `${physical.map(formatRange).join(', ')} phys (quality & mods incl.) × ${formatAps(aps)} APS`,
      ]);
      if (filter) out.push(filter);
    }

    let elemental = parseDamageRanges(propertyValue(item, 'elemental damage'));
    if (!elemental.length) {
      elemental = [
        ...parseDamageRanges(propertyValue(item, 'fire damage')),
        ...parseDamageRanges(propertyValue(item, 'cold damage')),
        ...parseDamageRanges(propertyValue(item, 'lightning damage')),
      ];
    }
    const elementalAvg = averageDamage(elemental);
    if (elementalAvg > 0) {
      const filter = derivedFilter(item, 'edps', 'Elemental DPS', elementalAvg * aps, [
        `${elemental.map(formatRange).join(', ')} elemental (mods incl.) × ${formatAps(aps)} APS`,
      ]);
      if (filter) out.push(filter);
    }

    // Total DPS (the trade site's "Damage per Second" / `dps` filter) includes
    // chaos and every other damage type. Skip it when it would just duplicate
    // the only existing row (pure physical or pure elemental weapons); show it
    // whenever chaos is involved or physical and elemental are mixed.
    const chaos = parseDamageRanges(propertyValue(item, 'chaos damage'));
    const chaosAvg = averageDamage(chaos);
    const totalAvg = physicalAvg + elementalAvg + chaosAvg;
    const hasMixedDamage = chaosAvg > 0 || (physicalAvg > 0 && elementalAvg > 0);
    if (hasMixedDamage && totalAvg > 0) {
      const parts: string[] = [];
      if (physicalAvg > 0) parts.push(`${physical.map(formatRange).join(', ')} phys`);
      if (elementalAvg > 0) parts.push(`${elemental.map(formatRange).join(', ')} elemental`);
      if (chaosAvg > 0) parts.push(`${chaos.map(formatRange).join(', ')} chaos`);
      const filter = derivedFilter(item, 'dps', 'Total DPS', totalAvg * aps, [
        `${parts.join(' + ')} × ${formatAps(aps)} APS`,
      ]);
      if (filter) out.push(filter);
    }
  }

  const defence = (
    id: 'ar' | 'ev' | 'es' | 'ward' | 'spirit',
    label: string,
    propertyLabel: string,
    altLabel?: string,
  ) => {
    const raw = propertyValue(item, propertyLabel) ?? (altLabel ? propertyValue(item, altLabel) : undefined);
    const value = firstNumber(raw);
    if (value == null || value <= 0) return;
    const filter = derivedFilter(item, id, label, value, [`Item ${label.toLowerCase()}`]);
    if (filter) out.push(filter);
  };
  defence('ar', 'Armour', 'Armour');
  defence('ev', 'Evasion Rating', 'Evasion Rating');
  defence('es', 'Energy Shield', 'Energy Shield');
  if (item.game === 'poe2') {
    defence('ward', 'Runic Ward', 'Runic Ward', 'Ward');
    defence('spirit', 'Spirit', 'Spirit');
  }

  // Shields (and similar off-hands) list their intrinsic block chance.
  const block = firstNumber(propertyValue(item, 'Chance to Block') ?? propertyValue(item, 'Block Chance'));
  if (block != null && block > 0) {
    const filter = derivedFilter(item, 'block', 'Chance to Block', block, ['Intrinsic chance to block on the item']);
    if (filter) out.push(filter);
  }

  return out;
}
