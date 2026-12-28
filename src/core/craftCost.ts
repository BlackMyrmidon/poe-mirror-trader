import { convertToPrimary, findExchangeById } from './format';
import type { ExchangeOverview } from './types';

export interface CraftCostMaterial {
  id: string;
  qty: number;
}

export interface CraftCostInput {
  materials: CraftCostMaterial[];
  attempts: number;
  saleAmount?: number;
  saleCurrency?: string;
}

export interface CraftCostResult {
  /** Cost of one crafting attempt in the league primary currency. */
  costPerAttemptPrimary: number;
  /** Cost of all expected attempts in the league primary currency. */
  totalCostPrimary: number;
  /** Expected sale value in the league primary currency, when provided. */
  salePrimary: number | null;
  /** Sale value minus expected total cost. */
  profitPrimary: number | null;
  /** Profit as a percentage of the expected sale value. */
  marginPercent: number | null;
}

function unitPrimary(overview: ExchangeOverview | null, id: string): number {
  const item = findExchangeById(overview, id);
  return item && Number.isFinite(item.primaryValue) && item.primaryValue > 0 ? item.primaryValue : 0;
}

/**
 * Estimate crafting cost and profit from live exchange rates. All outputs are
 * in the league's primary reference currency so mixed currencies add cleanly.
 */
export function calculateCraftCost(overview: ExchangeOverview | null, input: CraftCostInput): CraftCostResult {
  const attempts = Number.isFinite(input.attempts) && input.attempts > 0 ? input.attempts : 0;
  const costPerAttemptPrimary = input.materials.reduce((sum, material) => {
    const qty = Number.isFinite(material.qty) && material.qty > 0 ? material.qty : 0;
    return sum + qty * unitPrimary(overview, material.id);
  }, 0);
  const totalCostPrimary = costPerAttemptPrimary * attempts;

  const saleAmount = input.saleAmount;
  const salePrimary =
    overview && saleAmount != null && Number.isFinite(saleAmount) && saleAmount > 0 && input.saleCurrency
      ? convertToPrimary(saleAmount, input.saleCurrency, overview)
      : null;
  const profitPrimary = salePrimary != null ? salePrimary - totalCostPrimary : null;
  const marginPercent =
    salePrimary != null && salePrimary > 0 && profitPrimary != null ? (profitPrimary / salePrimary) * 100 : null;

  return { costPerAttemptPrimary, totalCostPrimary, salePrimary, profitPrimary, marginPercent };
}
