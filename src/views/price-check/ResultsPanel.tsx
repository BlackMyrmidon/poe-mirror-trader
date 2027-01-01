import {
  AlertTriangle,
  ArrowUpRight,
  Copy,
  ExternalLink,
  RefreshCw,
  SearchX,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { EmptyState, RateLimitBadge } from '../../components/Feedback';
import { ListingCard } from '../../components/ListingCard';
import { bestWholeCurrencyTradeFor, currencyLookupLabel, wholeCurrencyTradeText } from '../../core/currency';
import { cx, currencyTitle, formatAmount, formatSignedPercent, shortCurrency } from '../../core/format';
import { tradeCategoryOption, tradeRarityOption } from '../../core/tradeCategory';
import type { ExchangeOverview, ParsedItem } from '../../core/types';
import type { usePriceCheck } from '../../state/PriceCheckContext';

export function ResultsPanel({
  parsed,
  listings,
  total,
  tradeUrl,
  displayCurrency,
  overview,
  busy,
  stage,
  error,
  rateLimit,
  isDirty,
  hasMore,
  checkingCurrency,
  exchangeItem,
  estimate,
  compact,
  onWhisper,
  onLoadMore,
  onOpenExchange,
  onBroad,
  onRetry,
  onCopyLink,
}: {
  parsed: ParsedItem | null;
  listings: ReturnType<typeof usePriceCheck>['priced'];
  total: number | null;
  tradeUrl: string | null;
  displayCurrency: string;
  overview: ExchangeOverview | null;
  busy: boolean;
  stage: string;
  error: string | null;
  rateLimit: ReturnType<typeof usePriceCheck>['rateLimit'];
  isDirty: boolean;
  hasMore: boolean;
  checkingCurrency: boolean;
  exchangeItem: ReturnType<typeof usePriceCheck>['exchangeItem'];
  estimate: ReturnType<typeof usePriceCheck>['estimate'];
  compact: boolean;
  onWhisper: (listing: Parameters<typeof ListingCard>[0]['listing']) => void;
  onLoadMore: () => void;
  onOpenExchange: () => void;
  onBroad: () => void;
  onRetry: () => void;
  onCopyLink: (url: string) => void;
}) {
  if (checkingCurrency) {
    const change = estimate?.changePercent ?? 0;
    const trade =
      overview && exchangeItem ? bestWholeCurrencyTradeFor(exchangeItem.primaryValue, exchangeItem.id, overview) : null;
    return (
      <section className="panel results-panel">
        <div className="panel__head">
          <div>
            <span className="eyebrow">Currency Exchange</span>
            <h2>{exchangeItem ? currencyTitle(exchangeItem.name) : 'Currency item'}</h2>
          </div>
          {exchangeItem && (
            <span className={cx('trend', change >= 0 ? 'trend--up' : 'trend--down')}>
              {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {formatSignedPercent(change)} · 7d
            </span>
          )}
        </div>
        <div className="currency-quick">
          <p>
            Currency items are priced from the live Currency Exchange. Open the Exchange view to compare bulk offers,
            convert amounts and browse 7-day trends for every currency in the league.
          </p>
          {overview && exchangeItem && (
            <div className="currency-quick__rows">
              <div>
                <span>Whole-number trade</span>
                <strong>
                  {trade
                    ? wholeCurrencyTradeText(trade, currencyLookupLabel(exchangeItem.id, exchangeItem.name))
                    : `${formatAmount(exchangeItem.primaryValue)} ${shortCurrency(overview.primary)}`}
                </strong>
              </div>
              <div>
                <span>Traded volume (24h, {shortCurrency(overview.primary)})</span>
                <strong>{formatAmount(exchangeItem.volumePrimaryValue)}</strong>
              </div>
              <div>
                <span>Most traded pair</span>
                <strong>
                  {exchangeItem.maxVolumeCurrency
                    ? `${shortCurrency(exchangeItem.maxVolumeCurrency)}${exchangeItem.maxVolumeRate != null ? ` · ${formatAmount(exchangeItem.maxVolumeRate)}` : ''}`
                    : '—'}
                </strong>
              </div>
            </div>
          )}
          <div className="currency-quick__actions">
            <button type="button" className="btn btn--gold" onClick={onOpenExchange}>
              Open in Exchange <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel results-panel">
      <div className="panel__head results-head">
        <div>
          <span className="eyebrow">Live listings</span>
          <h2>
            {total != null ? `${formatAmount(total)} match${total === 1 ? '' : 'es'}` : 'Market results'}
            {listings.length > 0 && total != null && listings.length < total && (
              <span className="results-head__shown"> · showing {listings.length}</span>
            )}
          </h2>
        </div>
        <div className="results-head__right">
          <RateLimitBadge info={rateLimit} />
          {tradeUrl && (
            <>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onCopyLink(tradeUrl!)}
                title="Copy trade site link"
              >
                <Copy size={13} /> Copy link
              </button>
              <a
                className="btn btn--outline btn--sm trade-link-btn"
                href={tradeUrl}
                target="_blank"
                rel="noreferrer noopener"
                title={`Open this exact search on the ${parsed?.game === 'poe2' ? 'PoE 2' : 'PoE 1'} trade site`}
              >
                <ExternalLink size={14} /> Open on {parsed?.game === 'poe2' ? 'PoE 2' : 'PoE 1'} trade site
              </a>
            </>
          )}
        </div>
      </div>

      {busy && listings.length === 0 && (
        <div className="listing-skeletons" aria-label="Loading listings">
          {[0, 1, 2, 3].map((i) => (
            <div className="skeleton skeleton--listing" key={i} />
          ))}
        </div>
      )}

      {!busy && listings.length === 0 && stage === 'error' && (
        <EmptyState
          icon={<AlertTriangle size={24} />}
          title="Results unavailable"
          description={error ?? 'The trade search failed.'}
        >
          <button type="button" className="btn btn--gold btn--sm" onClick={onRetry}>
            <RefreshCw size={14} /> Retry
          </button>
        </EmptyState>
      )}

      {!busy && listings.length === 0 && stage === 'done' && !error && (
        <EmptyState
          icon={<SearchX size={24} />}
          title={total === 0 ? 'No listings matched' : 'No priced listings returned'}
          description={
            total === 0
              ? 'Loosen the filters or switch to the Broad profile to see comparable items.'
              : 'Listings came back without usable prices. Refresh or open the search on the trade site.'
          }
        >
          {tradeUrl ? (
            <a
              className="btn btn--outline btn--sm trade-link-btn"
              href={tradeUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              <ExternalLink size={14} /> Open on {parsed?.game === 'poe2' ? 'PoE 2' : 'PoE 1'} trade site
            </a>
          ) : (
            <button type="button" className="btn btn--outline btn--sm" onClick={onBroad}>
              Try Broad profile
            </button>
          )}
        </EmptyState>
      )}

      {listings.length > 0 && (
        <>
          <div className="listing-summary">
            <span>Lowest price first</span>
            {isDirty && <span className="unsaved-dot">filters changed — search again to update</span>}
            {parsed?.category === 'gem' && <span className="mini-badge">gem level {parsed.gemLevel ?? '?'}</span>}
          </div>
          <div className={cx('listing-list', compact && 'listing-list--compact')}>
            {listings.map((listing, index) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                displayCurrency={displayCurrency}
                overview={overview}
                onWhisper={onWhisper}
                sellerCategory={parsed ? tradeCategoryOption(parsed) : null}
                sellerRarity={parsed ? tradeRarityOption(parsed) : null}
                compact={compact}
                rank={index + 1}
              />
            ))}
          </div>
          {hasMore && (
            <div className="listing-more">
              <button type="button" className="btn btn--outline btn--sm" onClick={onLoadMore}>
                Load more listings
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
