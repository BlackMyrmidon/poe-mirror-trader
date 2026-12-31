import { areaEventPatch, replyEventPatch } from '../core/tradeActions';
import { buildWhisper } from '../core/whisper';
import type { AreaEvent, GameId, OfferStatus, SaleEntry, TradeOffer } from '../core/types';
import type { PricedListing } from '../core/pricing';
import { desktop } from './desktop';
import { readStored, writeStored } from './storage';

const OFFERS_KEY = 'tracker.offers';
const SALES_KEY = 'tracker.sales';

function uid(prefix: string): string {
  try {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  } catch {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

function notify(name: string): void {
  try {
    window.dispatchEvent(new CustomEvent(name));
  } catch {
    // ignore
  }
}

export function loadOffers(): TradeOffer[] {
  const offers = readStored<TradeOffer[]>(OFFERS_KEY, []);
  return Array.isArray(offers) ? offers : [];
}

export function saveOffers(offers: TradeOffer[]): void {
  writeStored(OFFERS_KEY, offers.slice(0, 300));
  notify('poe-mirror-trader:tracker-changed');
}

export function addOffer(offer: Omit<TradeOffer, 'id'> & { id?: string }): TradeOffer {
  const offers = loadOffers();
  const next: TradeOffer = { ...offer, id: offer.id ?? uid('offer') };
  // Avoid duplicate log entries (same buyer + message + item within 15s).
  // Sample offers are exempt so the Simulate whisper sample cap counts every
  // generated sample message.
  const duplicate = next.sample
    ? undefined
    : offers.find(
        (o) =>
          !o.sample &&
          o.buyer === next.buyer &&
          o.item === next.item &&
          o.message === next.message &&
          Math.abs(o.receivedAt - next.receivedAt) < 15_000,
      );
  if (duplicate) return duplicate;
  saveOffers([next, ...offers]);
  // Show the separate trade-requests overlay without stealing game focus.
  // Calling this for every new offer covers both Client.txt whispers and
  // whispers sent from listings/exchange/market views.
  void desktop()
    ?.showTradeOverlayInactive?.()
    .catch(() => undefined);
  return next;
}

export function updateOffer(id: string, patch: Partial<TradeOffer>): void {
  saveOffers(loadOffers().map((o) => (o.id === id ? { ...o, ...patch } : o)));
}

export function applyLogAreaEvent(game: GameId, event: AreaEvent, now = Date.now()): TradeOffer | null {
  const offers = loadOffers();
  let updated: TradeOffer | null = null;
  const next = offers.map((offer) => {
    if (updated || offer.game !== game) return offer;
    const patch = areaEventPatch(offer, event, now);
    if (!patch) return offer;
    updated = { ...offer, ...patch };
    return updated;
  });
  if (updated) saveOffers(next);
  return updated;
}

export function noteLogReply(game: GameId, player: string, now = Date.now()): TradeOffer | null {
  const offers = loadOffers();
  let updated: TradeOffer | null = null;
  const next = offers.map((offer) => {
    if (updated || offer.game !== game) return offer;
    const patch = replyEventPatch(offer, player, now);
    if (!patch) return offer;
    updated = { ...offer, ...patch };
    return updated;
  });
  if (updated) saveOffers(next);
  return updated;
}

export function setOfferStatus(id: string, status: OfferStatus): void {
  updateOffer(id, { status });
}

export function removeOffer(id: string): void {
  saveOffers(loadOffers().filter((o) => o.id !== id));
}

export function clearOffers(): void {
  saveOffers([]);
}

export function offerFromListing(listing: PricedListing, game: GameId, league: string): Omit<TradeOffer, 'id'> {
  const item = listing.item;
  const name = item.name || item.typeLine;
  const itemLabel = item.name && item.typeLine && item.name !== item.typeLine ? `${item.name} ${item.typeLine}` : name;
  const message =
    listing.whisper ||
    (listing.price
      ? buildWhisper(listing.account.ign || listing.account.name, itemLabel, listing.price, league)
      : `@${listing.account.ign || listing.account.name} Hi, I would like to buy your ${itemLabel}.`);
  return {
    game,
    league,
    direction: 'out',
    buyer: listing.account.ign || listing.account.name,
    item: itemLabel,
    priceAmount: listing.price?.amount ?? 0,
    priceCurrency: listing.price?.currency ?? '',
    message,
    receivedAt: Date.now(),
    status: 'invited',
    source: 'listing',
  };
}

export function loadSales(): SaleEntry[] {
  const sales = readStored<SaleEntry[]>(SALES_KEY, []);
  return Array.isArray(sales) ? sales : [];
}

export function saveSales(sales: SaleEntry[]): void {
  writeStored(SALES_KEY, sales.slice(0, 500));
  notify('poe-mirror-trader:tracker-changed');
}

export function addSale(sale: Omit<SaleEntry, 'id'>): SaleEntry {
  const next: SaleEntry = { ...sale, id: uid('sale') };
  saveSales([next, ...loadSales()]);
  return next;
}

export function removeSale(id: string): void {
  saveSales(loadSales().filter((s) => s.id !== id));
}

export function clearTracker(): void {
  saveOffers([]);
  saveSales([]);
}

export { OFFERS_KEY, SALES_KEY };
