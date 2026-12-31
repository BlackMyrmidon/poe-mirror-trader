import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  GripVertical,
  HandCoins,
  Home,
  Lock,
  LockOpen,
  MessageCircle,
  Minimize2,
  Send,
  ThumbsUp,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { BrandMark } from '../components/Brand';
import { ToastHost } from '../components/Feedback';
import { convertToPrimary, cx, formatPrice, relativeTime } from '../core/format';
import {
  alreadySoldCommand,
  isExpiredTradeOffer,
  isStaleTradeOffer,
  offerStatusLabel,
  tradeActionCommand,
  tradeActionPatch,
  tradeRequestActions,
  visibleTradeOffers,
  type TradeRequestActionId,
  type TradeRequestActionTone,
} from '../core/tradeActions';
import type { ExchangeOverview, TradeOffer } from '../core/types';
import { offerFromWhisper, parseAreaEvent, parseWhisperLine } from '../core/whisper';
import { api } from '../lib/api';
import { sendToGame } from '../lib/clipboard';
import { desktop } from '../lib/desktop';
import { addOffer, addSale, applyLogAreaEvent, loadOffers, loadSales, noteLogReply, updateOffer } from '../lib/tracker';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';

const TRADE_OVERLAY_WINDOW_WIDTH = 392;
const TRADE_OVERLAY_DOT_WINDOW_SIZE = 42;

function toneClass(tone: TradeRequestActionTone): string {
  if (tone === 'primary') return 'btn--gold';
  if (tone === 'outline') return 'btn--outline';
  if (tone === 'danger') return 'btn--ghost btn--danger-text';
  return 'btn--ghost';
}

function ActionIcon({ id }: { id: TradeRequestActionId }) {
  const size = 12;
  switch (id) {
    case 'invite':
      return <UserPlus size={size} />;
    case 'hideout':
      return <Home size={size} />;
    case 'trade':
      return <HandCoins size={size} />;
    case 'still-interested':
      return <MessageCircle size={size} />;
    case 'whisper-again':
      return <Send size={size} />;
    case 'complete':
      return <CheckCircle2 size={size} />;
    case 'thank':
      return <ThumbsUp size={size} />;
    case 'decline':
      return <XCircle size={size} />;
    case 'dismiss':
      return <X size={size} />;
  }
}

