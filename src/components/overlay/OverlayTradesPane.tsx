import { CheckCircle2, Clock3, HandCoins, Home, MonitorUp, UserPlus } from 'lucide-react';
import { convertToPrimary, cx, formatAmount, primaryToCurrency, shortCurrency } from '../../core/format';
import { offerStatusLabel } from '../../core/tradeActions';
import type { TradeOffer } from '../../core/types';
import { desktop } from '../../lib/desktop';
import { useApp } from '../../state/AppContext';
import { EmptyState } from '../Feedback';
import type { OfferAction } from './types';

export function OverlayTradesPane({
  offers,
  onOfferAction,
}: {
  offers: TradeOffer[];
  onOfferAction: (offer: TradeOffer, action: OfferAction) => void;
}) {
  const app = useApp();
  const bridge = desktop();
  const displayCurrency = app.displayCurrency;
  return (
    <div className="hud-pane">
      {offers.length === 0 ? (
        <EmptyState
          className="empty-state--compact"
          icon={<HandCoins size={24} />}
          title="No active trade whispers"
          description="Incoming buyer whispers and whispers you send from listings appear here. Invite, trade and mark sold without leaving the overlay."
        />
      ) : (
        <div className="hud-trade-list">
          {offers.map((offer) => {
            const ov = app.overview && app.overview.game === offer.game ? app.overview : null;
            const dc =
              offer.game === 'poe1' || offer.game === 'poe2' ? app.displayCurrencyFor(offer.game) : displayCurrency;
            const primary = ov ? convertToPrimary(offer.priceAmount, offer.priceCurrency, ov) : null;
            const disp = primary != null && ov ? primaryToCurrency(primary, dc, ov) : null;
            return (
              <div className="hud-trade" key={offer.id}>
                <div className="hud-trade__head">
                  <span className={cx('status-pill', `status-pill--${offer.status}`)}>{offerStatusLabel(offer)}</span>
                  <strong>{offer.buyer}</strong>
                  <span className="hud-trade__price">
                    {disp != null
                      ? `${formatAmount(disp)} ${shortCurrency(dc)}`
                      : `${formatAmount(offer.priceAmount)} ${shortCurrency(offer.priceCurrency)}`}
                  </span>
                </div>
                <div className="hud-trade__item">{offer.item}</div>
                <div className="hud-trade__actions">
                  {offer.status === 'new' && (
                    <button
                      type="button"
                      className="btn btn--gold btn--sm"
                      onClick={() => onOfferAction(offer, 'invite')}
                    >
                      <UserPlus size={13} /> Invite
                    </button>
                  )}
                  {(offer.status === 'new' || offer.status === 'invited') && (
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => onOfferAction(offer, 'hideout')}
                    >
                      <Home size={13} /> Hideout
                    </button>
                  )}
                  {offer.status === 'invited' && (
                    <button
                      type="button"
                      className="btn btn--gold btn--sm"
                      onClick={() => onOfferAction(offer, 'trade')}
                    >
                      <HandCoins size={13} /> Trade
                    </button>
                  )}
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => onOfferAction(offer, 'sold')}>
                    <CheckCircle2 size={13} /> {offer.direction === 'in' ? 'Sold' : 'Bought'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm btn--danger-text"
                    onClick={() => onOfferAction(offer, 'decline')}
                  >
                    Decline
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="hud-footnote">
        <span>
          <Clock3 size={12} /> Whispers are captured automatically from Client.txt in the desktop app and stored
          locally.
        </span>
        {bridge && (
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => void bridge.toggleTradeOverlay()}
            title="Show or hide the separate movable trade requests overlay"
          >
            <MonitorUp size={12} /> Trade overlay
          </button>
        )}
      </div>
    </div>
  );
}
