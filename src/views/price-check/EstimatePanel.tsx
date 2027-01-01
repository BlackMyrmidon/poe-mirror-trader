import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Info,
  RefreshCw,
  SearchX,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { EmptyState, Spinner } from '../../components/Feedback';
import { Sparkline } from '../../components/Sparkline';
import { GAMES } from '../../core/constants';
import {
  WHOLE_TRADE_ITEM_SOFT_LIMIT,
  bestWholeCurrencyTradeFor,
  coreCurrencyShort,
  currencyLookupLabel,
  wholeCurrencyTradeFor,
  wholeCurrencyTradeRoundedNote,
  wholeCurrencyTradeText,
} from '../../core/currency';
import {
  adaptivePrice,
  cx,
  currencyTitle,
  formatAmount,
  formatSignedPercent,
  normalizeCurrencyId,
  priceInCurrency,
  shortCurrency,
} from '../../core/format';
import type { ModImpact } from '../../core/pricing';
import type { ExchangeOverview, ParsedItem, ProfileId } from '../../core/types';
import type { usePriceCheck } from '../../state/PriceCheckContext';

function ReliabilityPill({ reliability, confidence }: { reliability: string; confidence: number }) {
  const label =
    reliability === 'high' ? 'High confidence' : reliability === 'medium' ? 'Medium confidence' : 'Low confidence';
  return (
    <span
      className={cx('reliability', `reliability--${reliability}`)}
      title={`Model-free confidence score: ${confidence}/100`}
    >
      <span className="reliability__dot" />
      {label} · {confidence}%
    </span>
  );
}

