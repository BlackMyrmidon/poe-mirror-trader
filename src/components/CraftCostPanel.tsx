import { useEffect, useMemo, useState } from 'react';
import { Calculator, Info, Plus, Trash2 } from 'lucide-react';
import { calculateCraftCost } from '../core/craftCost';
import {
  cx,
  findExchangeById,
  formatAmount,
  normalizeCurrencyId,
  primaryToCurrency,
  shortCurrency,
} from '../core/format';
import { useApp } from '../state/AppContext';

interface MaterialRow {
  id: string;
  qty: number;
}

/**
 * Lightweight crafting cost estimator using the current league's live
 * exchange overview. All math happens in the primary currency and results are
 * shown in the user's display currency.
 */
export function CraftCostPanel() {
  const app = useApp();
  const { game, overview } = app;
  const displayCurrency = app.displayCurrencyFor(game);
  const activeOverview = overview && overview.game === game ? overview : null;
  const currencies = useMemo(
    () => [...(activeOverview?.items ?? [])].sort((a, b) => b.primaryValue - a.primaryValue),
    [activeOverview],
  );
  const defaultMaterialId = useMemo(() => {
    if (!activeOverview) return '';
    const secondary = normalizeCurrencyId(activeOverview.secondary || '');
    const match = activeOverview.items.find(
      (item) => normalizeCurrencyId(item.id) === secondary || normalizeCurrencyId(item.name) === secondary,
    );
    return match?.id ?? activeOverview.items[0]?.id ?? '';
  }, [activeOverview]);

  const [materials, setMaterials] = useState<MaterialRow[]>([{ id: '', qty: 1 }]);
  const [attemptsText, setAttemptsText] = useState('1');
  const [saleText, setSaleText] = useState('');
  const [saleCurrency, setSaleCurrency] = useState('');

  useEffect(() => {
    if (!activeOverview || !defaultMaterialId) return;
    setMaterials((prev) => prev.map((row) => (row.id ? row : { ...row, id: defaultMaterialId })));
    setSaleCurrency((prev) => prev || displayCurrency);
  }, [activeOverview, defaultMaterialId, displayCurrency]);

  const attempts = Number(attemptsText);
  const saleAmount = saleText.trim() === '' ? undefined : Number(saleText);
  const result = useMemo(
    () => calculateCraftCost(activeOverview, { materials, attempts, saleAmount, saleCurrency }),
    [activeOverview, materials, attempts, saleAmount, saleCurrency],
  );

  const showPrimary = (value: number | null): string => {
    if (value == null || !activeOverview) return '—';
    const converted = primaryToCurrency(value, displayCurrency, activeOverview);
    return converted == null ? '—' : `${formatAmount(converted)} ${shortCurrency(displayCurrency)}`;
  };

  const profitTone = result.profitPrimary == null ? '' : result.profitPrimary >= 0 ? 'is-positive' : 'is-negative';

  function updateMaterial(index: number, patch: Partial<MaterialRow>) {
    setMaterials((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function addMaterial() {
    setMaterials((prev) => [...prev, { id: defaultMaterialId, qty: 1 }]);
  }

  function removeMaterial(index: number) {
    setMaterials((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  }

  return (
    <section className="panel craft-cost-panel">
      <div className="panel__head panel__head--tight">
        <div>
          <span className="eyebrow">Live exchange rates</span>
          <h2>Crafting cost</h2>
        </div>
        <Calculator size={18} className="muted" />
      </div>
      <p className="offers-intro">
        Estimate the cost per attempt and expected profit from live exchange rates. Add your materials, expected
        attempts and the sale value.
      </p>

      {!activeOverview && (
        <div className="panel-footnote">
          <Info size={12} /> Exchange rates are still loading. Costs appear once market data is ready.
        </div>
      )}

      <div className="craft-cost-materials">
        {materials.map((row, index) => {
          const item = findExchangeById(activeOverview, row.id);
          const qty = Number.isFinite(row.qty) && row.qty > 0 ? row.qty : 0;
          const linePrimary = item ? item.primaryValue * qty : 0;
          return (
            <div className="craft-cost-row" key={index}>
              <select
                value={row.id}
                onChange={(e) => updateMaterial(index, { id: e.target.value })}
                aria-label={`Material ${index + 1}`}
                disabled={!currencies.length}
              >
                {!row.id && <option value="">Select currency</option>}
                {currencies.map((currency) => (
                  <option key={currency.id} value={currency.id}>
                    {currency.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                value={row.qty}
                onChange={(e) => updateMaterial(index, { qty: Number(e.target.value) || 0 })}
                aria-label={`Material ${index + 1} quantity`}
                title="Quantity"
              />
              <span className="craft-cost-row__cost" title={item ? `Line cost in ${displayCurrency}` : undefined}>
                {item ? showPrimary(linePrimary) : '—'}
              </span>
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => removeMaterial(index)}
                disabled={materials.length <= 1}
                title="Remove material"
                aria-label={`Remove material ${index + 1}`}
              >
                <Trash2 size={12} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="craft-cost-actions">
        <button type="button" className="btn btn--outline btn--sm" onClick={addMaterial} disabled={!currencies.length}>
          <Plus size={13} /> Add material
        </button>
      </div>

      <div className="craft-cost-inputs">
        <label className="field">
          <span>Attempts</span>
          <input
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={attemptsText}
            onChange={(e) => setAttemptsText(e.target.value)}
            aria-label="Expected attempts"
          />
        </label>
        <label className="field">
          <span>Sale value</span>
          <input
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={saleText}
            onChange={(e) => setSaleText(e.target.value)}
            placeholder="optional"
            aria-label="Sale value"
          />
        </label>
        <label className="field">
          <span>Sale currency</span>
          <select
            value={saleCurrency}
            onChange={(e) => setSaleCurrency(e.target.value)}
            aria-label="Sale currency"
            disabled={!currencies.length}
          >
            {!saleCurrency && <option value="">Select currency</option>}
            {currencies.map((currency) => (
              <option key={currency.id} value={currency.id}>
                {currency.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="craft-cost-results">
        <div className="craft-cost-result">
          <span>Cost / attempt</span>
          <strong>{showPrimary(result.costPerAttemptPrimary)}</strong>
        </div>
        <div className="craft-cost-result">
          <span>Expected total cost</span>
          <strong>{showPrimary(result.totalCostPrimary)}</strong>
        </div>
        <div className={cx('craft-cost-result', profitTone)}>
          <span>Expected profit</span>
          <strong>
            {result.profitPrimary == null
              ? '—'
              : `${result.profitPrimary >= 0 ? '+' : ''}${showPrimary(result.profitPrimary)}`}
          </strong>
        </div>
        <div className={cx('craft-cost-result', profitTone)}>
          <span>Margin</span>
          <strong>
            {result.marginPercent == null
              ? '—'
              : `${result.marginPercent >= 0 ? '+' : ''}${result.marginPercent.toFixed(1)}%`}
          </strong>
        </div>
      </div>
      <div className="panel-footnote">
        <Info size={12} /> Uses current league exchange rates; results shown in {shortCurrency(displayCurrency)}.
        Expected total = cost per attempt × attempts.
      </div>
    </section>
  );
}
