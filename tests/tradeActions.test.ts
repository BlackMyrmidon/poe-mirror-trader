import { describe, expect, it } from 'vitest';
import { DEFAULT_TRADE_MESSAGE_TEMPLATES } from '../src/core/constants';
import {
  alreadySoldCommand,
  areaEventPatch,
  isExpiredTradeOffer,
  isStaleTradeOffer,
  offerStatusLabel,
  offerVisibleInTradeOverlay,
  replyEventPatch,
  sampleGenerationBlocked,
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
    expect(tradeActionCommand(incoming, 'still-interested')).toBe(
      '@BuyerOne are you still interested in Doom Loop Sapphire Ring for 12 divine?',
    );
    expect(tradeActionCommand(outgoing, 'still-interested')).toBe(
      '@SellerTwo is the Headhunter Heavy Belt for 280 divine still available?',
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

  it('builds an automatic already-sold reply for a new incoming whisper about a completed sale', () => {
    const sold = offer({ id: 'sold', status: 'completed', completedAt: 20_000 });
    const inquiry = offer({
      id: 'inquiry',
      buyer: 'SecondBuyer',
      item: '  Doom Loop   Sapphire Ring ',
      message: '@From SecondBuyer: Hi, I would like to buy your Doom Loop Sapphire Ring listed for 12 divine',
    });
    expect(alreadySoldCommand(inquiry, [sold], [], DEFAULT_TRADE_MESSAGE_TEMPLATES)).toBe(
      '@SecondBuyer Sorry, Doom Loop Sapphire Ring has already sold.',
    );
    expect(
      alreadySoldCommand(
        inquiry,
        [],
        [
          {
            id: 'sale-1',
            game: 'poe2',
            league: 'Conquerors of Wraeclast',
            item: 'Doom Loop Sapphire Ring',
            quantity: 1,
            revenuePrimary: 12,
            costPrimary: 0,
            createdAt: 20_000,
          },
        ],
        { ...DEFAULT_TRADE_MESSAGE_TEMPLATES, alreadySold: '@{player} {item} sold - sorry!' },
      ),
    ).toBe('@SecondBuyer Doom Loop Sapphire Ring sold - sorry!');
    expect(alreadySoldCommand(inquiry, [], [], DEFAULT_TRADE_MESSAGE_TEMPLATES)).toBeNull();
    // Samples, other leagues/games, outgoing whispers and other items do not trigger it.
    expect(alreadySoldCommand(inquiry, [{ ...sold, sample: true }], [], DEFAULT_TRADE_MESSAGE_TEMPLATES)).toBeNull();
    expect(
      alreadySoldCommand(inquiry, [{ ...sold, league: 'Standard' }], [], DEFAULT_TRADE_MESSAGE_TEMPLATES),
    ).toBeNull();
    expect(
      alreadySoldCommand({ ...inquiry, direction: 'out' }, [sold], [], DEFAULT_TRADE_MESSAGE_TEMPLATES),
    ).toBeNull();
    expect(
      alreadySoldCommand({ ...inquiry, item: 'Other Sapphire Ring' }, [sold], [], DEFAULT_TRADE_MESSAGE_TEMPLATES),
    ).toBeNull();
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

  it('auto-advances matching active offers from area join/leave and reply log events', () => {
    const offered = offer({ id: 'incoming', buyer: 'PMT_Buyer_User', status: 'new' });
    expect(areaEventPatch(offered, { kind: 'joined', player: 'pmt_buyer_user' }, 5_000)).toEqual({
      joinedAreaAt: 5_000,
      leftAreaAt: undefined,
      status: 'invited',
    });
    expect(
      areaEventPatch({ ...offered, status: 'invited' }, { kind: 'joined', player: 'PMT_Buyer_User' }, 6_000),
    ).toEqual({
      joinedAreaAt: 6_000,
      leftAreaAt: undefined,
      status: 'trading',
    });
    expect(
      areaEventPatch({ ...offered, status: 'trading' }, { kind: 'left', player: 'PMT_Buyer_User' }, 7_000),
    ).toEqual({
      leftAreaAt: 7_000,
    });
    expect(areaEventPatch(offered, { kind: 'joined', player: 'SomeoneElse' }, 8_000)).toBeNull();
    expect(
      areaEventPatch({ ...offered, status: 'completed' }, { kind: 'joined', player: 'PMT_Buyer_User' }, 8_000),
    ).toBeNull();
    expect(replyEventPatch(offered, 'PMT_Buyer_User', 9_000)).toEqual({ lastReplyAt: 9_000 });
    expect(replyEventPatch(offered, 'SomeoneElse', 9_000)).toBeNull();
  });

  it('blocks simulated samples when real active offers exist or the per-game unique sample cap is reached', () => {
    const realActive = offer({ id: 'real-active', status: 'new' });
    expect(sampleGenerationBlocked([realActive])).toBe('real-active');
    expect(sampleGenerationBlocked([offer({ id: 'sample-1', sample: true }), realActive])).toBe('real-active');
    expect(sampleGenerationBlocked([offer({ id: 'real-done', status: 'completed', completedAt: 1 })])).toBeNull();
    const samples = Array.from({ length: 8 }, (_, index) =>
      offer({ id: `sample-${index}`, game: 'poe2', status: 'completed', completedAt: 1, sample: true }),
    );
    expect(sampleGenerationBlocked(samples.slice(0, 7), 8, 'poe2')).toBeNull();
    expect(sampleGenerationBlocked(samples, 8, 'poe2')).toBe('sample-limit');
    // A full PoE 2 sample set does not block PoE 1 samples, which have their own cap.
    expect(sampleGenerationBlocked(samples, 7, 'poe1')).toBeNull();
    expect(
      sampleGenerationBlocked([...samples.slice(0, 7), offer({ id: 'declined', status: 'declined' })], 7, 'poe1'),
    ).toBeNull();
  });

  it('auto-dismisses completed outgoing purchases after 2 minutes but keeps completed incoming sales', () => {
    const now = 60 * 60_000;
    const recentPurchase = offer({
      id: 'recent-buy',
      direction: 'out',
      status: 'completed',
      receivedAt: now - 2 * 60_000,
      completedAt: now - 60_000,
    });
    const oldPurchase = offer({
      id: 'old-buy',
      direction: 'out',
      status: 'completed',
      receivedAt: now - 5 * 60_000,
      completedAt: now - 3 * 60_000,
    });
    const oldSale = offer({
      id: 'old-sale',
      status: 'completed',
      receivedAt: now - 3 * 60_000,
      completedAt: now - 3 * 60_000,
    });
    expect(isExpiredTradeOffer(recentPurchase, now)).toBe(false);
    expect(isExpiredTradeOffer(oldPurchase, now)).toBe(true);
    expect(isExpiredTradeOffer(oldSale, now)).toBe(false);
    expect(isExpiredTradeOffer({ ...oldPurchase, overlayDismissedAt: now }, now)).toBe(false);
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
