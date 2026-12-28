import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TRADE_PRICE_CURRENCIES, normalizeTradePriceCurrency } from '../core/constants';
import { cx } from '../core/format';
import type { GameId } from '../core/types';

interface PriceRangeFilterProps {
  game: GameId;
  min?: number;
  max?: number;
  currency: string;
  disabled?: boolean;
  compact?: boolean;
  onApply: (min: number | undefined, max: number | undefined, currency: string) => void;
}

function parseBound(text: string): { value?: number; invalid?: boolean } {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return { value: undefined };
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) return { invalid: true };
  return { value };
}

/**
 * Optional Buyout Price floor/ceiling with an official trade-site currency
 * selector. Blank bounds mean no limit. Changes apply on Enter or the Set
 * button (and Clear removes both bounds) so a search is only sent once.
 */
export function PriceRangeFilter({
  game,
  min,
  max,
  currency,
  disabled = false,
  compact = false,
  onApply,
}: PriceRangeFilterProps) {
  const options = TRADE_PRICE_CURRENCIES[game] ?? [];
  const effectiveCurrency = normalizeTradePriceCurrency(game, currency);
  const [minText, setMinText] = useState(min != null ? String(min) : '');
  const [maxText, setMaxText] = useState(max != null ? String(max) : '');
  const [currencyDraft, setCurrencyDraft] = useState(effectiveCurrency);
  const selectedCurrency = options.some((option) => option.id === currencyDraft) ? currencyDraft : effectiveCurrency;

  useEffect(() => {
    setMinText(min != null ? String(min) : '');
    setMaxText(max != null ? String(max) : '');
  }, [min, max]);

  useEffect(() => {
    setCurrencyDraft(effectiveCurrency);
  }, [effectiveCurrency]);

  const parsedMin = parseBound(minText);
  const parsedMax = parseBound(maxText);
  const rangeInvalid =
    Boolean(parsedMin.invalid || parsedMax.invalid) ||
    (parsedMin.value != null && parsedMax.value != null && parsedMin.value > parsedMax.value);
  const invalidMessage =
    parsedMin.invalid || parsedMax.invalid
      ? 'Enter a price of 0 or more.'
      : parsedMin.value != null && parsedMax.value != null && parsedMin.value > parsedMax.value
        ? 'Min price cannot be above max price.'
        : '';
  const changed = parsedMin.value !== min || parsedMax.value !== max || selectedCurrency !== effectiveCurrency;
  const active = min != null || max != null;
  const blocked = disabled || rangeInvalid;

  function apply() {
    if (blocked) return;
    onApply(parsedMin.value, parsedMax.value, selectedCurrency);
  }

  return (
    <div
      className={cx('price-filter', compact && 'price-filter--compact', rangeInvalid && 'is-invalid')}
      role="group"
      aria-label="Buyout price range"
      title={
        rangeInvalid
          ? invalidMessage
          : 'Optional buyout price range. Leave min or max blank for no floor/ceiling; the trade site filters listings priced in the selected currency.'
      }
    >
      <span className="price-filter__label">Price</span>
      <input
        className="price-filter__input"
        type="number"
        min="0"
        step="any"
        inputMode="decimal"
        placeholder="min"
        aria-label="Minimum price"
        value={minText}
        disabled={disabled}
        onChange={(event) => setMinText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            apply();
          }
        }}
      />
      <span className="price-filter__sep" aria-hidden="true">
        -
      </span>
      <input
        className="price-filter__input"
        type="number"
        min="0"
        step="any"
        inputMode="decimal"
        placeholder="max"
        aria-label="Maximum price"
        value={maxText}
        disabled={disabled}
        onChange={(event) => setMaxText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            apply();
          }
        }}
      />
      <select
        aria-label="Price currency"
        value={selectedCurrency}
        disabled={disabled}
        onChange={(event) => setCurrencyDraft(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id} title={option.label}>
            {compact ? option.short : option.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn btn--outline btn--sm price-filter__apply"
        onClick={apply}
        disabled={blocked || !changed}
        aria-label="Apply price range"
        title={rangeInvalid ? invalidMessage : 'Apply the price range and search again'}
      >
        Set
      </button>
      {active && (
        <button
          type="button"
          className="icon-btn icon-btn--sm price-filter__clear"
          onClick={() => onApply(undefined, undefined, selectedCurrency)}
          disabled={disabled}
          aria-label="Clear price range"
          title="Clear price range"
        >
          <X size={12} />
        </button>
      )}
      {rangeInvalid && <span className="price-filter__error">{invalidMessage}</span>}
    </div>
  );
}
