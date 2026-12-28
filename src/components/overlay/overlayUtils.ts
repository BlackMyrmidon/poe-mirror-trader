import { formatPrice } from '../../core/format';
import type { PricedListing } from '../../core/pricing';
import type { GameId } from '../../core/types';

export function offerFromListingForOverlay(listing: PricedListing, game: GameId, league: string) {
  const item = listing.item;
  const name = item.name || item.typeLine;
  const label = item.name && item.typeLine && item.name !== item.typeLine ? `${item.name} ${item.typeLine}` : name;
  const message =
    listing.whisper ||
    `@${listing.account.ign || listing.account.name} Hi, I would like to buy your ${label}${
      listing.price ? ` listed for ${formatPrice(listing.price.amount, listing.price.currency)}` : ''
    } in ${league}.`;
  return {
    game,
    league,
    direction: 'out' as const,
    buyer: listing.account.ign || listing.account.name,
    item: label,
    priceAmount: listing.price?.amount ?? 0,
    priceCurrency: listing.price?.currency ?? '',
    message,
    receivedAt: Date.now(),
    status: 'invited' as const,
    source: 'listing' as const,
  };
}
