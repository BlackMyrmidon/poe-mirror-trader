import { BellRing, Square, Trash2 } from 'lucide-react';
import { convertToPrimary, cx, formatAmount, primaryToCurrency } from '../../core/format';
import type { PricedListing } from '../../core/pricing';
import { useApp } from '../../state/AppContext';
import { EmptyState } from '../Feedback';
import { ListingCard } from '../ListingCard';
import type { WatchHit, WatchUi } from './types';

export function OverlayAlertsPane({
  watches,
  watchMessage,
  hits,
  onStopWatch,
  onGoToPrice,
  onWhisper,
  onClearAlerts,
}: {
  watches: WatchUi[];
  watchMessage: string;
  hits: WatchHit[];
  onStopWatch: (id: string) => void;
  onGoToPrice: () => void;
  onWhisper: (listing: PricedListing) => void;
  onClearAlerts: () => void;
}) {
  const app = useApp();
  const hasActiveWatches = watches.some((watch) => !watch.error);
  const canClear = hits.length > 0 || watches.some((watch) => Boolean(watch.error));
  return (
    <div className="hud-pane">
      {canClear && (
        <div className="hud-alerts-toolbar">
          <span className="hud-alerts-toolbar__summary">
            {hits.length > 0 ? `${hits.length} alert${hits.length === 1 ? '' : 's'}` : 'Stopped watches'}
          </span>
          <button
            type="button"
            className="btn btn--ghost btn--sm hud-alerts-toolbar__clear"
            onClick={onClearAlerts}
            title="Clear alert listings and stopped watches"
          >
            <Trash2 size={12} /> Clear alerts
          </button>
        </div>
      )}
      {watches.length === 0 ? (
        <EmptyState
          className="empty-state--compact"
          icon={<BellRing size={24} />}
          title="No live watch on the overlay yet"
          description={
            <>
              Check an item on the <strong>Price</strong> tab and press <strong>Watch</strong>. PoE Mirror Trader
              re-checks the search every 15 seconds and alerts you here when a new listing appears.
            </>
          }
        >
          <button type="button" className="btn btn--gold btn--sm" onClick={onGoToPrice}>
            Go to Price
          </button>
        </EmptyState>
      ) : (
        <>
          <div className="hud-watch-list">
            {watches.map((watch) => (
              <div className={cx('hud-watch', !watch.error && 'is-active')} key={watch.id}>
                <div className="hud-watch__body">
                  <div className="hud-watch__title">
                    {!watch.error && <span className="live-dot" />}
                    {watch.label} <span className="muted">· {watch.league}</span>
                  </div>
                  <div className="hud-watch__meta">
                    {formatAmount(watch.total)} matches · {watch.hits} new
                    {watch.error && watch.error !== 'Stopped' ? ` · ${watch.error}` : ''}
                  </div>
                </div>
                {!watch.error ? (
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    onClick={() => onStopWatch(watch.id)}
                    title="Stop watching"
                  >
                    <Square size={12} />
                  </button>
                ) : (
                  <span className="mini-badge">stopped</span>
                )}
              </div>
            ))}
          </div>
          {watchMessage && <div className="hud-muted">{watchMessage}</div>}
          {hits.length === 0 ? (
            hasActiveWatches ? (
              <div className="hud-waiting">
                <span className="live-dot" /> Waiting for a new listing… You can keep playing; a chime will play when
                one arrives.
              </div>
            ) : (
              <div className="hud-waiting">
                No active watches. Start a new one from the <strong>Price</strong> tab.
              </div>
            )
          ) : (
            <div className="hud-listings">
              {hits.map((hit) => {
                const ov =
                  app.overview && app.overview.game === hit.game && app.overview.league === hit.league
                    ? app.overview
                    : null;
                const dc = app.displayCurrencyFor(hit.game);
                const primary =
                  ov && hit.listing.price
                    ? convertToPrimary(hit.listing.price.amount, hit.listing.price.currency, ov)
                    : null;
                const pricedHit: PricedListing = {
                  ...hit.listing,
                  primaryValue: primary,
                  displayValue: primary != null && ov ? primaryToCurrency(primary, dc, ov) : null,
                };
                return (
                  <div className="hud-hit" key={hit.key}>
                    <div className="hud-hit__meta">
                      <span className="chip chip--new">NEW</span> {hit.league} ·{' '}
                      {new Date(hit.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <ListingCard
                      listing={pricedHit}
                      displayCurrency={dc}
                      overview={ov}
                      sellerCategory={hit.sellerCategory}
                      sellerRarity={hit.sellerRarity}
                      compact
                      isNew
                      onWhisper={onWhisper}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
