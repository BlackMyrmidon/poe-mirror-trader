import { DEFAULT_TRADE_MESSAGE_TEMPLATES } from './constants';
import type { AreaEvent, SaleEntry, TradeMessageTemplateKey, TradeMessageTemplates, TradeOffer } from './types';

export type TradeRequestActionId =
  'invite' | 'hideout' | 'trade' | 'still-interested' | 'whisper-again' | 'complete' | 'thank' | 'decline' | 'dismiss';

export type TradeRequestActionTone = 'primary' | 'outline' | 'ghost' | 'danger';

export interface TradeRequestAction {
  id: TradeRequestActionId;
  label: string;
  title: string;
  tone: TradeRequestActionTone;
  disabled?: boolean;
}

const OFFER_STATUS_LABELS: Record<TradeOffer['status'], string> = {
  new: 'New whisper',
  invited: 'Invited',
  trading: 'Trading',
  completed: 'Completed',
  declined: 'Declined',
};

/**
 * Display label for an offer status. Outgoing whispers start in the internal
 * `invited` stage so the trade pipeline works, but show "Whispered" because
 * the seller has not invited the buyer yet.
 */
export function offerStatusLabel(offer: Pick<TradeOffer, 'direction' | 'status'>): string {
  if (offer.direction === 'out' && offer.status === 'invited') return 'Whispered';
  return OFFER_STATUS_LABELS[offer.status] ?? offer.status;
}

/** Non-latest requests older than this are faded while the overlay is visible. */
export const TRADE_REQUEST_STALE_MS = 5 * 60 * 1000;
/** Even the newest request fades after this threshold. */
export const TRADE_REQUEST_LATEST_STALE_MS = 10 * 60 * 1000;
/** Any visible request older than this is automatically dismissed from the overlay. */
export const TRADE_REQUEST_AUTO_DISMISS_MS = 20 * 60 * 1000;
/** Completed purchases (outgoing, Mark bought) are dismissed from the overlay after 2 minutes. */
export const OUTGOING_COMPLETE_AUTO_DISMISS_MS = 2 * 60 * 1000;
/** Maximum number of simulated sample offers that can be generated. */
export const DEMO_SAMPLE_LIMIT = 8;

/** True for offers still in the active trade pipeline. */
export function isActiveOfferStatus(status: TradeOffer['status']): boolean {
  return status === 'new' || status === 'invited' || status === 'trading';
}

