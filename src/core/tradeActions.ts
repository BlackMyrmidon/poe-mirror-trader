import type { TradeOffer } from './types';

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

/** Requests older than this (except the latest one) are faded while the overlay is visible. */
export const TRADE_REQUEST_STALE_MS = 5 * 60 * 1000;
/** Any visible request older than this is automatically dismissed from the overlay. */
export const TRADE_REQUEST_AUTO_DISMISS_MS = 20 * 60 * 1000;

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

/** True for requests over 5 minutes old, except the newest visible request. */
export function isStaleTradeOffer(offer: TradeOffer, latestOfferId: string | undefined, now = Date.now()): boolean {
  if (offer.id === latestOfferId) return false;
  return now - offer.receivedAt > TRADE_REQUEST_STALE_MS;
}

/** True for visible requests that hit the 20-minute auto-dismiss cutoff. */
export function isExpiredTradeOffer(offer: TradeOffer, now = Date.now()): boolean {
  return offerVisibleInTradeOverlay(offer) && now - offer.receivedAt > TRADE_REQUEST_AUTO_DISMISS_MS;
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
      label: 'Still interested?',
      title: `Ask ${offer.buyer} if they are still interested in selling`,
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

/** Chat line / command for an action, or null for local-only state changes. */
export function tradeActionCommand(offer: TradeOffer, action: TradeRequestActionId): string | null {
  switch (action) {
    case 'invite':
      return offer.direction === 'in' ? `/invite ${offer.buyer}` : null;
    case 'hideout':
      return offer.direction === 'out' ? `/hideout ${offer.buyer}` : '/hideout';
    case 'trade':
      return `/tradewith ${offer.buyer}`;
    case 'still-interested':
      return `@${offer.buyer} are you still interested?`;
    case 'whisper-again': {
      if (offer.direction !== 'out') return null;
      const message = offer.message?.trim();
      if (!message) return null;
      return message.startsWith('@') ? message : `@${offer.buyer} ${message}`;
    }
    case 'thank':
      return `@${offer.buyer} ty`;
    default:
      return null;
  }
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
