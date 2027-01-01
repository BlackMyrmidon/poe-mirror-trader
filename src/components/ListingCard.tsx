import { useState } from 'react';
import { ChevronDown, Clock3, Copy, ExternalLink, Home, MessageSquareText, Sparkles } from 'lucide-react';
import { tradeSellerUrl } from '../core/constants';
import type { PricedListing } from '../core/pricing';
import {
  adaptivePrice,
  cx,
  formatAmount,
  formatPrice,
  normalizeCurrencyId,
  relativeTime,
  shortCurrency,
} from '../core/format';
import type { ExchangeOverview } from '../core/types';
import { useToast } from '../state/ToastContext';
import { useTradeAuth } from '../state/TradeAuthContext';
import { ItemTooltip, tooltipFromTrade } from './ItemTooltip';

interface ListingCardProps {
  listing: PricedListing;
  displayCurrency: string;
  overview: ExchangeOverview | null;
  onWhisper: (listing: PricedListing) => void;
  /** Trade-site category/rarity filters used to narrow the Instant Buyout Seller link. */
  sellerCategory?: string | null;
  sellerRarity?: string | null;
  compact?: boolean;
  isNew?: boolean;
  rank?: number;
  /** Highlighted via keyboard navigation in the overlay. */
  hotkeyActive?: boolean;
}

