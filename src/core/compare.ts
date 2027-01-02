import { deriveEquipmentFilters } from './equipmentFilters';
import { canonicalStatText } from './stats';
import type { GameId, ParsedItem, StatFilter } from './types';

export const COMPARE_PIN_STORAGE_KEY = 'overlay.comparePin';

export const COMPARE_METRIC_LABELS: Record<string, string> = {
  dps: 'Total DPS',
  pdps: 'Phys DPS',
  edps: 'Ele DPS',
  ar: 'Armour',
  ev: 'Evasion',
  es: 'Energy Shield',
  ward: 'Runic Ward',
  spirit: 'Spirit',
  block: 'Block',
};

export interface CompareSnapshot {
  game: GameId;
  rawText: string;
  name: string;
  baseType: string;
  rarity: string;
  estimatePrimary: number | null;
  primaryCurrency: string | null;
  metrics: Record<string, number>;
  affixCanonicals: string[];
  pinnedAt: number;
}

export interface CompareMetricRow {
  id: string;
  label: string;
  pinned: number | null;
  current: number | null;
  delta: number | null;
}

/** Derived weapon/defence metrics available on the overlay and dashboard. */
export function compareMetrics(item: ParsedItem): Record<string, number> {
  const out: Record<string, number> = {};
  for (const filter of deriveEquipmentFilters(item, 'quick')) {
    if (filter.tradeFilterId && typeof filter.value === 'number') out[filter.tradeFilterId] = filter.value;
  }
  return out;
}

export function compareAffixCanonicals(item: ParsedItem): string[] {
  return [...new Set(item.mods.map((mod) => canonicalStatText(mod.text)).filter(Boolean))];
}

export function buildCompareSnapshot(
  item: ParsedItem,
  rawText: string,
  price: { estimatePrimary?: number | null; primaryCurrency?: string | null } = {},
): CompareSnapshot {
  return {
    game: item.game,
    rawText,
    name: item.name || item.baseType,
    baseType: item.baseType,
    rarity: item.rarity,
    estimatePrimary: price.estimatePrimary ?? null,
    primaryCurrency: price.primaryCurrency ?? null,
    metrics: compareMetrics(item),
    affixCanonicals: compareAffixCanonicals(item),
    pinnedAt: Date.now(),
  };
}

export function isCurrentComparePin(pin: CompareSnapshot | null, item: ParsedItem | null, rawText: string): boolean {
  return Boolean(pin && item && pin.game === item.game && pin.rawText === rawText);
}

/** Affixes present on both the pinned item and the current parsed item. */
export function sharedAffixTexts(
  pin: CompareSnapshot | null,
  item: ParsedItem | null,
  filters: StatFilter[],
): string[] {
  if (!pin || !item) return [];
  const pinnedSet = new Set(pin.affixCanonicals);
  const currentSet = new Set(compareAffixCanonicals(item));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const filter of filters) {
    if (filter.pseudo || filter.derived || filter.openAffix) continue;
    if (!pinnedSet.has(filter.canonical) || !currentSet.has(filter.canonical) || seen.has(filter.canonical)) {
      continue;
    }
    seen.add(filter.canonical);
    out.push(filter.text);
  }
  return out;
}

export function compareMetricRows(pin: CompareSnapshot | null, item: ParsedItem | null): CompareMetricRow[] {
  if (!pin || !item || pin.game !== item.game) return [];
  const current = compareMetrics(item);
  return Array.from(new Set([...Object.keys(pin.metrics), ...Object.keys(current)])).map((id) => {
    const pinned = pin.metrics[id] ?? null;
    const currentValue = current[id] ?? null;
    return {
      id,
      label: COMPARE_METRIC_LABELS[id] ?? id,
      pinned,
      current: currentValue,
      delta: pinned != null && currentValue != null ? currentValue - pinned : null,
    };
  });
}
