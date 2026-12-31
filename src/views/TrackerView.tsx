import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Copy,
  FlaskConical,
  HandCoins,
  Home,
  MonitorUp,
  Plus,
  ReceiptText,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { EmptyState } from '../components/Feedback';
import {
  convertToPrimary,
  cx,
  displayOptionsFor,
  formatAmount,
  formatDateTime,
  formatPrice,
  primaryToCurrency,
  shortCurrency,
} from '../core/format';
import {
  alreadySoldCommand,
  offerStatusLabel,
  sampleGenerationBlocked,
  tradeActionCommand,
} from '../core/tradeActions';
import { createSampleToken, randomizeSampleName, randomizeSampleText } from '../core/samples';
import type { GameId, SaleEntry, TradeOffer } from '../core/types';
import { parseAreaEvent, parseWhisperLine, offerFromWhisper } from '../core/whisper';
import { copyText, playAlertTone, sendToGame } from '../lib/clipboard';
import { desktop } from '../lib/desktop';
import {
  addOffer,
  addSale,
  applyLogAreaEvent,
  clearTracker,
  loadOffers,
  loadSales,
  noteLogReply,
  removeOffer,
  removeSale,
  setOfferStatus,
  updateOffer,
} from '../lib/tracker';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';

const DEMO_WHISPERS: Record<GameId, string[]> = {
  poe2: [
    '@From PMT_Kayn_User: Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Conquerors of Wraeclast (stash tab "sales"; position: left 7, top 7)',
    '@To PMT_Zephyr_User: Hi, I would like to buy your Wraithwail Crossbow listed for 15 exalted in Conquerors of Wraeclast',
    '@From PMT_Vaal_User: Hi, I would like to buy your Doom Loop Sapphire Ring listed for 12 divine in Conquerors of Wraeclast (stash tab "rings"; position: left 3, top 2)',
    '@To PMT_Exile_User: Hi, I would like to buy your Sinister Collar Amulet listed for 9 divine in Conquerors of Wraeclast',
    "@From PMT_Trade_User: Hi, I'd like to buy your 190 Chaos Orb for my 10 Divine Orb in Conquerors of Wraeclast",
    "@To PMT_BulkSeller_User: Hi, I'd like to buy your 10 Divine Orb for my 190 Chaos Orb in Conquerors of Wraeclast",
  ],
  poe1: [
    '@From PMT_Wraeclast_User: Hi, I would like to buy your Headhunter Leather Belt listed for 180 divine in Covens (stash tab "uniques"; position: left 2, top 4)',
    '@To PMT_Covens_User: Hi, I would like to buy your Headhunter Leather Belt listed for 175 divine in Covens',
    '@From PMT_Mageblood_User: Hi, I would like to buy your Doom Loop Opal Ring listed for 8 divine in Covens (stash tab "dump"; position: left 5, top 1)',
    '@To PMT_Exile_User: Hi, I would like to buy your Stygian Vise listed for 4 divine in Covens',
    "@From PMT_BulkBuyer_User: Hi, I'd like to buy your 190 Chaos Orb for my 10 Divine Orb in Covens",
  ],
};

/** Completed sale/purchase samples added after the active sample whispers. */
const DEMO_COMPLETED_OFFERS: Record<
  GameId,
  Array<Pick<TradeOffer, 'direction' | 'buyer' | 'item' | 'priceAmount' | 'priceCurrency' | 'message'>>
> = {
  poe2: [
    {
      direction: 'in',
      buyer: 'PMT_SampleBuyer_User',
      item: 'Headhunter Heavy Belt',
      priceAmount: 280,
      priceCurrency: 'divine',
      message:
        '@From PMT_SampleBuyer_User: Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Conquerors of Wraeclast',
    },
    {
      direction: 'out',
      buyer: 'PMT_SampleSeller_User',
      item: 'Wraithwail Crossbow',
      priceAmount: 15,
      priceCurrency: 'exalted',
      message:
        '@To PMT_SampleSeller_User: Hi, I would like to buy your Wraithwail Crossbow listed for 15 exalted in Conquerors of Wraeclast',
    },
  ],
  poe1: [
    {
      direction: 'in',
      buyer: 'PMT_SampleBuyer_User',
      item: 'Headhunter Leather Belt',
      priceAmount: 180,
      priceCurrency: 'divine',
      message:
        '@From PMT_SampleBuyer_User: Hi, I would like to buy your Headhunter Leather Belt listed for 180 divine in Covens',
    },
    {
      direction: 'out',
      buyer: 'PMT_SampleSeller_User',
      item: 'Headhunter Leather Belt',
      priceAmount: 175,
      priceCurrency: 'divine',
      message:
        '@To PMT_SampleSeller_User: Hi, I would like to buy your Headhunter Leather Belt listed for 175 divine in Covens',
    },
  ],
};