function samePlayer(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Apply a Client.txt area join/leave event to an active offer. Returns the
 * patch when the event belongs to this offer's partner, otherwise null.
 */
export function areaEventPatch(offer: TradeOffer, event: AreaEvent, now = Date.now()): Partial<TradeOffer> | null {
  if (!isActiveOfferStatus(offer.status) || !samePlayer(offer.buyer, event.player)) return null;
  if (event.kind === 'left') return { leftAreaAt: now };
  const patch: Partial<TradeOffer> = { joinedAreaAt: now, leftAreaAt: undefined };
  if (offer.status === 'new') patch.status = 'invited';
  else if (offer.status === 'invited') patch.status = 'trading';
  return patch;
}

/** Record a non-trade whisper reply from an active offer's partner. */
export function replyEventPatch(offer: TradeOffer, player: string, now = Date.now()): Partial<TradeOffer> | null {
  if (!isActiveOfferStatus(offer.status) || !samePlayer(offer.buyer, player)) return null;
  return { lastReplyAt: now };
}

/**
 * Why sample generation is currently unavailable. Real active trade requests
 * always win over sample generation; otherwise the sample cap applies (per
 * game when `game` is provided, so every unique sample message can appear
 * once).
 */
export function sampleGenerationBlocked(
  offers: TradeOffer[],
  limit = DEMO_SAMPLE_LIMIT,
  game?: TradeOffer['game'],
): 'real-active' | 'sample-limit' | null {
  if (offers.some((offer) => !offer.sample && isActiveOfferStatus(offer.status))) return 'real-active';
  const sampleCount = offers.filter((offer) => offer.sample && (!game || offer.game === game)).length;
  if (sampleCount >= limit) return 'sample-limit';
  return null;
}

/**
 * Requests shown in the separate trade-requests overlay: active incoming or
 * outgoing whispers, plus newly completed trades waiting for a thank-you or
 * dismissal. Older completed entries from Trade Tracker history stay hidden.
 */
export function offerVisibleInTradeOverlay(offer: TradeOffer): boolean {
  if (offer.overlayDismissedAt) return false;
  if (offer.status === 'declined') return false;
  if (offer.status === 'completed') return Boolean(offer.completedAt);
  return true;
}

export function visibleTradeOffers(offers: TradeOffer[]): TradeOffer[] {
  return offers.filter(offerVisibleInTradeOverlay).sort((a, b) => b.receivedAt - a.receivedAt);
}

/** Non-latest requests fade after 5 minutes; the newest request fades after 10 minutes. */
export function isStaleTradeOffer(offer: TradeOffer, latestOfferId: string | undefined, now = Date.now()): boolean {
  const threshold = offer.id === latestOfferId ? TRADE_REQUEST_LATEST_STALE_MS : TRADE_REQUEST_STALE_MS;
  return now - offer.receivedAt > threshold;
}

/** True for visible requests that hit their auto-dismiss cutoff. */
export function isExpiredTradeOffer(offer: TradeOffer, now = Date.now()): boolean {
  if (!offerVisibleInTradeOverlay(offer)) return false;
  if (offer.direction === 'out' && offer.status === 'completed') {
    return now - (offer.completedAt ?? offer.receivedAt) > OUTGOING_COMPLETE_AUTO_DISMISS_MS;
  }
  return now - offer.receivedAt > TRADE_REQUEST_AUTO_DISMISS_MS;
}

export function tradeRequestActions(offer: TradeOffer): TradeRequestAction[] {
  const incoming = offer.direction === 'in';
  if (offer.status === 'completed') {
    const thanked = Boolean(offer.thankedAt);
    return [
      {
        id: 'thank',
        label: thanked ? 'Thanks sent' : incoming ? 'Thank buyer' : 'Thank seller',
        title: thanked ? 'Thank-you whisper already sent' : `Send "@${offer.buyer} ty" to thank ${offer.buyer}`,
        tone: thanked ? 'outline' : 'primary',
        ...(thanked ? { disabled: true } : {}),
      },
      {
        id: 'dismiss',
        label: 'Dismiss',
        title: 'Hide this completed request from the trade overlay',
        tone: 'ghost',
      },
    ];
  }
  if (offer.status === 'declined' || offer.overlayDismissedAt) return [];

  if (incoming) {
    const actions: TradeRequestAction[] = [];
    if (offer.status === 'new') {
      actions.push({
        id: 'invite',
        label: 'Invite',
        title: `Invite ${offer.buyer} to your party (/invite ${offer.buyer})`,
        tone: 'primary',
      });
    }
    if (offer.status === 'invited') {
      actions.push({
        id: 'trade',
        label: 'Trade',
        title: `Open a trade with ${offer.buyer} (/tradewith ${offer.buyer})`,
        tone: 'primary',
      });
    }
    if (offer.status === 'trading') {
      actions.push({
        id: 'complete',
        label: 'Mark sold',
        title: 'Record this sale and mark the request completed',
        tone: 'primary',
      });
    }
    if (offer.status !== 'trading') {
      actions.push({
        id: 'hideout',
        label: 'My Hideout',
        title: 'Go to your hideout (/hideout)',
        tone: 'outline',
      });
      actions.push({
        id: 'still-interested',
        label: 'Still interested?',
        title: `Ask ${offer.buyer} if they are still interested`,
        tone: 'outline',
      });
    }
    if (offer.status === 'invited') {
      actions.push({
        id: 'complete',
        label: 'Mark sold',
        title: 'Record this sale and mark the request completed',
        tone: 'outline',
      });
    }
    actions.push({
      id: 'decline',
      label: offer.status === 'trading' ? 'Cancel' : 'Decline',
      title: offer.status === 'trading' ? 'Cancel this request' : 'Move this request to declined',
      tone: 'danger',
    });
    return actions;
  }

  // Outgoing: you whispered a seller about their listing.
  const actions: TradeRequestAction[] = [];
  if (offer.status === 'trading') {
    actions.push({
      id: 'complete',
      label: 'Mark bought',
      title: 'Mark this purchase as completed',
      tone: 'primary',
    });
    actions.push({
      id: 'hideout',
      label: 'Seller Hideout',
      title: `Travel to the seller's hideout (/hideout ${offer.buyer})`,
      tone: 'outline',
    });
  } else {
    actions.push({
      id: 'hideout',
      label: 'Seller Hideout',
      title: `Travel to the seller's hideout (/hideout ${offer.buyer})`,
      tone: 'primary',
    });
    actions.push({
      id: 'still-interested',
      label: 'Still available?',
      title: `Ask ${offer.buyer} if the ${offer.item} is still for sale`,
      tone: 'outline',
    });
    actions.push({
      id: 'whisper-again',
      label: 'Whisper again',
      title: 'Send your original trade whisper again',
      tone: 'outline',
    });
    actions.push({
      id: 'trade',
      label: 'Trade',
      title: `Open a trade with ${offer.buyer} (/tradewith ${offer.buyer})`,
      tone: 'outline',
    });
    actions.push({
      id: 'complete',
      label: 'Mark bought',
      title: 'Mark this purchase as completed',
      tone: 'ghost',
    });
  }
  actions.push({
    id: 'decline',
    label: 'Cancel',
    title: 'Move this request to declined',
    tone: 'danger',
  });
  return actions;
}

function renderTradeTemplate(template: string, offer: TradeOffer): string {
  const price = offer.priceAmount > 0 && offer.priceCurrency ? `${offer.priceAmount} ${offer.priceCurrency}` : '';
  return template
    .replaceAll('{player}', offer.buyer)
    .replaceAll('{item}', offer.item)
    .replaceAll('{price}', price)
    .replaceAll('{league}', offer.league)
    .replaceAll('{original}', offer.message ?? '');
}

function templateOrDefault(
  templates: TradeMessageTemplates | undefined,
  key: TradeMessageTemplateKey,
  fallback: string,
): string {
  const value = templates?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

/** Chat line / command for an action, or null for local-only state changes. */
export function tradeActionCommand(
  offer: TradeOffer,
  action: TradeRequestActionId,
  templates?: Partial<TradeMessageTemplates>,
): string | null {
  const resolved = { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, ...(templates ?? {}) } as TradeMessageTemplates;
  switch (action) {
    case 'invite':
      return offer.direction === 'in'
        ? renderTradeTemplate(templateOrDefault(resolved, 'invite', DEFAULT_TRADE_MESSAGE_TEMPLATES.invite), offer)
        : null;
    case 'hideout':
      return offer.direction === 'out'
        ? renderTradeTemplate(
            templateOrDefault(resolved, 'sellerHideout', DEFAULT_TRADE_MESSAGE_TEMPLATES.sellerHideout),
            offer,
          )
        : renderTradeTemplate(
            templateOrDefault(resolved, 'myHideout', DEFAULT_TRADE_MESSAGE_TEMPLATES.myHideout),
            offer,
          );
    case 'trade':
      return renderTradeTemplate(templateOrDefault(resolved, 'trade', DEFAULT_TRADE_MESSAGE_TEMPLATES.trade), offer);
    case 'still-interested':
      return offer.direction === 'out'
        ? renderTradeTemplate(
            templateOrDefault(resolved, 'stillAvailable', DEFAULT_TRADE_MESSAGE_TEMPLATES.stillAvailable),
            offer,
          )
        : renderTradeTemplate(
            templateOrDefault(resolved, 'stillInterested', DEFAULT_TRADE_MESSAGE_TEMPLATES.stillInterested),
            offer,
          );
    case 'whisper-again': {
      if (offer.direction !== 'out') return null;
      const custom = resolved.whisperAgain?.trim();
      if (custom) return renderTradeTemplate(custom, offer);
      const message = offer.message?.trim();
      if (!message) return null;
      return message.startsWith('@') ? message : `@${offer.buyer} ${message}`;
    }
    case 'thank':
      return renderTradeTemplate(
        offer.direction === 'in'
          ? templateOrDefault(resolved, 'thankBuyer', DEFAULT_TRADE_MESSAGE_TEMPLATES.thankBuyer)
          : templateOrDefault(resolved, 'thankSeller', DEFAULT_TRADE_MESSAGE_TEMPLATES.thankSeller),
        offer,
      );
    default:
      return null;
  }
}

function normalizeItemName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Automatic reply for a new incoming whisper about an item already marked
 * sold/completed in the same game and league. Returns the rendered chat line
 * (or null when the item is not sold).
 */
export function alreadySoldCommand(
  offer: Pick<
    TradeOffer,
    'direction' | 'game' | 'league' | 'item' | 'buyer' | 'priceAmount' | 'priceCurrency' | 'message'
  >,
  offers: TradeOffer[],
  sales: SaleEntry[],
  templates?: Partial<TradeMessageTemplates>,
): string | null {
  if (offer.direction !== 'in') return null;
  const item = normalizeItemName(offer.item);
  if (!item) return null;
  const soldOffer = offers.some(
    (o) =>
      !o.sample &&
      o.game === offer.game &&
      o.league === offer.league &&
      o.direction === 'in' &&
      o.status === 'completed' &&
      normalizeItemName(o.item) === item,
  );
  const soldLedger = sales.some(
    (s) => s.game === offer.game && s.league === offer.league && normalizeItemName(s.item) === item,
  );
  if (!soldOffer && !soldLedger) return null;
  const resolved = { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, ...(templates ?? {}) } as TradeMessageTemplates;
  return renderTradeTemplate(templateOrDefault(resolved, 'alreadySold', DEFAULT_TRADE_MESSAGE_TEMPLATES.alreadySold), {
    ...offer,
    item: offer.item.trim().replace(/\s+/g, ' '),
  } as TradeOffer);
}

/** State changes applied after an action's chat command succeeds (or is copied). */
export function tradeActionPatch(
  offer: TradeOffer,
  action: TradeRequestActionId,
  now = Date.now(),
): Partial<TradeOffer> | null {
  switch (action) {
    case 'invite':
      return offer.direction === 'in' && offer.status === 'new' ? { status: 'invited' } : null;
    case 'trade':
      return { status: 'trading' };
    case 'still-interested':
      return { stillInterestedAt: now };
    case 'thank':
      return offer.thankedAt ? null : { thankedAt: now };
    case 'complete':
      return { status: 'completed', completedAt: now };
    case 'decline':
      return { status: 'declined' };
    case 'dismiss':
      return { overlayDismissedAt: now };
    default:
      return null;
  }
}