export function TradeOverlayView() {
  const app = useApp();
  const { pushToast, toasts } = useToast();
  const bridge = desktop();
  const [allOffers, setAllOffers] = useState<TradeOffer[]>(() => loadOffers());
  const [pending, setPending] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [windowFocused, setWindowFocused] = useState(true);
  const stackRef = useRef<HTMLDivElement | null>(null);

  const locked = Boolean(app.settings.tradeOverlayLocked);
  const opacity = Math.min(1, Math.max(0.4, app.settings.tradeOverlayOpacity ?? 1));
  const displaySetting = app.settings.tradeOverlayDisplay ?? 'auto';
  const offers = useMemo(() => visibleTradeOffers(allOffers), [allOffers]);
  const activeCount = offers.filter((offer) => offer.status !== 'completed').length;
  const latestOfferId = offers[0]?.id;
  // Active incoming/outgoing requests always expand the overlay. Once none
  // remain (completed, declined, dismissed, cleared or expired), return to the
  // user's saved Dot/Full toggle state (Auto behaves like Dot when idle).
  const isDot = activeCount === 0 && displaySetting !== 'full' && toasts.length === 0;
  // When the full overlay is unfocused and empty, fade almost completely out of the way.
  const effectiveOpacity = !windowFocused && offers.length === 0 ? Math.min(opacity, 0.15) : opacity;

  useEffect(() => {
    const refresh = () => setAllOffers(loadOffers());
    refresh();
    window.addEventListener('poe-mirror-trader:tracker-changed', refresh);
    window.addEventListener('storage', refresh);
    const ticker = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => {
      window.removeEventListener('poe-mirror-trader:tracker-changed', refresh);
      window.removeEventListener('storage', refresh);
      window.clearInterval(ticker);
    };
  }, []);

  useEffect(() => {
    if (!bridge) return;
    const off = bridge.onWhisperLine((payload) => {
      const parsed = parseWhisperLine(payload.line);
      if (!parsed) return;
      const lineGame = payload.game ?? app.game;
      if (!parsed.item || parsed.priceAmount == null || !parsed.priceCurrency) {
        if (noteLogReply(lineGame, parsed.partner)) setAllOffers(loadOffers());
        return;
      }
      const offer = offerFromWhisper(parsed, lineGame, app.leagueFor(lineGame));
      if (!offer) return;
      const soldReply = alreadySoldCommand(offer, loadOffers(), loadSales(), app.settings.tradeMessageTemplates);
      const before = new Set(loadOffers().map((o) => o.id));
      if (soldReply) {
        const saved = addOffer({
          ...offer,
          status: 'declined',
          overlayDismissedAt: Date.now(),
          autoRepliedAt: Date.now(),
        });
        setAllOffers(loadOffers());
        // The trade overlay window is the single owner of automatic replies
        // in the desktop app; TrackerView only records the declined offer.
        void sendToGame(soldReply).then((result) => {
          if (result === 'sent') {
            pushToast(`Auto-replied to ${saved.buyer}: ${saved.item} has already sold.`, 'info', 'Already sold');
          } else if (result === 'copied') {
            pushToast(`Already-sold reply for ${saved.buyer} copied to clipboard.`, 'info', 'Already sold');
          } else {
            pushToast(`Could not send the already-sold reply to ${saved.buyer}.`, 'warning', 'Already sold');
          }
        });
        return;
      }
      const saved = addOffer(offer);
      if (!before.has(saved.id) && (saved.game !== app.game || saved.league !== app.league)) {
        app.switchToGame(saved.game, saved.league);
      }
    });
    const offEvent = bridge.onGameEvent((payload) => {
      const event = parseAreaEvent(payload.line);
      if (!event) return;
      const updated = applyLogAreaEvent(payload.game ?? app.game, event);
      if (!updated) return;
      setAllOffers(loadOffers());
      if (event.kind === 'joined') {
        pushToast(
          updated.status === 'trading'
            ? `${updated.buyer} joined the area - ready to trade.`
            : `${updated.buyer} joined the area.`,
          'success',
          'Trade request',
        );
      } else {
        pushToast(`${updated.buyer} left the area.`, 'info', 'Trade request');
      }
    });
    return () => {
      off();
      offEvent();
    };
  }, [bridge, app.game, app.league, app.leagueFor, app.settings.tradeMessageTemplates, app.switchToGame, pushToast]);

  useEffect(() => {
    if (bridge?.onTradeOverlayFocus) {
      return bridge.onTradeOverlayFocus((focused) => setWindowFocused(focused));
    }
    const onFocus = () => setWindowFocused(true);
    const onBlur = () => setWindowFocused(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, [bridge]);

  useEffect(() => {
    const now = Date.now();
    const expired = allOffers.filter((offer) => isExpiredTradeOffer(offer, now));
    if (!expired.length) return;
    for (const offer of expired) {
      updateOffer(
        offer.id,
        offer.status === 'completed' ? { overlayDismissedAt: now } : { status: 'declined', overlayDismissedAt: now },
      );
    }
    setAllOffers(loadOffers());
  }, [allOffers, nowTick]);

  useEffect(() => {
    if (!bridge) return;
    void bridge.setTradeOverlayLocked(locked).catch(() => undefined);
  }, [bridge, locked]);

  useEffect(() => {
    if (!bridge?.resizeTradeOverlay) return;
    if (isDot) {
      void bridge
        .resizeTradeOverlay(TRADE_OVERLAY_DOT_WINDOW_SIZE, TRADE_OVERLAY_DOT_WINDOW_SIZE)
        .catch(() => undefined);
      return;
    }
    const el = stackRef.current;
    if (!el) return;
    const resize = () => {
      // The stack contains the card plus any action notification below it, so
      // the native window grows/shrinks to keep both fully visible (8px top
      // padding + 1px bottom padding).
      const height = Math.ceil(el.getBoundingClientRect().height) + 9;
      void bridge.resizeTradeOverlay?.(TRADE_OVERLAY_WINDOW_WIDTH, height).catch(() => undefined);
    };
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [bridge, isDot]);

  async function runAction(offer: TradeOffer, actionId: TradeRequestActionId) {
    if (pending) return;
    const key = `${offer.id}:${actionId}`;
    setPending(key);
    try {
      const command = tradeActionCommand(offer, actionId, app.settings.tradeMessageTemplates);
      if (command) {
        const result = await sendToGame(command);
        if (result === 'failed') {
          pushToast('Could not copy or send the chat command.', 'error', 'Action failed');
          return;
        }
        if (result === 'sent') pushToast(`Sent "${command}".`, 'success');
        else pushToast(`Copied "${command}" - paste it in game chat.`, 'info', 'Command copied');
      }

      if (actionId === 'complete' && offer.direction === 'in') {
        let ov: ExchangeOverview | null =
          app.overview && app.overview.game === offer.game && app.overview.league === offer.league
            ? app.overview
            : null;
        if (!ov) {
          try {
            const data = await api.economy(offer.game, offer.league, 'Currency');
            if (data.kind === 'exchange') {
              ov = {
                game: data.game,
                league: data.league,
                primary: data.primary,
                secondary: data.secondary,
                rates: data.rates,
                items: data.items,
                fetchedAt: data.fetchedAt,
                stale: data.stale,
              };
            }
          } catch {
            // handled by the revenue check below
          }
        }
        const revenue = ov ? convertToPrimary(offer.priceAmount, offer.priceCurrency, ov) : null;
        const patch = tradeActionPatch(offer, actionId) ?? { status: 'completed', completedAt: Date.now() };
        const costPrimary = offer.costPrimary ?? 0;
        // Marking an item sold must always finish the request; only the
        // ledger entry depends on exchange rates being available.
        updateOffer(offer.id, { ...patch, costPrimary });
        if (revenue != null) {
          addSale({
            game: offer.game,
            league: offer.league,
            item: offer.item,
            quantity: 1,
            revenuePrimary: revenue,
            costPrimary,
            createdAt: Date.now(),
            note: `Buyer: ${offer.buyer}`,
          });
          pushToast(`Sale recorded: ${offer.item}.`, 'success', 'Marked sold');
        } else {
          pushToast(
            `Marked ${offer.item} as sold. Exchange rates are unavailable, so the sale was not added to the ledger.`,
            'warning',
            'Marked sold',
          );
        }
      } else if (actionId === 'complete' && offer.direction === 'out') {
        // Completing a purchase also sends the customizable Thank seller
        // message. Do not set thankedAt: the Completed state keeps its manual
        // Thank seller / Dismiss buttons untouched.
        const patch = tradeActionPatch(offer, actionId) ?? { status: 'completed', completedAt: Date.now() };
        updateOffer(offer.id, patch);
        setAllOffers(loadOffers());
        const thank = tradeActionCommand(offer, 'thank', app.settings.tradeMessageTemplates);
        const result = thank ? await sendToGame(thank) : 'failed';
        if (result === 'sent') pushToast('Marked as bought and thanked the seller.', 'success');
        else if (result === 'copied') pushToast('Marked as bought. Thank-you copied - paste it in game chat.', 'info');
        else pushToast('Marked as bought.', 'success');
      } else {
        const patch = tradeActionPatch(offer, actionId);
        if (patch) updateOffer(offer.id, patch);
        if (actionId === 'complete') pushToast('Marked as bought.', 'success');
        else if (actionId === 'decline') {
          pushToast(offer.direction === 'in' ? 'Request declined.' : 'Request cancelled.', 'info');
        } else if (actionId === 'thank') pushToast(`Thanked ${offer.buyer}.`, 'success');
        else if (actionId === 'dismiss') pushToast('Removed from the trade overlay.', 'info');
      }
      setAllOffers(loadOffers());
    } finally {
      setPending(null);
    }
  }

  const timeAgo = (ms: number) => relativeTime(new Date(ms).toISOString(), nowTick);
  const style = { '--trade-overlay-opacity': effectiveOpacity } as CSSProperties;

  if (isDot) {
    return (
      <div className="trade-overlay-root is-dot" style={style}>
        <button
          type="button"
          className={cx('trade-overlay__dot', offers.length > 0 && 'is-active')}
          onClick={() => app.updateSettings({ tradeOverlayDisplay: 'full' })}
          aria-label="Show trade overlay"
          title={
            offers.length > 0
              ? `Show trade overlay (${offers.length} request${offers.length === 1 ? '' : 's'})`
              : 'Show trade overlay'
          }
        >
          <span className="trade-overlay__dot-core" aria-hidden="true" />
        </button>
        <ToastHost />
      </div>
    );
  }

  return (
    <div
      className={cx(
        'trade-overlay-root',
        locked && 'is-locked',
        !windowFocused && 'is-blurred',
        offers.length === 0 && 'is-empty',
      )}
      style={style}
    >
      <div className="trade-overlay__stack" ref={stackRef}>
        <div className="trade-overlay__card">
          <header className={cx('trade-overlay__head', !locked && 'is-draggable')}>
            <GripVertical size={14} className="trade-overlay__grip" aria-hidden="true" />
            <BrandMark size={23} />
            <div className="trade-overlay__heading">
              <strong>TRADE REQUESTS</strong>
              <span>
                {offers.length === 0
                  ? 'In-person trades'
                  : `${activeCount} active${offers.length > activeCount ? ` - ${offers.length - activeCount} done` : ''}`}
              </span>
            </div>
            {offers.length > 0 && (
              <span
                className="trade-overlay__count"
                title={`${offers.length} request${offers.length === 1 ? '' : 's'} shown`}
              >
                {offers.length}
              </span>
            )}
            <button
              type="button"
              className="icon-btn icon-btn--sm"
              onClick={() => app.updateSettings({ tradeOverlayDisplay: 'dot' })}
              disabled={activeCount > 0}
              aria-label="Minimize trade overlay to dot"
              title={
                activeCount > 0
                  ? 'Active trade requests keep the overlay expanded'
                  : 'Minimize to a green dot (click the dot to reopen)'
              }
            >
              <Minimize2 size={13} />
            </button>
            <button
              type="button"
              className={cx('icon-btn icon-btn--sm', locked && 'is-active')}
              onClick={() => app.updateSettings({ tradeOverlayLocked: !locked })}
              aria-label={locked ? 'Unlock trade overlay position' : 'Lock trade overlay position'}
              title={
                locked
                  ? 'Unlock position so the overlay can be dragged'
                  : 'Lock position so the overlay cannot be dragged'
              }
            >
              {locked ? <Lock size={13} /> : <LockOpen size={13} />}
            </button>
            {bridge && (
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => bridge.hideTradeOverlay()}
                aria-label="Hide trade overlay"
                title="Hide the trade overlay (reopen it from the tray or Trade Tracker)"
              >
                <X size={14} />
              </button>
            )}
          </header>

          <div className="trade-overlay__list">
            {offers.length === 0 ? (
              <div className="trade-overlay__empty">
                <HandCoins size={22} />
                <strong>No active trade requests</strong>
                <span>
                  Incoming buyer whispers and outgoing trade whispers appear here automatically. Drag the header to move
                  it, or lock it in place.
                </span>
              </div>
            ) : (
              offers.map((offer) => {
                const incoming = offer.direction === 'in';
                const actions = tradeRequestActions(offer);
                const stale = isStaleTradeOffer(offer, latestOfferId, nowTick);
                return (
                  <article
                    key={offer.id}
                    className={cx(
                      'trade-request',
                      `trade-request--${offer.direction}`,
                      `trade-request--${offer.status}`,
                      stale && 'is-stale',
                      Boolean(offer.sample) && 'trade-request--sample',
                    )}
                  >
                    <div className="trade-request__head">
                      <span className={cx('direction-badge', incoming ? 'is-in' : 'is-out')}>
                        {incoming ? <ArrowDownLeft size={11} /> : <ArrowUpRight size={11} />}
                        {incoming ? 'Buyer' : 'You whispered'}
                      </span>
                      <strong className="trade-request__partner">{offer.buyer}</strong>
                      <span className="trade-request__price">
                        {offer.priceAmount > 0 ? formatPrice(offer.priceAmount, offer.priceCurrency) : 'No price'}
                      </span>
                    </div>
                    <div className="trade-request__item" title={offer.message}>
                      {offer.item}
                    </div>
                    <div className="trade-request__meta">
                      {offer.sample && (
                        <span className="sample-badge" title="Generated sample request">
                          SAMPLE
                        </span>
                      )}
                      <span className={cx('status-pill', `status-pill--${offer.status}`)}>
                        {offerStatusLabel(offer)}
                      </span>
                      <span>{timeAgo(offer.receivedAt)}</span>
                      {offer.leftAreaAt ? (
                        <span>left area {timeAgo(offer.leftAreaAt)}</span>
                      ) : offer.joinedAreaAt ? (
                        <span>in area {timeAgo(offer.joinedAreaAt)}</span>
                      ) : null}
                      {offer.lastReplyAt && <span>replied {timeAgo(offer.lastReplyAt)}</span>}
                      {offer.stillInterestedAt &&
                        (incoming ? (
                          <span>
                            asked if still interested in {offer.item} for{' '}
                            {formatPrice(offer.priceAmount, offer.priceCurrency)} - {timeAgo(offer.stillInterestedAt)}
                          </span>
                        ) : (
                          <span>
                            asked if {offer.item} for {formatPrice(offer.priceAmount, offer.priceCurrency)} is still
                            available - {timeAgo(offer.stillInterestedAt)}
                          </span>
                        ))}
                      {offer.thankedAt && <span>thanked</span>}
                    </div>
                    <div className="trade-request__actions">
                      {actions.map((action) => (
                        <button
                          key={action.id}
                          type="button"
                          className={cx('btn', 'btn--sm', toneClass(action.tone))}
                          onClick={() => void runAction(offer, action.id)}
                          disabled={Boolean(pending) || Boolean(action.disabled)}
                          title={action.title}
                        >
                          <ActionIcon id={action.id} />
                          {action.label}
                        </button>
                      ))}
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <footer className="trade-overlay__foot">
            <span>{locked ? 'Position locked' : 'Drag header to move'}</span>
            <span>
              Opacity is in{' '}
              <button
                type="button"
                className="trade-overlay__settings-link"
                onClick={() => {
                  if (bridge?.openSettings) void bridge.openSettings('overlay');
                  else window.location.assign('/?view=settings');
                }}
                title="Open Settings - Overlay & messages"
              >
                Settings
              </button>
            </span>
          </footer>
        </div>
        <ToastHost />
      </div>
    </div>
  );
}
