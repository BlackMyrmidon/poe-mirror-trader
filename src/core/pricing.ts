import { clamp, priceToPrimary, primaryToCurrency } from './format';
import { canonicalStatText } from './stats';
import type { ExchangeItem, ExchangeOverview, StatFilter, TradeListing } from './types';

export interface PricedListing extends TradeListing {
  primaryValue: number | null;
  displayValue: number | null;
}

export interface ModImpact {
  text: string;
  factor: number;
  confidence: 'low' | 'medium' | 'high';
  withCount: number;
  withoutCount: number;
}

export type Reliability = 'high' | 'medium' | 'low' | 'none';

export interface PriceEstimate {
  method: 'listings' | 'exchange';
  amountPrimary: number;
  amountDisplay: number | null;
  displayCurrency: string;
  unitPrimary?: number;
  lowPrimary: number;
  highPrimary: number;
  lowDisplay: number | null;
  highDisplay: number | null;
  reliability: Reliability;
  confidence: number;
  sampleSize: number;
  usedSampleSize: number;
  changePercent?: number | null;
  sparkline?: number[];
  modImpacts: ModImpact[];
  note: string;
}

export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * clamp(q, 0, 1);
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[Math.min(sorted.length - 1, base + 1)];
  return sorted[base] + (next - sorted[base]) * rest;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return quantile(sorted, 0.5);
}

export function priceListings(
  listings: TradeListing[],
  overview: ExchangeOverview | null | undefined,
  displayCurrency: string,
): PricedListing[] {
  return listings.map((listing) => {
    const primaryValue = priceToPrimary(listing.price, overview);
    const displayValue = primaryValue != null ? primaryToCurrency(primaryValue, displayCurrency, overview) : null;
    return { ...listing, primaryValue, displayValue };
  });
}

export function estimateFromListings(
  priced: PricedListing[],
  displayCurrency: string,
  modFilters: StatFilter[] = [],
): PriceEstimate | null {
  const valid = priced
    .filter((l) => l.primaryValue != null && l.primaryValue > 0)
    .slice()
    .sort((a, b) => (a.primaryValue ?? 0) - (b.primaryValue ?? 0));
  if (!valid.length) return null;

  const n = valid.length;
  // Drop the cheapest and most expensive tails so 1-chaos troll listings and
  // absurdly overpriced listings do not drag the estimate around.
  const dropLow = n >= 8 ? Math.floor(n * 0.1) : 0;
  const dropHigh = n >= 10 ? Math.max(1, Math.floor(n * 0.05)) : 0;
  const trimmed = valid.slice(dropLow, n - dropHigh);
  const values = trimmed.map((l) => l.primaryValue as number);
  const sorted = [...values].sort((a, b) => a - b);

  const med = quantile(sorted, 0.5);
  const p20 = quantile(sorted, 0.2);
  const p25 = quantile(sorted, 0.25);
  const p75 = quantile(sorted, 0.75);
  const p80 = quantile(sorted, 0.8);
  const spread = med > 0 ? (p75 - p25) / med : 1;

  const used = sorted.length;
  let reliability: Reliability = 'low';
  if (used >= 12 && spread <= 0.65) reliability = 'high';
  else if (used >= 6 && spread <= 1.4) reliability = 'medium';
  let confidence = Math.round(35 + Math.min(used, 20) * 2.4 + (spread < 0.4 ? 18 : spread < 0.8 ? 10 : 0));
  confidence = clamp(confidence, 18, 97);

  // Mod impact: for each candidate filter compare median price with vs without
  // that mod among the live listings. This is an observed association, not a
  // causal valuation, so we expose sample counts and a confidence label.
  const impacts: ModImpact[] = [];
  if (modFilters.length && valid.length >= 6) {
    const listingCanonicals = valid.map((listing) => {
      const set = new Set<string>();
      const mods = listing.item.explicitMods
        .concat(listing.item.fracturedMods, listing.item.craftedMods ?? [])
        .flatMap((line) => [canonicalStatText(line)]);
      for (const c of mods) set.add(c);
      return { listing, set };
    });

    for (const filter of modFilters) {
      // Derived DPS / defence thresholds and empty-slot filters are not
      // modifiers on a listing.
      if (filter.derived || filter.openAffix) continue;
      const targets = filter.pseudoCanonicals?.length ? filter.pseudoCanonicals : [filter.canonical];
      const withPrices: number[] = [];
      const withoutPrices: number[] = [];
      for (const { listing, set } of listingCanonicals) {
        const has = targets.some((t) => set.has(canonicalStatText(t)));
        const price = listing.primaryValue as number;
        if (has) withPrices.push(price);
        else withoutPrices.push(price);
      }
      if (withPrices.length < 3 || withoutPrices.length < 3) continue;
      const withMed = median(withPrices);
      const withoutMed = median(withoutPrices);
      if (withoutMed <= 0 || withMed <= 0) continue;
      const factor = clamp(withMed / withoutMed, 0.05, 20);
      if (Math.abs(Math.log(factor)) < 0.04) continue;
      const minCount = Math.min(withPrices.length, withoutPrices.length);
      impacts.push({
        text: shortFilterLabel(filter),
        factor,
        confidence: minCount >= 6 ? 'high' : minCount >= 4 ? 'medium' : 'low',
        withCount: withPrices.length,
        withoutCount: withoutPrices.length,
      });
    }
    impacts.sort((a, b) => Math.abs(Math.log(b.factor)) - Math.abs(Math.log(a.factor)));
    impacts.splice(6);
  }

  return {
    method: 'listings',
    amountPrimary: med,
    amountDisplay: null,
    displayCurrency,
    lowPrimary: p20,
    highPrimary: p80,
    lowDisplay: null,
    highDisplay: null,
    reliability,
    confidence,
    sampleSize: n,
    usedSampleSize: used,
    modImpacts: impacts,
    note:
      reliability === 'high'
        ? 'Tight cluster of live listings after trimming outliers.'
        : reliability === 'medium'
          ? 'Reasonable sample, but prices vary. Compare listings before trading.'
          : 'Few or widely spread listings — treat this estimate as a rough guide.',
  };
}

