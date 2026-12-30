import { describe, expect, it } from 'vitest';
import { DEFAULT_TRADE_MESSAGE_TEMPLATES } from '../src/core/constants';
import {
  isExpiredTradeOffer,
  isStaleTradeOffer,
  offerStatusLabel,
  offerVisibleInTradeOverlay,
  tradeActionCommand,
  tradeActionPatch,
  tradeRequestActions,
  visibleTradeOffers,
} from '../src/core/tradeActions';
import type { TradeOffer } from '../src/core/types';

function offer(patch: Partial<TradeOffer> = {}): TradeOffer {
  return {
    id: 'offer-1',
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    direction: 'in',
    buyer: 'BuyerOne',
    item: 'Doom Loop Sapphire Ring',
    priceAmount: 12,
    priceCurrency: 'divine',
    message: '@From BuyerOne: Hi, I would like to buy your Doom Loop Sapphire Ring listed for 12 divine',
    receivedAt: 1_000,
    status: 'new',
    source: 'log',
    ...patch,
  };
}

describe('trade request overlay actions', () => {
  it('offers the standard incoming-seller pipeline', () => {
    expect(tradeRequestActions(offer()).map((action) => action.id)).toEqual([
      'invite',
      'hideout',
      'still-interested',
      'decline',
    ]);
    expect(tradeRequestActions(offer({ status: 'invited' })).map((action) => action.id)).toEqual([
      'trade',
      'hideout',
      'still-interested',
      'complete',
      'decline',
    ]);
    expect(tradeRequestActions(offer({ status: 'trading' })).map((action) => action.id)).toEqual([
      'complete',
      'decline',
    ]);
  });

  it('offers seller-hideout and still-interested actions for outgoing requests', () => {
    const outgoing = offer({ direction: 'out', buyer: 'SellerTwo', status: 'invited' });
    const actions = tradeRequestActions(outgoing);
    expect(actions.map((action) => action.id)).toEqual([
      'hideout',
      'still-interested',
      'whisper-again',
      'trade',
      'complete',
      'decline',
    ]);
    expect(actions.find((action) => action.id === 'hideout')).toMatchObject({
      label: 'Seller Hideout',
      tone: 'primary',
    });
    expect(tradeRequestActions(outgoing).find((action) => action.id === 'hideout')?.title).toContain(
      '/hideout SellerTwo',
    );
    expect(actions.find((action) => action.id === 'still-interested')).toMatchObject({
      label: 'Still available?',
      tone: 'outline',
    });
    expect(tradeRequestActions(offer({ direction: 'out', status: 'trading' })).map((a) => a.id)).toEqual([
      'complete',
      'hideout',
      'decline',
    ]);
  });

  it('labels outgoing whisper-stage offers as Whispered instead of Invited', () => {
    expect(offerStatusLabel(offer({ status: 'invited' }))).toBe('Invited');
    expect(offerStatusLabel(offer({ direction: 'out', status: 'invited' }))).toBe('Whispered');
    expect(offerStatusLabel(offer({ direction: 'out', status: 'trading' }))).toBe('Trading');
    expect(offerStatusLabel(offer({ direction: 'out', status: 'completed' }))).toBe('Completed');
  });

  it('shows a post-completion thank-you action until it has been sent', () => {
    const completed = offer({ status: 'completed', completedAt: 2_000 });
    expect(tradeRequestActions(completed)).toMatchObject([
      { id: 'thank', label: 'Thank buyer', tone: 'primary' },
      { id: 'dismiss', label: 'Dismiss', tone: 'ghost' },
    ]);
    expect(tradeRequestActions({ ...completed, thankedAt: 3_000 })).toMatchObject([
      { id: 'thank', label: 'Thanks sent', disabled: true },
      { id: 'dismiss', label: 'Dismiss' },
    ]);
    expect(tradeRequestActions({ ...completed, direction: 'out' }).find((action) => action.id === 'thank')?.label).toBe(
      'Thank seller',
    );
  });

  it('builds direction-aware game commands', () => {
    const incoming = offer();
    const outgoing = offer({
      direction: 'out',
      buyer: 'SellerTwo',
      item: 'Headhunter Heavy Belt',
      priceAmount: 280,
      status: 'invited',
      message: '@To SellerTwo Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine',
    });
    expect(tradeActionCommand(incoming, 'invite')).toBe('/invite BuyerOne');
    expect(tradeActionCommand(incoming, 'hideout')).toBe('/hideout');
    expect(tradeActionCommand(outgoing, 'hideout')).toBe('/hideout SellerTwo');
    expect(tradeActionCommand(outgoing, 'trade')).toBe('/tradewith SellerTwo');
    expect(tradeActionCommand(incoming, 'still-interested')).toBe('@BuyerOne are you still interested?');
    expect(tradeActionCommand(outgoing, 'still-interested')).toBe(
      '@SellerTwo is the Headhunter Heavy Belt still for sale?',
    );
    expect(tradeActionCommand(outgoing, 'whisper-again')).toBe(outgoing.message);
    expect(tradeActionCommand(outgoing, 'thank')).toBe('@SellerTwo ty');
    expect(tradeActionCommand(incoming, 'decline')).toBeNull();
  });

  it('supports customizable message templates with offer placeholders', () => {
    const incoming = offer();
    const outgoing = offer({
      direction: 'out',
      buyer: 'SellerTwo',
      item: 'Headhunter Heavy Belt',
      priceAmount: 280,
      priceCurrency: 'divine',
      league: 'Standard',
      status: 'invited',
    });
    expect(
      tradeActionCommand(incoming, 'invite', { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, invite: '/inv {player}' }),
    ).toBe('/inv BuyerOne');
    expect(tradeActionCommand(incoming, 'hideout', { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, myHideout: '/go home' })).toBe(
      '/go home',
    );
    expect(
      tradeActionCommand(outgoing, 'hideout', { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, sellerHideout: '/visit {player}' }),
    ).toBe('/visit SellerTwo');
    expect(
      tradeActionCommand(outgoing, 'still-interested', {
        ...DEFAULT_TRADE_MESSAGE_TEMPLATES,
        stillAvailable: '@{player} {item} {price} {league}?',
      }),
    ).toBe('@SellerTwo Headhunter Heavy Belt 280 divine Standard?');
    expect(
      tradeActionCommand(incoming, 'thank', { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, thankBuyer: '@{player} thank you!' }),
    ).toBe('@BuyerOne thank you!');
    expect(
      tradeActionCommand(outgoing, 'thank', { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, thankSeller: '@{player} cheers' }),
    ).toBe('@SellerTwo cheers');
    expect(
      tradeActionCommand(outgoing, 'whisper-again', {
        ...DEFAULT_TRADE_MESSAGE_TEMPLATES,
        whisperAgain: '@{player} still selling {item}?',
      }),
    ).toBe('@SellerTwo still selling Headhunter Heavy Belt?');
    expect(tradeActionCommand(incoming, 'invite', { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, invite: '   ' })).toBe(
      '/invite BuyerOne',
    );
  });

  it('returns state patches for pipeline, thank-you and dismiss actions', () => {
    const incoming = offer();
    expect(tradeActionPatch(incoming, 'invite')).toEqual({ status: 'invited' });
    expect(tradeActionPatch(incoming, 'trade')).toEqual({ status: 'trading' });
    expect(tradeActionPatch(incoming, 'still-interested', 5_000)).toEqual({ stillInterestedAt: 5_000 });
    expect(tradeActionPatch(incoming, 'complete', 6_000)).toEqual({ status: 'completed', completedAt: 6_000 });
    expect(tradeActionPatch(incoming, 'thank', 7_000)).toEqual({ thankedAt: 7_000 });
    expect(tradeActionPatch({ ...incoming, thankedAt: 7_000 }, 'thank', 8_000)).toBeNull();
    expect(tradeActionPatch(incoming, 'decline')).toEqual({ status: 'declined' });
    expect(tradeActionPatch(incoming, 'dismiss', 9_000)).toEqual({ overlayDismissedAt: 9_000 });
    expect(tradeActionPatch(incoming, 'hideout')).toBeNull();
  });

  it('shows active requests and newly completed ones, hiding old history and dismissed entries', () => {
    const active = offer({ id: 'active' });
    const newCompleted = offer({ id: 'done', status: 'completed', completedAt: 2_000, receivedAt: 2_000 });
    const oldCompleted = offer({ id: 'old', status: 'completed' });
    const dismissed = offer({ id: 'dismissed', status: 'completed', completedAt: 2_000, overlayDismissedAt: 3_000 });
    const declined = offer({ id: 'declined', status: 'declined' });
    expect(offerVisibleInTradeOverlay(active)).toBe(true);
    expect(offerVisibleInTradeOverlay(newCompleted)).toBe(true);
    expect(offerVisibleInTradeOverlay(oldCompleted)).toBe(false);
    expect(offerVisibleInTradeOverlay(dismissed)).toBe(false);
    expect(offerVisibleInTradeOverlay(declined)).toBe(false);
    expect(visibleTradeOffers([oldCompleted, active, newCompleted, dismissed, declined]).map((o) => o.id)).toEqual([
      'done',
      'active',
    ]);
  });

  it('fades non-latest requests after 5 minutes and the newest after 10 minutes, expiring after 20', () => {
    const now = 60 * 60_000;
    const latestYoung = offer({ id: 'latest-young', receivedAt: now - 8 * 60_000 });
    const latestOld = offer({ id: 'latest-old', receivedAt: now - 11 * 60_000 });
    const older = offer({ id: 'older', receivedAt: now - 6 * 60_000 });
    const recent = offer({ id: 'recent', receivedAt: now - 4 * 60_000 });
    const expired = offer({ id: 'expired', receivedAt: now - 21 * 60_000 });
    expect(isStaleTradeOffer(latestYoung, latestYoung.id, now)).toBe(false);
    expect(isStaleTradeOffer(latestOld, latestOld.id, now)).toBe(true);
    expect(isStaleTradeOffer(older, latestOld.id, now)).toBe(true);
    expect(isStaleTradeOffer(recent, latestOld.id, now)).toBe(false);
    expect(isStaleTradeOffer(expired, latestOld.id, now)).toBe(true);
    expect(isExpiredTradeOffer(expired, now)).toBe(true);
    expect(isExpiredTradeOffer(latestYoung, now)).toBe(false);
    expect(isExpiredTradeOffer(older, now)).toBe(false);
    expect(isExpiredTradeOffer(offer({ id: 'declined', status: 'declined', receivedAt: now - 30 * 60_000 }), now)).toBe(
      false,
    );
  });
});