export function EstimatePanel({
  parsed,
  mismatch,
  busy,
  stage,
  error,
  estimate,
  overview,
  overviewLoading,
  overviewError,
  exchangeItem,
  checkingCurrency,
  total,
  filteredCount,
  onRetry,
  onRefreshOverview,
  onSwitchGame,
  onOpenExchange,
  onSelectProfile,
  onRefresh,
}: {
  parsed: ParsedItem | null;
  mismatch: boolean;
  busy: boolean;
  stage: string;
  error: string | null;
  estimate: ReturnType<typeof usePriceCheck>['estimate'];
  overview: ExchangeOverview | null;
  overviewLoading: boolean;
  overviewError: string | null;
  exchangeItem: ReturnType<typeof usePriceCheck>['exchangeItem'];
  checkingCurrency: boolean;
  total: number | null;
  filteredCount: number;
  onRetry: () => void;
  onRefreshOverview: () => void;
  onSwitchGame: () => void;
  onOpenExchange: () => void;
  onSelectProfile: (profile: ProfileId) => void;
  onRefresh: () => void;
}) {
  if (!parsed) {
    return (
      <div className="panel estimate-panel estimate-panel--empty">
        <EmptyState
          icon={<Activity size={26} />}
          title="Your live estimate appears here"
          description="Check a rare, unique, gem or currency item. PoE Mirror Trader builds the trade query, reads live listings, trims outliers and shows which modifiers move the price."
        />
      </div>
    );
  }

  if (mismatch) {
    return (
      <div className="panel estimate-panel">
        <div className="notice notice--warn notice--wide">
          <Info size={18} />
          <div>
            <strong>This item belongs to {GAMES[parsed.game].short}</strong>
            <p>Switch the workspace to load the right league and exchange rates.</p>
          </div>
          <button type="button" className="btn btn--gold btn--sm" onClick={onSwitchGame}>
            Switch to {GAMES[parsed.game].short}
          </button>
        </div>
      </div>
    );
  }

  if (!checkingCurrency && overviewError && !overview) {
    return (
      <div className="panel estimate-panel">
        <div className="notice notice--error notice--wide">
          <AlertTriangle size={18} />
          <div>
            <strong>Exchange rates are unavailable</strong>
            <p>{overviewError}</p>
          </div>
          <button type="button" className="btn btn--outline btn--sm" onClick={onRefreshOverview}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const stageText =
    stage === 'parsing'
      ? 'Reading the item and matching modifiers to trade stats…'
      : stage === 'searching'
        ? 'Searching the official trade market…'
        : stage === 'fetching'
          ? 'Fetching and pricing live listings…'
          : 'Loading live exchange rates…';

  if (busy && parsed.game === overview?.game) {
    return (
      <div className="panel estimate-panel estimate-panel--loading">
        <div className="estimate-loading">
          <Spinner size={22} />
          <div>
            <div className="estimate-loading__title">{stageText}</div>
            <div className="estimate-loading__sub">
              {stage === 'parsing'
                ? 'The trade stat table is downloaded once per game and cached for the session.'
                : 'One request to search, one to fetch prices. Rate limits are tracked for you.'}
            </div>
          </div>
        </div>
        <div className="skeleton skeleton--hero" />
        <div className="skeleton-row">
          <div className="skeleton skeleton--pill" />
          <div className="skeleton skeleton--pill" />
          <div className="skeleton skeleton--pill" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel estimate-panel">
        <div className="notice notice--error notice--wide">
          <AlertTriangle size={18} />
          <div>
            <strong>Could not finish the price check</strong>
            <p>{error}</p>
            <p className="notice__hint">
              Trade limits reset automatically — usually within a minute, or a few minutes after a burst of checks. If
              the trade site shows a bot check, open pathofexile.com/trade in your browser, complete it, then retry.
            </p>
          </div>
          <button type="button" className="btn btn--gold btn--sm" onClick={onRetry}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (checkingCurrency) {
    if (!estimate || !exchangeItem || !overview) {
      if (overviewLoading) {
        return (
          <div className="panel estimate-panel estimate-panel--loading">
            <div className="estimate-loading">
              <Spinner size={22} />
              <div>
                <div className="estimate-loading__title">Loading live Currency Exchange rates…</div>
                <div className="estimate-loading__sub">
                  Currency items are priced from the exchange instead of trade listings.
                </div>
              </div>
            </div>
            <div className="skeleton skeleton--hero" />
          </div>
        );
      }
      return (
        <div className="panel estimate-panel">
          <EmptyState
            icon={<SearchX size={24} />}
            title="Not on the Currency Exchange"
            description={
              <>
                <strong>{parsed.baseType}</strong> is a currency item, but no live exchange rate was found for it in{' '}
                {overviewError ? 'the loaded league' : 'this league'}. Use Market to search listings for it.
              </>
            }
          >
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={onRefreshOverview}
              disabled={overviewLoading}
            >
              <RefreshCw size={14} /> Refresh rates
            </button>
          </EmptyState>
        </div>
      );
    }

    const qty = parsed.stackSize?.current ?? 1;
    const change = estimate.changePercent ?? 0;
    const primary = overview.primary;
    const ownId = normalizeCurrencyId(exchangeItem.id);
    const trade = bestWholeCurrencyTradeFor(exchangeItem.primaryValue, exchangeItem.id, overview);
    const itemName = currencyTitle(parsed.baseType);
    const lookupShort = coreCurrencyShort(exchangeItem.id);
    const lookupLabel = currencyLookupLabel(exchangeItem.id, exchangeItem.name);
    const mainText = trade ? wholeCurrencyTradeText(trade, lookupLabel) : null;
    const conversions: string[] = [];
    const seenConversions = new Set<string>();
    for (const key of [primary, overview.secondary, 'chaos', 'exalted', 'divine'].filter(
      (v, i, arr) => v && arr.indexOf(v) === i,
    )) {
      if (normalizeCurrencyId(key) === ownId) continue;
      const lineTrade = wholeCurrencyTradeFor(exchangeItem.primaryValue, key, overview);
      if (!lineTrade || lineTrade.getAmount > WHOLE_TRADE_ITEM_SOFT_LIMIT) continue;
      const line = wholeCurrencyTradeText(lineTrade, lookupLabel);
      if (line === mainText || seenConversions.has(line)) continue;
      seenConversions.add(line);
      conversions.push(line);
    }
    return (
      <div className="panel estimate-panel estimate-panel--exchange">
        <div className="estimate-top">
          <div>
            <span className="eyebrow">
              <Sparkles size={12} /> Currency Exchange rate
            </span>
            <div className="estimate-main estimate-main--trade">
              {trade ? (
                <>
                  <span className="estimate-main__value">
                    {trade.getAmount}
                    {lookupShort ? ` ${lookupShort}` : ''}
                  </span>
                  <span className="estimate-main__cur">
                    {lookupShort ? '' : `× ${itemName} `}
                    {trade.approximate ? '≈' : '='} {trade.payAmount} {shortCurrency(trade.payCurrency)}
                  </span>
                </>
              ) : (
                <>
                  <span className="estimate-main__value">{formatAmount(estimate.amountDisplay ?? 0)}</span>
                  <span className="estimate-main__cur">{shortCurrency(estimate.displayCurrency)}</span>
                </>
              )}
            </div>
            <div className="estimate-sub">
              {trade
                ? `${trade.approximate ? wholeCurrencyTradeRoundedNote(trade) : 'Whole-number transaction'} · live Currency Exchange rate${
                    qty > 1 ? ` · stack ${qty}` : ''
                  }`
                : `≈ ${formatAmount(estimate.amountPrimary)} ${shortCurrency(primary)}`}
            </div>
          </div>
          <div className="estimate-side">
            <ReliabilityPill reliability={estimate.reliability} confidence={estimate.confidence} />
            <div className="estimate-change">
              <span className={cx('trend', change >= 0 ? 'trend--up' : 'trend--down')}>
                {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {formatSignedPercent(change)} · 7d
              </span>
            </div>
          </div>
        </div>

        <div className="exchange-estimate-grid">
          <div className="exchange-chart">
            <div className="exchange-chart__head">
              <span>7-day trend</span>
              <span className="muted">{exchangeItem.category ?? 'Currency'}</span>
            </div>
            <Sparkline data={estimate.sparkline ?? []} width={220} height={52} />
          </div>
          <div className="exchange-conversions">
            {conversions.slice(0, 4).map((line) => (
              <span key={line}>{line}</span>
            ))}
          </div>
          <div className="estimate-actions">
            <button type="button" className="btn btn--gold" onClick={onOpenExchange}>
              Open in Exchange <ArrowUpRight size={14} />
            </button>
            <button type="button" className="btn btn--outline" onClick={onRefresh}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>
        <p className="estimate-note">{estimate.note}</p>
      </div>
    );
  }

  if (!estimate) {
    if (stage === 'done' && total === 0) {
      return (
        <div className="panel estimate-panel">
          <EmptyState
            icon={<SearchX size={26} />}
            title="No listings matched this search"
            description={
              <>
                {filteredCount > 0
                  ? 'The enabled modifiers are too strict for the current league. Try the Broad profile or uncheck a few modifiers.'
                  : 'Try a broader base type or switch the profile to Quick Price.'}
              </>
            }
          >
            <button type="button" className="btn btn--gold btn--sm" onClick={() => onSelectProfile('broad')}>
              Try Broad profile
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => onSelectProfile('quick')}>
              Reset to Quick Price
            </button>
          </EmptyState>
        </div>
      );
    }
    return (
      <div className="panel estimate-panel">
        <EmptyState
          icon={<Activity size={26} />}
          title="Waiting for live listings"
          description="Results will appear here as soon as the trade search returns."
        />
      </div>
    );
  }

  const cur = estimate.displayCurrency;
  const primary = overview?.primary ?? cur;
  // Step down to a readable currency for small amounts (div -> chaos -> exalted -> regal -> transmute).
  const adaptive = adaptivePrice(estimate.amountPrimary, cur, overview);
  const shownCurrency = adaptive?.currency ?? cur;
  const amount = adaptive?.amount ?? estimate.amountDisplay ?? 0;
  const low =
    (overview ? priceInCurrency(estimate.lowPrimary, shownCurrency, overview)?.amount : null) ??
    estimate.lowDisplay ??
    0;
  const high =
    (overview ? priceInCurrency(estimate.highPrimary, shownCurrency, overview)?.amount : null) ??
    estimate.highDisplay ??
    0;
  const markerPos = high > low ? Math.min(100, Math.max(0, ((amount - low) / (high - low)) * 100)) : 50;
  const showConverted = normalizeCurrencyId(shownCurrency) !== normalizeCurrencyId(primary);
  const impacts = estimate.modImpacts ?? [];

  return (
    <div className="panel estimate-panel">
      <div className="estimate-top">
        <div>
          <span className="eyebrow">
            <Activity size={12} /> Live market estimate
          </span>
          <div className="estimate-main">
            <span className="estimate-main__value">{formatAmount(amount)}</span>
            <span className="estimate-main__cur">{shortCurrency(shownCurrency)}</span>
          </div>
          <div className="estimate-sub">
            {showConverted && (
              <>
                ≈ {formatAmount(estimate.amountPrimary)} {shortCurrency(primary)} ·{' '}
              </>
            )}
            median of {estimate.usedSampleSize} of {estimate.sampleSize} live listings
          </div>
        </div>
        <div className="estimate-side">
          <ReliabilityPill reliability={estimate.reliability} confidence={estimate.confidence} />
          <div className="estimate-updated">
            <span className={cx('status-dot', 'online')} /> Live listing data
          </div>
        </div>
      </div>

      <div className="estimate-range">
        <div className="estimate-range__labels">
          <span>
            <em>Low</em> {formatAmount(low)} {shortCurrency(shownCurrency)}
          </span>
          <span className="estimate-range__tip">Typical range (20th–80th percentile)</span>
          <span>
            <em>High</em> {formatAmount(high)} {shortCurrency(shownCurrency)}
          </span>
        </div>
        <div className="range-track" aria-hidden="true">
          <div className="range-track__fill" />
          <div className="range-track__marker" style={{ left: `${markerPos}%` }} />
        </div>
      </div>

      {impacts.length > 0 ? (
        <div className="impact-block">
          <div className="impact-block__head">
            <span className="impact-block__title">What moves the price</span>
            <span className="hint">Observed across current listings · factor vs. listings without the mod</span>
          </div>
          <div className="impact-grid">
            {impacts.map((impact) => (
              <ImpactRow key={impact.text} impact={impact} />
            ))}
          </div>
        </div>
      ) : (
        <div className="impact-empty">
          <Info size={13} /> Not enough listings with and without the selected modifiers to isolate modifier impact yet.
        </div>
      )}
      <p className="estimate-note">{estimate.note}</p>
    </div>
  );
}

function ImpactRow({ impact }: { impact: ModImpact }) {
  const up = impact.factor >= 1;
  const magnitude = Math.min(50, Math.abs(Math.log2(impact.factor)) * 26);
  const label = `${impact.text} — ×${impact.factor.toFixed(2)} (${impact.withCount} with, ${impact.withoutCount} without, ${impact.confidence} confidence)`;
  return (
    <div className="impact-row" title={label}>
      <div className="impact-row__label">{impact.text}</div>
      <div className="impact-row__bar">
        <span className="impact-row__baseline" />
        <span
          className={cx('impact-row__fill', up ? 'is-up' : 'is-down')}
          style={up ? { left: '50%', width: `${magnitude}%` } : { right: '50%', width: `${magnitude}%` }}
        />
      </div>
      <div className={cx('impact-row__factor', up ? 'is-up' : 'is-down')}>
        ×{impact.factor >= 10 ? impact.factor.toFixed(0) : impact.factor.toFixed(2)}
      </div>
    </div>
  );
}