/** Fill display-currency fields on an estimate using the loaded exchange overview. */
export function withDisplayValues(
  estimate: PriceEstimate,
  overview: ExchangeOverview | null | undefined,
): PriceEstimate {
  if (!overview) return estimate;
  const displayCurrency = estimate.displayCurrency;
  return {
    ...estimate,
    amountDisplay: primaryToCurrency(estimate.amountPrimary, displayCurrency, overview),
    lowDisplay: primaryToCurrency(estimate.lowPrimary, displayCurrency, overview),
    highDisplay: primaryToCurrency(estimate.highPrimary, displayCurrency, overview),
  };
}

export function estimateFromExchange(
  exchange: ExchangeItem,
  overview: ExchangeOverview,
  displayCurrency: string,
  quantity = 1,
): PriceEstimate {
  const qty = Math.max(1, quantity);
  const unit = exchange.primaryValue;
  const total = unit * qty;
  const low = total * 0.93;
  const high = total * 1.07;
  const volume = exchange.volumePrimaryValue;
  const reliability: Reliability = volume >= 10_000 ? 'high' : volume >= 500 ? 'medium' : 'low';
  const confidence = reliability === 'high' ? 91 : reliability === 'medium' ? 76 : 58;
  return {
    method: 'exchange',
    amountPrimary: total,
    amountDisplay: primaryToCurrency(total, displayCurrency, overview),
    displayCurrency,
    unitPrimary: unit,
    lowPrimary: low,
    highPrimary: high,
    lowDisplay: primaryToCurrency(low, displayCurrency, overview),
    highDisplay: primaryToCurrency(high, displayCurrency, overview),
    reliability,
    confidence,
    sampleSize: 0,
    usedSampleSize: 0,
    changePercent: exchange.changePercent,
    sparkline: exchange.sparkline,
    modImpacts: [],
    note: 'Live Currency Exchange rate. Range reflects normal short-term spread.',
  };
}

function shortFilterLabel(filter: StatFilter): string {
  if (filter.pseudo) {
    const before = filter.text.split(':')[0];
    return before.replace(/^#%?\s*/, '');
  }
  return filter.text;
}
