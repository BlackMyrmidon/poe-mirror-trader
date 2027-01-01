import { useEffect, useMemo, useState } from 'react';
import { Pin, X } from 'lucide-react';
import {
  COMPARE_PIN_STORAGE_KEY,
  buildCompareSnapshot,
  compareMetricRows,
  isCurrentComparePin,
  sharedAffixTexts,
  type CompareSnapshot,
} from '../../core/compare';
import { formatDerivedValue } from '../../core/equipmentFilters';
import { adaptivePrice, cx, formatAmount, shortCurrency } from '../../core/format';
import { readStored, removeStored, writeStored } from '../../lib/storage';
import { useApp } from '../../state/AppContext';
import { usePriceCheck } from '../../state/PriceCheckContext';
import { useToast } from '../../state/ToastContext';

export function ComparePanel() {
  const app = useApp();
  const pc = usePriceCheck();
  const { pushToast } = useToast();
  const [pin, setPin] = useState<CompareSnapshot | null>(() => {
    const stored = readStored<CompareSnapshot | null>(COMPARE_PIN_STORAGE_KEY, null);
    return stored && typeof stored.rawText === 'string' && (stored.game === 'poe1' || stored.game === 'poe2')
      ? stored
      : null;
  });

  useEffect(() => {
    if (pin) writeStored(COMPARE_PIN_STORAGE_KEY, pin);
    else removeStored(COMPARE_PIN_STORAGE_KEY);
  }, [pin]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== `exileTrader.v1.${COMPARE_PIN_STORAGE_KEY}`) return;
      const stored = readStored<CompareSnapshot | null>(COMPARE_PIN_STORAGE_KEY, null);
      setPin(stored && typeof stored.rawText === 'string' ? stored : null);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const parsed = pc.parsed;
  const estimate = pc.estimate;
  const activeOverview = parsed && app.overview && app.overview.game === parsed.game ? app.overview : null;
  const displayCurrency = parsed ? app.displayCurrencyFor(parsed.game) : app.displayCurrency;
  const compareCurrency =
    activeOverview?.primary ?? estimate?.displayCurrency ?? pin?.primaryCurrency ?? displayCurrency;
  const currentCurrency = activeOverview?.primary ?? estimate?.displayCurrency ?? displayCurrency;

  const isPinned = isCurrentComparePin(pin, parsed, pc.rawText);
  const metricRows = useMemo(() => compareMetricRows(pin, parsed), [pin, parsed]);
  const sharedAffixes = useMemo(() => sharedAffixTexts(pin, parsed, pc.filters), [pin, parsed, pc.filters]);
  const priceDelta =
    pin && parsed && pin.game === parsed.game && estimate?.amountPrimary != null && pin.estimatePrimary != null
      ? estimate.amountPrimary - pin.estimatePrimary
      : null;
  const pinnedPriceLabel =
    pin && pin.estimatePrimary != null
      ? (adaptivePrice(pin.estimatePrimary, displayCurrency, activeOverview)?.text ??
        `${formatAmount(pin.estimatePrimary)} ${shortCurrency(pin.primaryCurrency ?? compareCurrency)}`)
      : 'No estimate';
  const currentPriceLabel =
    estimate?.amountPrimary != null
      ? (adaptivePrice(estimate.amountPrimary, displayCurrency, activeOverview)?.text ??
        `${formatAmount(estimate.amountPrimary)} ${shortCurrency(currentCurrency)}`)
      : 'No estimate';

  if (!parsed || pc.checkingCurrency) return null;

  function togglePin() {
    if (!parsed) return;
    if (isPinned) {
      setPin(null);
      pushToast('Unpinned comparison item.', 'info', 'Compare');
      return;
    }
    setPin(
      buildCompareSnapshot(parsed, pc.rawText, {
        estimatePrimary: estimate?.amountPrimary ?? null,
        primaryCurrency: currentCurrency,
      }),
    );
    pushToast(`Pinned ${parsed.name || parsed.baseType} for comparison.`, 'info', 'Compare');
  }

  return (
    <div className="pc-compare" role="region" aria-label="Item comparison">
      <div className="pc-compare__head">
        <span className="pc-compare__title">
          <Pin size={12} /> Compare
        </span>
        <button
          type="button"
          className={cx('btn btn--sm', isPinned ? 'btn--gold' : 'btn--outline')}
          onClick={togglePin}
          aria-pressed={isPinned}
          title={
            isPinned
              ? 'Unpin comparison item'
              : pin
                ? 'Replace pinned comparison with this item'
                : 'Pin this item to compare with the next checked item'
          }
        >
          <Pin size={13} /> {isPinned ? 'Pinned' : pin ? 'Replace pin' : 'Pin current item'}
        </button>
      </div>
      {pin ? (
        pin.game !== parsed.game ? (
          <div className="pc-compare__hint">
            Pinned {pin.name} ({pin.game === 'poe1' ? 'PoE 1' : 'PoE 2'}) - check an item in the same game to compare.
          </div>
        ) : (
          <>
            <div className="pc-compare__grid">
              <div className="pc-compare__item">
                <span>Pinned</span>
                <strong>{pin.name}</strong>
                <small>{pinnedPriceLabel}</small>
              </div>
              <div className="pc-compare__item">
                <span>Current</span>
                <strong>{parsed.name || parsed.baseType}</strong>
                <small>
                  {currentPriceLabel}
                  {priceDelta != null && (
                    <em className={cx(priceDelta > 0 ? 'is-up' : priceDelta < 0 ? 'is-down' : '')}>
                      {priceDelta > 0 ? '+' : priceDelta < 0 ? '-' : ''}
                      {formatAmount(Math.abs(priceDelta))} {shortCurrency(compareCurrency)}
                    </em>
                  )}
                </small>
              </div>
            </div>
            {metricRows.length > 0 && (
              <div className="pc-compare__metrics">
                {metricRows.map((row) => (
                  <span
                    key={row.id}
                    className={cx(
                      row.delta != null && row.delta > 0
                        ? 'is-up'
                        : row.delta != null && row.delta < 0
                          ? 'is-down'
                          : '',
                    )}
                  >
                    {row.label}: {row.current != null ? formatDerivedValue(row.current) : '-'}
                    {row.delta != null && (
                      <em>
                        {row.delta > 0 ? '+' : ''}
                        {formatDerivedValue(row.delta)}
                      </em>
                    )}
                  </span>
                ))}
              </div>
            )}
            {isPinned ? (
              <div className="pc-compare__hint">Pinned item - check another item to compare.</div>
            ) : (
              <div className="pc-compare__shared" title={sharedAffixes.join(' - ')}>
                {sharedAffixes.length
                  ? `Shared affixes: ${sharedAffixes.slice(0, 3).join(', ')}${
                      sharedAffixes.length > 3 ? ` +${sharedAffixes.length - 3} more` : ''
                    }`
                  : 'No matching affixes'}
              </div>
            )}
            <button
              type="button"
              className="pc-compare__clear"
              onClick={() => setPin(null)}
              aria-label="Unpin comparison"
              title="Unpin comparison item"
            >
              <X size={12} /> Unpin
            </button>
          </>
        )
      ) : (
        <div className="pc-compare__hint">
          Pin this item, then check another to compare price, DPS/defence and shared affixes.
        </div>
      )}
    </div>
  );
}