export function ListingCard({
  listing,
  displayCurrency,
  overview,
  onWhisper,
  sellerCategory,
  sellerRarity,
  compact = false,
  isNew = false,
  rank,
  hotkeyActive = false,
}: ListingCardProps) {
  const { pushToast } = useToast();
  const { tradeAuth, travelToHideout: requestTravel } = useTradeAuth();
  const [expanded, setExpanded] = useState(false);
  const [traveling, setTraveling] = useState(false);
  const [travelNotice, setTravelNotice] = useState<'sent' | 'in-demand' | null>(null);
  const [travelUnavailable, setTravelUnavailable] = useState(false);
  const item = listing.item;
  const title = item.name || item.typeLine;
  const showSubtitle = Boolean(item.name && item.typeLine && item.name !== item.typeLine);
  const mods = [...item.explicitMods, ...item.implicitMods].slice(0, compact ? 1 : 2);
  // Adaptive denomination: e.g. PoE 2 prices below 1 div show in chaos,
  // below 1 chaos in exalted, below 1 exalted in regal, then transmute.
  const adaptive = listing.primaryValue != null ? adaptivePrice(listing.primaryValue, displayCurrency, overview) : null;
  const shown =
    adaptive ??
    (listing.displayValue != null
      ? {
          amount: listing.displayValue,
          currency: displayCurrency,
          text: `${formatAmount(listing.displayValue)} ${shortCurrency(displayCurrency)}`,
        }
      : null);
  const shownCurrency = shown?.currency ?? displayCurrency;
  const primaryCurrency = overview?.primary;
  const showConverted =
    listing.primaryValue != null &&
    primaryCurrency &&
    normalizeCurrencyId(shownCurrency) !== normalizeCurrencyId(primaryCurrency);
  const rawCurrency = listing.price?.currency;
  const rawDiffersFromDisplay = Boolean(
    rawCurrency && normalizeCurrencyId(rawCurrency) !== normalizeCurrencyId(shownCurrency),
  );
  const statusClass =
    listing.account.status === 'online' ? 'online' : listing.account.status === 'afk' ? 'afk' : 'offline';
  // Instant Buyout listings are bought at the seller's hideout merchant rather
  // than whispered; link to the seller's trade page where "Travel to Hideout" lives.
  const sellerUrl =
    listing.instant && overview
      ? tradeSellerUrl(overview.game, overview.league, listing.account.name, sellerCategory, sellerRarity)
      : null;
  const instantTitle = listing.instant
    ? `Instant Buyout${listing.fee != null ? ` · gold fee ${listing.fee.toLocaleString('en-US')}` : ''} — buy at the seller's hideout`
    : undefined;
  const canTravel = Boolean(
    listing.instant && tradeAuth.loggedIn && listing.hideoutReady && overview && !travelUnavailable,
  );

  async function travelToHideout() {
    if (!overview || !canTravel || traveling) return;
    setTraveling(true);
    try {
      const res = await requestTravel(overview.game, listing.id);
      if (res.status === 'success') {
        setTravelNotice('sent');
        pushToast(res.message ?? 'Travelling to the seller hideout — check your game.', 'success', 'Travel to Hideout');
      } else if (res.status === 'in-demand') {
        setTravelNotice('in-demand');
        pushToast(res.message ?? 'Item is in demand. Click Travel anyway to continue.', 'warning', 'In demand');
      } else {
        setTravelNotice(null);
        if (res.status === 'no-token' || res.status === 'not-signed-in') setTravelUnavailable(true);
        pushToast(res.message ?? 'Could not travel to the seller hideout.', 'error', 'Travel to Hideout failed');
      }
    } finally {
      setTraveling(false);
    }
  }

  return (
    <div
      className={cx('listing-wrap', isNew && 'is-new', hotkeyActive && 'is-hotkey')}
      tabIndex={0}
      aria-label={`${title}, ${listing.price ? formatPrice(listing.price.amount, listing.price.currency) : 'no price'}`}
    >
      <div className={cx('listing-card', compact && 'listing-card--compact')}>
        {rank != null && <div className="listing-card__rank">{rank}</div>}
        <div className="listing-card__price">
          {listing.price ? (
            shown ? (
              <>
                <div className="listing-card__amount">
                  {formatAmount(shown.amount)}
                  <span>{shortCurrency(shown.currency)}</span>
                </div>
                {showConverted ? (
                  <div className="listing-card__subprice">
                    ≈ {formatAmount(listing.primaryValue)} {shortCurrency(primaryCurrency)}
                  </div>
                ) : rawDiffersFromDisplay ? (
                  <div className="listing-card__subprice">
                    listed at {formatPrice(listing.price.amount, listing.price.currency)}
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <div className="listing-card__amount">
                  {formatAmount(listing.price.amount)}
                  <span>{shortCurrency(listing.price.currency)}</span>
                </div>
                <div className="listing-card__subprice">converting…</div>
              </>
            )
          ) : (
            <div className="listing-card__amount listing-card__amount--none">No price</div>
          )}
          {listing.indexed && (
            <div
              className="listing-card__age"
              title={`Listed ${new Date(listing.indexed).toLocaleString([], {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}`}
            >
              <Clock3 size={11} /> {relativeTime(listing.indexed)}
            </div>
          )}
        </div>

        <div className="listing-card__item">
          <div className={cx('listing-card__icon', `rarity-bg-${item.rarity.toLowerCase()}`)}>
            {item.icon ? <img src={item.icon} alt="" loading="lazy" draggable={false} /> : null}
          </div>
          <div className="listing-card__body">
            <div className={cx('listing-card__title', `rarity-text-${item.rarity.toLowerCase()}`)}>
              {title}
              {isNew && (
                <span className="chip chip--new">
                  <Sparkles size={11} /> new
                </span>
              )}
            </div>
            {showSubtitle && <div className="listing-card__subtitle">{item.typeLine}</div>}
            <div className="listing-card__badges">
              {listing.instant && (
                <span className="mini-badge mini-badge--instant" title={instantTitle}>
                  instant{listing.fee != null ? ` · ${listing.fee.toLocaleString('en-US')}g` : ''}
                </span>
              )}
              {item.corrupted && <span className="mini-badge mini-badge--danger">corrupted</span>}
              {item.ilvl != null && <span className="mini-badge">ilvl {item.ilvl}</span>}
              {item.stackSize != null && item.stackSize > 1 && <span className="mini-badge">×{item.stackSize}</span>}
              {item.identified === false && <span className="mini-badge">unidentified</span>}
            </div>
            {!compact && mods.length > 0 && (
              <div className="listing-card__mods">
                {mods.map((m, i) => (
                  <div key={i}>{m}</div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="listing-card__side">
          <div
            className="listing-card__seller"
            title={listing.instant ? `${listing.account.name} · instant buyout` : listing.account.name}
          >
            {listing.instant ? (
              <span className="status-dot instant" title={instantTitle} />
            ) : (
              <span className={cx('status-dot', statusClass)} />
            )}
            <span className="listing-card__ign">{listing.account.ign || listing.account.name}</span>
          </div>
          <div className="listing-card__actions">
            {listing.instant ? (
              canTravel ? (
                <>
                  <button
                    type="button"
                    className="btn btn--gold btn--sm"
                    onClick={() => void travelToHideout()}
                    disabled={traveling || travelNotice === 'sent'}
                    title={
                      travelNotice === 'in-demand'
                        ? 'Confirm: travel to the seller hideout anyway'
                        : travelNotice === 'sent'
                          ? 'Travel request sent — check your game'
                          : 'Travel to the seller hideout (Instant Buyout)'
                    }
                  >
                    <Home size={13} />{' '}
                    {traveling
                      ? 'Travelling…'
                      : travelNotice === 'in-demand'
                        ? 'Travel anyway'
                        : travelNotice === 'sent'
                          ? 'Sent'
                          : 'Travel'}
                  </button>
                  {sellerUrl && (
                    <a
                      className="icon-btn icon-btn--sm listing-card__seller-link"
                      href={sellerUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      title="Open this seller's listings in the same item category and rarity on the official trade site"
                    >
                      <ExternalLink size={13} />
                    </a>
                  )}
                </>
              ) : sellerUrl ? (
                <a
                  className="btn btn--gold btn--sm listing-card__seller-link"
                  href={sellerUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  title={
                    tradeAuth.loggedIn
                      ? "Search again while signed in to enable direct Travel to Hideout - this opens the seller's listings in this item category and rarity on the official trade site"
                      : "Open this seller's listings in the same item category and rarity on the official trade site - use Travel to Hideout there for instant buyout"
                  }
                >
                  <ExternalLink size={13} /> Seller
                </a>
              ) : (
                <button type="button" className="btn btn--gold btn--sm" disabled title="Waiting for league data">
                  <ExternalLink size={13} /> Seller
                </button>
              )
            ) : (
              <button
                type="button"
                className="btn btn--gold btn--sm"
                onClick={() => onWhisper(listing)}
                title="Copy or send the trade whisper"
              >
                <MessageSquareText size={13} /> Whisper
              </button>
            )}
            <button
              type="button"
              className="icon-btn icon-btn--sm"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? 'Hide item details' : 'Show item details'}
              aria-expanded={expanded}
            >
              <ChevronDown size={15} className={cx('chevron', expanded && 'is-open')} />
            </button>
          </div>
        </div>
      </div>

      <div className="listing-hover-tip" aria-hidden="true">
        <ItemTooltip data={tooltipFromTrade(item)} />
      </div>

      {expanded && (
        <div className="listing-expanded">
          <ItemTooltip data={tooltipFromTrade(item)} />
          {listing.instant && listing.fee != null && (
            <div className="listing-expanded__note">
              <Sparkles size={12} /> Instant Buyout gold fee: {listing.fee.toLocaleString('en-US')} gold
            </div>
          )}
          {listing.stash?.name && (
            <div className="listing-expanded__note">
              <Copy size={12} /> Stash tab “{listing.stash.name}”
              {listing.stash.x != null && listing.stash.y != null
                ? ` · left ${listing.stash.x + 1}, top ${listing.stash.y + 1}`
                : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