type TabId = 'active' | 'history' | 'all';

export function TrackerView() {
  const app = useApp();
  const { game, league, overview } = app;
  const { pushToast } = useToast();
  const [offers, setOffers] = useState<TradeOffer[]>(() => loadOffers());
  const [sales, setSales] = useState<SaleEntry[]>(() => loadSales());
  const [tab, setTab] = useState<TabId>('active');
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [showSale, setShowSale] = useState(false);
  const [costDrafts, setCostDrafts] = useState<Record<string, string>>({});

  const displayCurrency = app.displayCurrencyFor(game);
  const activeOverview = overview && overview.game === game ? overview : null;
  const bridge = desktop();

  // Sale form state
  const [saleItem, setSaleItem] = useState('');
  const [saleQty, setSaleQty] = useState('1');
  const [saleRevenue, setSaleRevenue] = useState('');
  const [saleRevenueCur, setSaleRevenueCur] = useState(game === 'poe1' ? 'chaos' : 'divine');
  const [saleCost, setSaleCost] = useState('');
  const [saleCostCur, setSaleCostCur] = useState(game === 'poe1' ? 'chaos' : 'divine');
  const currencyOptions = displayOptionsFor(game);

  useEffect(() => {
    if (currencyOptions.includes(saleRevenueCur)) return;
    const fallback = currencyOptions[0];
    setSaleRevenueCur(fallback);
    setSaleCostCur(fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  const refresh = () => {
    setOffers(loadOffers());
    setSales(loadSales());
  };

  useEffect(() => {
    refresh();
    const onChange = () => refresh();
    window.addEventListener('poe-mirror-trader:tracker-changed', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('poe-mirror-trader:tracker-changed', onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  const intakeLineRef = useRef<(line: string, lineGame?: GameId, sample?: boolean) => void>(() => undefined);
  intakeLineRef.current = (line: string, lineGame?: GameId, sample = false) => {
    const parsed = parseWhisperLine(line);
    if (!parsed) return;
    if (!parsed.item || parsed.priceAmount == null || !parsed.priceCurrency) {
      if (noteLogReply(lineGame ?? game, parsed.partner)) refresh();
      return;
    }
    const offer = offerFromWhisper(parsed, lineGame ?? game, app.leagueFor(lineGame ?? game));
    if (!offer) return;
    if (sample) offer.sample = true;
    const soldReply =
      !sample && offer.direction === 'in'
        ? alreadySoldCommand(offer, loadOffers(), loadSales(), app.settings.tradeMessageTemplates)
        : null;
    const before = new Set(loadOffers().map((o) => o.id));
    const saved = addOffer(
      soldReply ? { ...offer, status: 'declined', overlayDismissedAt: Date.now(), autoRepliedAt: Date.now() } : offer,
    );
    const after = loadOffers();
    if (!before.has(saved.id)) {
      setOffers(after);
      if (soldReply) {
        // In the desktop app TradeOverlayView owns sending the auto-reply so
        // the two windows never send it twice. Browser preview handles it here.
        if (!bridge && saved.autoRepliedAt) {
          void sendToGame(soldReply).then((result) => {
            if (result === 'copied') {
              pushToast(`Already-sold reply for ${saved.buyer} copied to clipboard.`, 'info', 'Already sold');
            } else if (result === 'failed') {
              pushToast(`Could not copy the already-sold reply for ${saved.buyer}.`, 'warning', 'Already sold');
            }
          });
        }
        pushToast(`${saved.buyer}: ${saved.item} was already sold - auto-reply prepared.`, 'info', 'Already sold');
        return;
      }
      if (saved.game !== game || saved.league !== league) app.switchToGame(saved.game, saved.league);
      if (app.settings.soundAlerts) playAlertTone();
      pushToast(
        `${offer.buyer}: ${offer.item} · ${formatAmount(offer.priceAmount)} ${shortCurrency(offer.priceCurrency)}`,
        'success',
        sample ? 'Sample trade whisper' : 'New trade whisper',
      );
    }
  };

  useEffect(() => {
    const off = bridge?.onWhisperLine((payload) => {
      intakeLineRef.current(payload.line, payload.game);
    });
    const offEvent = bridge?.onGameEvent((payload) => {
      const event = parseAreaEvent(payload.line);
      if (!event) return;
      const updated = applyLogAreaEvent(payload.game ?? game, event);
      if (!updated) return;
      refresh();
      pushToast(
        event.kind === 'joined'
          ? `${updated.buyer} joined the area${updated.status === 'trading' ? ' - ready to trade' : ''}.`
          : `${updated.buyer} left the area.`,
        event.kind === 'joined' ? 'success' : 'info',
        'Trade request',
      );
    });
    return () => {
      off?.();
      offEvent?.();
    };
  }, [bridge, game, pushToast]);

  const currentOffers = useMemo(
    () => offers.filter((o) => o.game === game && o.league === league),
    [offers, game, league],
  );
  const hidden = offers.length - currentOffers.length;

  const active = currentOffers.filter((o) => o.status === 'new' || o.status === 'invited' || o.status === 'trading');
  const history = currentOffers.filter((o) => o.status === 'completed' || o.status === 'declined');
  const visible = tab === 'active' ? active : tab === 'history' ? history : currentOffers;

  const currentSales = useMemo(
    () => sales.filter((s) => s.game === game && s.league === league),
    [sales, game, league],
  );

  const stats = useMemo(() => {
    const revenue = currentSales.reduce((a, s) => a + s.revenuePrimary, 0);
    const cost = currentSales.reduce((a, s) => a + s.costPrimary, 0);
    return {
      count: currentSales.length,
      revenue,
      cost,
      profit: revenue - cost,
      margin: revenue > 0 ? ((revenue - cost) / revenue) * 100 : 0,
      awaiting: active.length,
    };
  }, [currentSales, active.length]);

  const toDisplay = (primary: number | null): string => {
    if (primary == null) return '—';
    const disp = activeOverview ? primaryToCurrency(primary, displayCurrency, activeOverview) : null;
    return `${formatAmount(disp ?? primary)} ${shortCurrency(disp != null ? displayCurrency : (activeOverview?.primary ?? displayCurrency))}`;
  };

  const offerPrimary = (offer: TradeOffer): number | null => {
    if (offer.priceAmount <= 0 || !offer.priceCurrency) return null;
    return activeOverview ? convertToPrimary(offer.priceAmount, offer.priceCurrency, activeOverview) : null;
  };

  async function sendAction(offer: TradeOffer, action: 'invite' | 'hideout' | 'trade' | 'decline' | 'thanks' | 'copy') {
    const commands: Record<string, string> = {
      invite: `/invite ${offer.buyer}`,
      hideout: `/hideout ${offer.buyer}`,
      trade: `/tradewith ${offer.buyer}`,
      thanks: `@${offer.buyer} ty`,
    };
    if (action === 'copy') {
      const ok = await copyText(offer.message);
      pushToast(ok ? 'Whisper copied.' : 'Could not copy whisper.', ok ? 'success' : 'error');
      return;
    }
    if (action === 'decline') {
      setOfferStatus(offer.id, 'declined');
      refresh();
      pushToast(`${offer.buyer} moved to declined.`, 'info');
      return;
    }
    const text = commands[action];
    const res = await sendToGame(text);
    if (action === 'invite') setOfferStatus(offer.id, 'invited');
    if (action === 'trade') setOfferStatus(offer.id, 'trading');
    refresh();
    if (res === 'sent') pushToast(`Sent “${text}” to game chat.`, 'success');
    else if (res === 'copied')
      pushToast(`Copied “${text}”. The desktop app types it into chat for you.`, 'info', 'Copied command');
    else pushToast('Could not copy the command.', 'error');
  }

  function costFor(offer: TradeOffer): number {
    const draft = costDrafts[offer.id];
    if (draft != null && draft.trim() !== '') {
      const n = convertToPrimary(Number(draft), displayCurrency, activeOverview);
      if (n != null && Number.isFinite(n)) return n;
    }
    return offer.costPrimary ?? 0;
  }

  async function completeOffer(offer: TradeOffer) {
    if (offer.direction === 'out') {
      updateOffer(offer.id, { status: 'completed', completedAt: Date.now() });
      refresh();
      const thank = tradeActionCommand(offer, 'thank', app.settings.tradeMessageTemplates);
      const res = thank ? await sendToGame(thank) : 'failed';
      if (res === 'sent') pushToast('Marked as bought and thanked the seller.', 'success');
      else if (res === 'copied') pushToast('Marked as bought. Thank-you copied - paste it in game chat.', 'info');
      else pushToast('Marked as bought.', 'success');
      return;
    }
    const revenue = offerPrimary(offer);
    const cost = costFor(offer);
    // Marking an item sold must always complete the request; the sale ledger
    // entry is only possible when exchange rates are available.
    updateOffer(offer.id, { status: 'completed', completedAt: Date.now(), costPrimary: cost });
    if (revenue != null) {
      addSale({
        game: offer.game,
        league: offer.league,
        item: offer.item,
        quantity: 1,
        revenuePrimary: revenue,
        costPrimary: cost,
        createdAt: Date.now(),
        note: `Buyer: ${offer.buyer}`,
      });
      refresh();
      pushToast(`Sale recorded: ${offer.item}.`, 'success', 'Marked as sold');
    } else {
      refresh();
      pushToast(
        `Marked ${offer.item} as sold. Exchange rates are unavailable, so the sale was not added to the ledger.`,
        'warning',
        'Marked as sold',
      );
    }
  }

  const sampleLimit = DEMO_WHISPERS[game].length + DEMO_COMPLETED_OFFERS[game].length;
  const sampleBlock = sampleGenerationBlocked(offers, sampleLimit, game);
  const simulateDisabled = sampleBlock !== null;
  const simulateTitle =
    sampleBlock === 'real-active'
      ? 'Simulate whisper is unavailable while you have real active trade requests'
      : sampleBlock === 'sample-limit'
        ? `Sample limit reached (${sampleLimit} simulated messages for this game)`
        : 'Add a realistic test whisper to try the pipeline';

  function simulateWhisper() {
    const liveOffers = loadOffers();
    const blocked = sampleGenerationBlocked(liveOffers, sampleLimit, game);
    if (blocked) {
      refresh();
      if (blocked === 'real-active') {
        pushToast('Simulate whisper is disabled while you have real active trade requests.', 'info');
      } else {
        pushToast(`Sample limit reached (${sampleLimit} simulated messages for this game).`, 'info');
      }
      return;
    }
    const list = DEMO_WHISPERS[game];
    const index = liveOffers.filter((offer) => offer.sample && offer.game === game).length;
    if (index < list.length) {
      intakeLineRef.current(randomizeSampleText(list[index]), game, true);
      if (tab !== 'active') setTab('active');
      return;
    }
    const completedSamples = DEMO_COMPLETED_OFFERS[game];
    const sample = completedSamples[index - list.length];
    if (!sample) return;
    const now = Date.now();
    const token = createSampleToken();
    const buyer = randomizeSampleName(sample.buyer, token);
    const message = randomizeSampleText(sample.message, token);
    addOffer({
      ...sample,
      buyer,
      message,
      game,
      league: app.leagueFor(game),
      receivedAt: now,
      status: 'completed',
      completedAt: now,
      source: 'log',
      sample: true,
    });
    refresh();
    setTab('history');
    pushToast(`${buyer}: ${sample.item} - completed sample`, 'success', 'Sample completed sale');
  }

  function pasteWhisper() {
    const text = pasteText.trim();
    if (!text) return;
    let added = 0;
    for (const line of text.split(/\r?\n/)) {
      const parsed = parseWhisperLine(line);
      if (!parsed?.item || parsed.priceAmount == null) continue;
      const offer = offerFromWhisper(parsed, game, league);
      if (offer) {
        addOffer(offer);
        added++;
      }
    }
    refresh();
    if (added) {
      setPasteText('');
      setShowPaste(false);
      setTab('active');
      pushToast(`Added ${added} trade whisper${added === 1 ? '' : 's'}.`, 'success');
    } else {
      pushToast('No trade whisper pattern found. Paste a full @From … trade message.', 'warning');
    }
  }

  function submitSale() {
    if (!saleItem.trim()) {
      pushToast('Enter the item you sold.', 'warning');
      return;
    }
    if (!activeOverview) {
      pushToast('Wait for exchange rates to load, then try again.', 'warning');
      return;
    }
    const qty = Math.max(1, Math.floor(Number(saleQty) || 1));
    const revenuePrimary = convertToPrimary(Number(saleRevenue), saleRevenueCur, activeOverview);
    const costPrimary = convertToPrimary(Number(saleCost || 0), saleCostCur, activeOverview);
    if (revenuePrimary == null || costPrimary == null) {
      pushToast('Enter valid revenue and cost amounts.', 'warning');
      return;
    }
    addSale({
      game,
      league,
      item: saleItem.trim(),
      quantity: qty,
      revenuePrimary,
      costPrimary,
      createdAt: Date.now(),
    });
    refresh();
    setSaleItem('');
    setSaleRevenue('');
    setSaleCost('');
    setSaleQty('1');
    setShowSale(false);
    pushToast('Sale added to your ledger.', 'success');
  }

  function clearAll() {
    clearTracker();
    refresh();
    pushToast('Trade Tracker history cleared.', 'info');
  }

  return (
    <div className="tracker-view">
      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-card__label">
            <Clock3 size={14} /> Awaiting trade
          </div>
          <div className="stat-card__value">{stats.awaiting}</div>
          <div className="stat-card__hint">active whispers in {league}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">
            <HandCoins size={14} /> Sales recorded
          </div>
          <div className="stat-card__value">{stats.count}</div>
          <div className="stat-card__hint">completed in this league</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">
            <ReceiptText size={14} /> Revenue
          </div>
          <div className="stat-card__value">{toDisplay(stats.revenue)}</div>
          <div className="stat-card__hint">cost {toDisplay(stats.cost)}</div>
        </div>
        <div className={cx('stat-card', stats.count > 0 && (stats.profit >= 0 ? 'stat-card--up' : 'stat-card--down'))}>
          <div className="stat-card__label">
            <ArrowUpRight size={14} /> Net profit
          </div>
          <div className="stat-card__value">
            {stats.profit >= 0 ? '+' : ''}
            {toDisplay(stats.profit)}
          </div>
          <div className="stat-card__hint">
            {stats.count > 0
              ? `${stats.margin >= 0 ? '+' : ''}${stats.margin.toFixed(1)}% margin`
              : 'record a sale to start tracking P/L'}
          </div>
        </div>
      </div>

      <div className="tracker-grid">
        <section className="panel offers-pipeline">
          <div className="panel__head">
            <div>
              <span className="eyebrow">
                {game === 'poe1' ? 'Path of Exile' : 'Path of Exile 2'} · {league}
              </span>
              <h2>Trade pipeline</h2>
            </div>
            <div className="pipeline-tools">
              <button
                type="button"
                className="btn btn--outline btn--sm"
                onClick={() => {
                  if (bridge) void bridge.toggleTradeOverlay();
                  else
                    window.open(
                      `${window.location.origin}/?tradeOverlay=1`,
                      '_blank',
                      'popup=yes,width=420,height=720',
                    );
                }}
                title="Show or hide the separate movable in-person trade requests overlay"
              >
                <MonitorUp size={14} /> Trade overlay
              </button>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                onClick={simulateWhisper}
                disabled={simulateDisabled}
                title={simulateTitle}
              >
                <FlaskConical size={14} /> Simulate whisper
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowPaste((v) => !v)}>
                <Plus size={14} /> Paste whisper
              </button>
            </div>
          </div>

          <div className={cx('log-status', bridge ? 'log-status--live' : 'log-status--web')}>
            {bridge ? (
              <>
                <span className="status-dot online" /> Listening to Client.txt — trade whispers appear here
                automatically.
              </>
            ) : (
              <>
                <span className="status-dot afk" /> Browser preview: use <strong>Simulate whisper</strong> or paste a
                whisper. The desktop app tails Client.txt and captures buyers automatically.
              </>
            )}
          </div>

          {showPaste && (
            <div className="paste-box paste-box--small">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={3}
                spellCheck={false}
                placeholder="Paste a trade whisper, e.g. @From Buyer: Hi, I would like to buy your … listed for 10 divine in …"
              />
              <div className="paste-box__actions">
                <button type="button" className="btn btn--gold btn--sm" onClick={pasteWhisper}>
                  Add to pipeline
                </button>
                <span className="paste-box__hint">Full @From lines work best.</span>
              </div>
            </div>
          )}

          <div className="pipeline-tabs" role="tablist">
            {(
              [
                ['active', `Active (${active.length})`],
                ['history', `History (${history.length})`],
                ['all', `All (${currentOffers.length})`],
              ] as Array<[TabId, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={cx('pipeline-tab', tab === id && 'is-active')}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
            {currentOffers.length > 0 && (
              <button
                type="button"
                className="text-btn pipeline-clear"
                onClick={clearAll}
                title="Remove all offers and sales"
              >
                <Trash2 size={12} /> Clear tracker
              </button>
            )}
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={<HandCoins size={26} />}
              title={
                tab === 'history'
                  ? 'No completed or declined trades yet'
                  : tab === 'all'
                    ? 'No trade whispers yet'
                    : 'No active buyers'
              }
              description={
                tab === 'active'
                  ? 'When a buyer whispers you, their offer lands here. Invite, trade and mark sold with one click, and PoE Mirror Trader records the sale.'
                  : 'Trade activity for this league will show up here.'
              }
            >
              <button
                type="button"
                className="btn btn--gold btn--sm"
                onClick={simulateWhisper}
                disabled={simulateDisabled}
                title={simulateTitle}
              >
                <FlaskConical size={14} /> Try a sample whisper
              </button>
            </EmptyState>
          ) : (
            <div className="offer-cards">
              {visible.map((offer) => {
                const primary = offerPrimary(offer);
                const display =
                  primary != null && activeOverview
                    ? primaryToCurrency(primary, displayCurrency, activeOverview)
                    : null;
                const isIncoming = offer.direction === 'in';
                const costDisplay =
                  activeOverview && offer.costPrimary
                    ? primaryToCurrency(offer.costPrimary, displayCurrency, activeOverview)
                    : null;
                return (
                  <article
                    key={offer.id}
                    className={cx('offer-card', `offer-card--${offer.status}`, Boolean(offer.sample) && 'is-sample')}
                  >
                    <div className="offer-card__head">
                      <div className="offer-card__who">
                        <span className={cx('direction-badge', isIncoming ? 'is-in' : 'is-out')}>
                          {isIncoming ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}
                          {isIncoming ? 'Buyer' : 'You whispered'}
                        </span>
                        {offer.sample && (
                          <span className="sample-badge" title="Generated sample request">
                            SAMPLE
                          </span>
                        )}
                        <strong>{offer.buyer}</strong>
                        <span className="offer-card__time">
                          <Clock3 size={12} /> {formatDateTime(offer.receivedAt)}
                        </span>
                      </div>
                      <div className="offer-card__status">
                        <span className={cx('status-pill', `status-pill--${offer.status}`)}>
                          {offerStatusLabel(offer)}
                        </span>
                        <button
                          type="button"
                          className="icon-btn icon-btn--sm"
                          onClick={() => {
                            removeOffer(offer.id);
                            refresh();
                          }}
                          title="Remove from pipeline"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="offer-card__body">
                      <div className="offer-card__item">
                        <div className="offer-card__item-name">{offer.item}</div>
                        <div className="offer-card__message" title={offer.message}>
                          {offer.message}
                        </div>
                        {(offer.joinedAreaAt || offer.leftAreaAt || offer.lastReplyAt) && (
                          <div className="offer-card__event">
                            {offer.leftAreaAt
                              ? `Left area ${formatDateTime(offer.leftAreaAt)}`
                              : offer.joinedAreaAt
                                ? `In area ${formatDateTime(offer.joinedAreaAt)}`
                                : ''}
                            {offer.lastReplyAt
                              ? `${offer.leftAreaAt || offer.joinedAreaAt ? ' - ' : ''}Replied ${formatDateTime(offer.lastReplyAt)}`
                              : ''}
                          </div>
                        )}
                        {offer.autoRepliedAt && (
                          <div className="offer-card__event">
                            Auto-replied: item already sold - {formatDateTime(offer.autoRepliedAt)}
                          </div>
                        )}
                        {offer.stillInterestedAt && (
                          <div className="offer-card__still">
                            {isIncoming
                              ? `Asked if still interested in ${offer.item} for ${formatPrice(offer.priceAmount, offer.priceCurrency)}`
                              : `Asked if ${offer.item} for ${formatPrice(offer.priceAmount, offer.priceCurrency)} is still available`}{' '}
                            - {formatDateTime(offer.stillInterestedAt)}
                          </div>
                        )}
                      </div>
                      <div className="offer-card__price">
                        <div className="offer-card__price-main">
                          {display != null
                            ? `${formatAmount(display)} ${shortCurrency(displayCurrency)}`
                            : `${formatAmount(offer.priceAmount)} ${shortCurrency(offer.priceCurrency)}`}
                        </div>
                        <div className="offer-card__price-sub">
                          {primary != null
                            ? `≈ ${formatAmount(primary)} ${shortCurrency(activeOverview?.primary ?? '')}`
                            : `raw ${formatAmount(offer.priceAmount)} ${shortCurrency(offer.priceCurrency)}`}
                        </div>
                      </div>
                    </div>

                    {isIncoming && offer.status !== 'completed' && offer.status !== 'declined' && (
                      <div className="offer-card__cost">
                        <label>
                          <span>Cost basis ({shortCurrency(displayCurrency)})</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={costDrafts[offer.id] ?? ''}
                            onChange={(e) => setCostDrafts((prev) => ({ ...prev, [offer.id]: e.target.value }))}
                            placeholder={
                              offer.costPrimary
                                ? formatAmount(
                                    activeOverview
                                      ? (primaryToCurrency(offer.costPrimary, displayCurrency, activeOverview) ??
                                          offer.costPrimary)
                                      : offer.costPrimary,
                                  )
                                : '0'
                            }
                          />
                        </label>
                        {offer.costPrimary != null && costDisplay != null && (
                          <span className="offer-card__cost-saved">
                            saved cost {formatAmount(costDisplay)} {shortCurrency(displayCurrency)}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="offer-card__actions">
                      {offer.status === 'new' && (
                        <>
                          <button
                            type="button"
                            className="btn btn--gold btn--sm"
                            onClick={() => void sendAction(offer, 'invite')}
                          >
                            <UserPlus size={13} /> Invite
                          </button>
                          <button
                            type="button"
                            className="btn btn--outline btn--sm"
                            onClick={() => void sendAction(offer, 'hideout')}
                          >
                            <Home size={13} /> Hideout
                          </button>
                        </>
                      )}
                      {offer.status === 'invited' && (
                        <>
                          <button
                            type="button"
                            className="btn btn--gold btn--sm"
                            onClick={() => void sendAction(offer, 'trade')}
                          >
                            <HandCoins size={13} /> Trade
                          </button>
                          <button
                            type="button"
                            className="btn btn--outline btn--sm"
                            onClick={() => void sendAction(offer, 'hideout')}
                          >
                            <Home size={13} /> Hideout
                          </button>
                        </>
                      )}
                      {offer.status === 'trading' && isIncoming && (
                        <button
                          type="button"
                          className="btn btn--gold btn--sm"
                          onClick={() => void completeOffer(offer)}
                        >
                          <CheckCircle2 size={13} /> Mark sold
                        </button>
                      )}
                      {offer.status === 'trading' && !isIncoming && (
                        <button
                          type="button"
                          className="btn btn--gold btn--sm"
                          onClick={() => void completeOffer(offer)}
                        >
                          <CheckCircle2 size={13} /> Mark bought
                        </button>
                      )}
                      {(offer.status === 'new' || offer.status === 'invited' || offer.status === 'trading') && (
                        <>
                          {isIncoming && offer.status !== 'trading' && (
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => void completeOffer(offer)}
                              title="Skip the pipeline and record the sale now"
                            >
                              <CheckCircle2 size={13} /> Sold
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => void sendAction(offer, 'copy')}
                          >
                            <Copy size={13} /> Copy
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm btn--danger-text"
                            onClick={() => void sendAction(offer, 'decline')}
                          >
                            <XCircle size={13} /> Decline
                          </button>
                        </>
                      )}
                      {offer.status === 'completed' && (
                        <span className="offer-card__done">
                          <CheckCircle2 size={14} />
                          {isIncoming
                            ? `Recorded sale · profit ${toDisplay((primary ?? 0) - (offer.costPrimary ?? 0))}`
                            : 'Marked as bought'}
                        </span>
                      )}
                      {offer.status === 'declined' && (
                        <span className="offer-card__done offer-card__done--muted">Declined</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {hidden > 0 && (
            <p className="panel-footnote">
              {hidden} offer{hidden === 1 ? '' : 's'} from other leagues or games {hidden === 1 ? 'is' : 'are'} hidden.
              Switch league or game to view {hidden === 1 ? 'it' : 'them'}.
            </p>
          )}
        </section>

        <aside className="tracker-side">
          <section className="panel ledger-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Sales ledger</span>
                <h2>
                  {currentSales.length} sale{currentSales.length === 1 ? '' : 's'}
                </h2>
              </div>
              <button type="button" className="btn btn--gold btn--sm" onClick={() => setShowSale((v) => !v)}>
                <Plus size={14} /> Log sale
              </button>
            </div>

            {showSale && (
              <div className="sale-form">
                <label className="field">
                  <span>Item sold</span>
                  <input
                    value={saleItem}
                    onChange={(e) => setSaleItem(e.target.value)}
                    placeholder="e.g. Headhunter, 20 Divine Orbs"
                  />
                </label>
                <div className="form-grid form-grid--sale">
                  <label className="field">
                    <span>Qty</span>
                    <input type="number" min={1} value={saleQty} onChange={(e) => setSaleQty(e.target.value)} />
                  </label>
                  <label className="field">
                    <span>Revenue</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={saleRevenue}
                      onChange={(e) => setSaleRevenue(e.target.value)}
                      placeholder="0"
                    />
                  </label>
                  <label className="field">
                    <span>Revenue currency</span>
                    <select value={saleRevenueCur} onChange={(e) => setSaleRevenueCur(e.target.value)}>
                      {currencyOptions.map((c) => (
                        <option key={c} value={c}>
                          {shortCurrency(c)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Cost</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={saleCost}
                      onChange={(e) => setSaleCost(e.target.value)}
                      placeholder="0"
                    />
                  </label>
                  <label className="field">
                    <span>Cost currency</span>
                    <select value={saleCostCur} onChange={(e) => setSaleCostCur(e.target.value)}>
                      {currencyOptions.map((c) => (
                        <option key={c} value={c}>
                          {shortCurrency(c)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="sale-form__actions">
                  <button type="button" className="btn btn--gold btn--sm" onClick={submitSale}>
                    <ReceiptText size={14} /> Add to ledger
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowSale(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {currentSales.length === 0 ? (
              <EmptyState
                className="empty-state--compact"
                icon={<ReceiptText size={22} />}
                title="No sales logged yet"
                description="Mark an incoming buyer as sold, or log a sale manually with its cost basis to see profit."
              />
            ) : (
              <div className="ledger-list">
                {currentSales.map((sale) => {
                  const profit = sale.revenuePrimary - sale.costPrimary;
                  const profitDisplay = activeOverview
                    ? primaryToCurrency(profit, displayCurrency, activeOverview)
                    : null;
                  return (
                    <div className="ledger-row" key={sale.id}>
                      <div className="ledger-row__main">
                        <div className="ledger-row__item">
                          {sale.item}
                          {sale.quantity > 1 && <span className="mini-badge">×{sale.quantity}</span>}
                        </div>
                        <div className="ledger-row__meta">
                          {formatDateTime(sale.createdAt)}
                          {sale.note ? ` · ${sale.note}` : ''}
                        </div>
                      </div>
                      <div className="ledger-row__numbers">
                        <div className="ledger-row__revenue">{toDisplay(sale.revenuePrimary)}</div>
                        <div className="ledger-row__cost">cost {toDisplay(sale.costPrimary)}</div>
                      </div>
                      <div
                        className={cx('ledger-row__profit', profit >= 0 ? 'is-up' : 'is-down')}
                        title="Revenue minus cost basis"
                      >
                        {profit >= 0 ? '+' : ''}
                        {profitDisplay != null
                          ? `${formatAmount(profitDisplay)} ${shortCurrency(displayCurrency)}`
                          : `${formatAmount(profit)} ${shortCurrency(activeOverview?.primary ?? '')}`}
                      </div>
                      <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        onClick={() => {
                          removeSale(sale.id);
                          refresh();
                        }}
                        title="Delete sale"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel macro-tips-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Good to know</span>
                <h2>How tracking works</h2>
              </div>
            </div>
            <ul className="tip-list">
              <li>
                <strong>Whispers are read locally.</strong> The desktop app tails <code>Client.txt</code> and never
                uploads its contents. Only the trade whisper portion is parsed.
              </li>
              <li>
                <strong>Cost basis is optional.</strong> Leave it empty when you only want revenue; add it before
                marking sold for accurate profit and margin.
              </li>
              <li>
                <strong>Pipeline actions are one key press each.</strong> Invite, hideout and trade copy/send a single
                chat command — no automation loops, in line with GGG’s third-party policy.
              </li>
              <li>
                <strong>Browser preview:</strong> commands are copied to your clipboard. In the desktop app they are
                typed into game chat for you.
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
