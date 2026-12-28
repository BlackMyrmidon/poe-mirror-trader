import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  BookOpen,
  CheckCircle2,
  ClipboardPaste,
  Clock3,
  Copy,
  ExternalLink,
  HandCoins,
  Home,
  MonitorUp,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import { EmptyState, Spinner, ToastHost } from '../components/Feedback';
import { ListingCard } from '../components/ListingCard';
import { LookupCard } from '../components/LookupCard';
import { Sparkline } from '../components/Sparkline';
import { BrandMark } from '../components/Brand';
import { withResolvedBaseType } from '../core/baseTypes';
import { GAMES, KIND_LABEL, LISTING_TYPES, tradeWebUrl } from '../core/constants';
import { formatDerivedValue } from '../core/equipmentFilters';
import {
  adaptivePrice,
  convertCurrency,
  convertToPrimary,
  cx,
  findExchangeMatch,
  formatAmount,
  formatClock,
  formatPrice,
  formatSignedPercent,
  priceInCurrency,
  primaryToCurrency,
  shortCurrency,
} from '../core/format';
import { parseItem } from '../core/itemParser';
import { buildLookupLinks } from '../core/lookup';
import {
  estimateFromExchange,
  estimateFromListings,
  priceListings,
  withDisplayValues,
  type PriceEstimate,
  type PricedListing,
} from '../core/pricing';
import { SAMPLE_ITEMS } from '../core/sampleItems';
import { applyTolerance, buildStatFilters, toleranceMinimum } from '../core/stats';
import { buildTradeQuery } from '../core/tradeQuery';
import type {
  GameId,
  ListingType,
  LiveEvent,
  ParsedItem,
  ProfileId,
  RateLimitInfo,
  StatFilter,
  TradeListing,
  TradeOffer,
  TradeQuery,
} from '../core/types';
import { parseWhisperLine, offerFromWhisper, defaultMacros } from '../core/whisper';
import { api, liveEventsUrl } from '../lib/api';
import { copyText, playAlertTone, readClipboardText, sendToGame } from '../lib/clipboard';
import { copyItemForCraftOfExile, looksLikeAdvancedItemText } from '../lib/craft';
import { desktop } from '../lib/desktop';
import { openExternalUrl } from '../lib/external';
import { readStored } from '../lib/storage';
import { loadOffers, addOffer, addSale, setOfferStatus, updateOffer } from '../lib/tracker';
import { useApp } from '../state/AppContext';
import { loadTradeBaseTypes, loadTradeStats } from '../state/PriceCheckContext';

type HudTab = 'price' | 'alerts' | 'trades' | 'tools';

interface OverlayProps {
  mode: 'preview' | 'desktop';
  onClose?: () => void;
}

interface QuickState {
  parsed: ParsedItem | null;
  error: string | null;
  stage: 'idle' | 'parsing' | 'searching' | 'fetching' | 'done' | 'error';
  filters: StatFilter[];
  profile: ProfileId;
  /** Active quick-range percentage (75/80/85/90/100), or null for custom/default ranges. */
  tolerance: number | null;
  /** True when an affix checkbox or min/max box was edited but not searched yet. */
  isDirty: boolean;
  listings: TradeListing[];
  total: number | null;
  queryId: string | null;
  query: TradeQuery | null;
  rateLimit?: RateLimitInfo;
  rawText: string;
}

const TOLERANCE_OPTIONS = [75, 80, 85, 90, 100] as const;

interface WatchUi {
  id: string;
  label: string;
  game: GameId;
  league: string;
  total: number;
  hits: number;
  error?: string;
  es?: EventSource;
}

interface WatchHit {
  key: string;
  game: GameId;
  league: string;
  listing: TradeListing;
  at: number;
}

interface LookupState {
  open: boolean;
  item: ParsedItem | null;
  error: string | null;
  /** True when the overlay was opened just for this lookup (Ctrl + Q from the game). */
  primary: boolean;
}

const EMPTY_LOOKUP: LookupState = { open: false, item: null, error: null, primary: false };

function emptyQuick(): QuickState {
  return {
    parsed: null,
    error: null,
    stage: 'idle',
    filters: [],
    profile: 'quick',
    tolerance: null,
    isDirty: false,
    listings: [],
    total: null,
    queryId: null,
    query: null,
    rawText: '',
  };
}

export function OverlayView({ mode, onClose }: OverlayProps) {
  const app = useApp();
  const bridge = desktop();
  const [tab, setTab] = useState<HudTab>('price');
  const [quick, setQuick] = useState<QuickState>(emptyQuick);
  const [watches, setWatches] = useState<WatchUi[]>([]);
  const [hits, setHits] = useState<WatchHit[]>([]);
  const [offers, setOffers] = useState<TradeOffer[]>(() => loadOffers());
  const [pasteDraft, setPasteDraft] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [watchMessage, setWatchMessage] = useState('');
  const [lookup, setLookup] = useState<LookupState>(EMPTY_LOOKUP);
  const [listingType, setListingType] = useState<ListingType>('available');
  const runToken = useRef(0);
  const watchesRef = useRef<WatchUi[]>([]);
  const listingTypeRef = useRef<ListingType>('available');
  const settingsRef = useRef(app.settings);
  settingsRef.current = app.settings;
  const quickRef = useRef(quick);
  quickRef.current = quick;
  const appRef = useRef(app);
  appRef.current = app;
  const lookupRef = useRef<LookupState>(EMPTY_LOOKUP);
  lookupRef.current = lookup;

  useEffect(() => {
    watchesRef.current = watches;
  }, [watches]);

  const closeLookup = useCallback(() => {
    const primary = lookupRef.current.open && lookupRef.current.primary;
    setLookup(EMPTY_LOOKUP);
    if (primary && mode === 'desktop') bridge?.hideOverlay();
  }, [mode, bridge]);

  const openLookupLink = useCallback(
    (url: string) => {
      const primary = lookupRef.current.open && lookupRef.current.primary;
      openExternalUrl(url);
      if (primary) {
        setLookup(EMPTY_LOOKUP);
        if (mode === 'desktop') bridge?.hideOverlay();
      }
    },
    [mode, bridge],
  );

  // Keyboard shortcuts inside the lookup chooser: 1–9 opens an option, Esc closes.
  useEffect(() => {
    if (!lookup.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeLookup();
        return;
      }
      const item = lookupRef.current.item;
      if (!item || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!/^[1-9]$/.test(e.key)) return;
      const link = buildLookupLinks(item)[Number(e.key) - 1];
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      openLookupLink(link.url);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [lookup.open, closeLookup, openLookupLink]);

  const stopWatch = useCallback(async (id: string) => {
    const watch = watchesRef.current.find((w) => w.id === id);
    watch?.es?.close();
    setWatches((prev) => prev.map((w) => (w.id === id ? { ...w, es: undefined, error: 'Stopped' } : w)));
    try {
      await api.stopLive(id);
    } catch {
      // already stopped
    }
  }, []);

  useEffect(
    () => () => {
      for (const watch of watchesRef.current) {
        watch.es?.close();
        void api.stopLive(watch.id).catch(() => undefined);
      }
    },
    [],
  );

  const searchItemInternal = useCallback(
    async (item: ParsedItem, filterList: StatFilter[], token: number, profile: ProfileId, tolerance: number | null) => {
      setQuick((prev) => ({
        ...prev,
        parsed: item,
        profile,
        filters: filterList,
        tolerance,
        isDirty: false,
        error: null,
        stage: 'searching',
        listings: [],
        total: null,
        queryId: null,
        query: null,
      }));
      try {
        const query = buildTradeQuery(item, filterList, { profile, listingType: listingTypeRef.current });
        const res = await api.search({ game: item.game, league: app.leagueFor(item.game), query });
        if (token !== runToken.current) return;
        setQuick((prev) => ({
          ...prev,
          query,
          queryId: res.id,
          total: res.total,
          rateLimit: res.rateLimit ?? prev.rateLimit,
          stage: res.result.length ? 'fetching' : 'done',
        }));
        if (!res.result.length) return;
        const fetched = await api.fetchListings({
          game: item.game,
          ids: res.result.slice(0, 10),
          queryId: res.id,
        });
        if (token !== runToken.current) return;
        setQuick((prev) => ({
          ...prev,
          listings: fetched.listings,
          rateLimit: fetched.rateLimit ?? prev.rateLimit,
          stage: 'done',
        }));
      } catch (err) {
        if (token !== runToken.current) return;
        setQuick((prev) => ({
          ...prev,
          stage: 'error',
          error: err instanceof Error ? err.message : 'Price check failed.',
        }));
      }
    },
    [app],
  );

  const checkItem = useCallback(
    async (text: string, profileOverride?: ProfileId) => {
      const token = ++runToken.current;
      const preferred = profileOverride ?? (settingsRef.current.defaultProfile as ProfileId) ?? 'quick';
      // The overlay always needs affix filters so the HUD can show roll ranges.
      const profile: ProfileId = preferred === 'crafting' ? 'quick' : preferred;
      setQuick({ ...emptyQuick(), rawText: text, stage: 'parsing' });
      let item: ParsedItem;
      try {
        item = parseItem(text, { game: app.game });
      } catch (err) {
        setQuick({ ...emptyQuick(), rawText: text, error: err instanceof Error ? err.message : 'Could not read the item.' });
        return;
      }
      if (item.game !== app.game) app.setGame(item.game);
      setQuick({ ...emptyQuick(), parsed: item, rawText: text, stage: 'parsing', profile });
      if (item.rarity === 'currency' || item.category === 'currency') {
        setQuick({ ...emptyQuick(), parsed: item, rawText: text, stage: 'done', profile });
        return;
      }
      try {
        const [stats, baseTypes] = await Promise.all([
          loadTradeStats(item.game),
          loadTradeBaseTypes(item.game).catch(() => [] as string[]),
        ]);
        if (token !== runToken.current) return;
        item = withResolvedBaseType(item, baseTypes);
        const built = buildStatFilters(item, stats, profile);
        await searchItemInternal(item, built.filters, token, profile, null);
      } catch (err) {
        if (token !== runToken.current) return;
        setQuick((prev) => ({
          ...prev,
          stage: 'error',
          error: err instanceof Error ? err.message : 'Price check failed.',
        }));
      }
    },
    [app, searchItemInternal],
  );

  // Initial sample in preview; Electron triggers checks from the clipboard hotkey.
  const didInit = useRef(false);
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    if (mode === 'preview') {
      const sample = SAMPLE_ITEMS[app.game]?.[0];
      if (sample) void checkItem(sample.text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bridge events from the Electron shell.
  useEffect(() => {
    if (!bridge) return;
    const offClip = bridge.onClipboardItem((payload) => {
      setTab('price');
      void checkItem(payload.text);
    });
    const offVisibility = bridge.onOverlayVisibility((visible) => {
      // Clear a chooser opened from the game when the overlay hides on blur so
      // the next overlay open starts from the normal HUD.
      if (!visible) setLookup(EMPTY_LOOKUP);
    });
    const offLookup = bridge.onLookupItem((payload) => {
      setTab('price');
      const current = quickRef.current.parsed;
      let item: ParsedItem | null = null;
      let error: string | null = null;
      if (!payload.fromGame && current) {
        // Ctrl + Q while the HUD is open: look up the item already on screen.
        item = current;
      } else if (payload.text?.trim()) {
        try {
          item = parseItem(payload.text, { game: appRef.current.game });
        } catch (err) {
          error = err instanceof Error ? err.message : 'Clipboard does not contain a readable item.';
        }
      } else {
        error = `Clipboard is empty. Hover an item in-game and press ${settingsRef.current.lookupKey || 'Ctrl+Q'}.`;
      }
      if (item && item.game !== appRef.current.game) appRef.current.setGame(item.game);
      setLookup({ open: true, item, error, primary: !payload.overlayWasVisible });
    });
    const offTradeAuth = bridge.onTradeAuth((state) => {
      if (!state.loggedIn) return;
      // Re-fetch the item on screen after sign-in so Instant Buyout listings
      // receive hideout tokens and offer the direct Travel button.
      const snapshot = quickRef.current;
      const item = snapshot.parsed;
      if (!item || !snapshot.rawText) return;
      if (item.rarity === 'currency' || item.category === 'currency') return;
      if (snapshot.stage === 'parsing' || snapshot.stage === 'searching' || snapshot.stage === 'fetching') return;
      if (!snapshot.filters.length) {
        void checkItem(snapshot.rawText, snapshot.profile);
        return;
      }
      const token = ++runToken.current;
      void searchItemInternal(item, snapshot.filters, token, snapshot.profile, snapshot.tolerance);
    });
    return () => {
      offClip();
      offLookup();
      offVisibility();
      offTradeAuth();
    };
  }, [bridge, checkItem]);

  // Request the current session state once on mount so a restored login is
  // reflected in ListingCard travel buttons even before any auth event.
  useEffect(() => {
    if (!bridge) return;
    void bridge
      .getTradeAuth()
      .then((state) => {
        if (state.loggedIn) {
          const snapshot = quickRef.current;
          const item = snapshot.parsed;
          if (item && snapshot.rawText && item.rarity !== 'currency' && item.category !== 'currency' && snapshot.filters.length) {
            const token = ++runToken.current;
            void searchItemInternal(item, snapshot.filters, token, snapshot.profile, snapshot.tolerance);
          }
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge]);

  // Escape closes preview, or hides the desktop overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lookupRef.current.open) return; // handled by the lookup chooser
        if (mode === 'preview') onClose?.();
        else bridge?.hideOverlay();
      }
      if (mode === 'preview' && e.shiftKey && e.code === 'Space') {
        if (lookupRef.current.open) return;
        const target = e.target as HTMLElement | null;
        if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose, bridge]);

  // Tracker live updates (including whispers captured by the main process).
  useEffect(() => {
    const refresh = () => setOffers(loadOffers());
    window.addEventListener('exile-trader:tracker-changed', refresh);
    window.addEventListener('storage', refresh);
    const offWhisper = bridge?.onWhisperLine((payload) => {
      const parsed = parseWhisperLine(payload.line);
      if (!parsed?.item || parsed.priceAmount == null || !parsed.priceCurrency) return;
      const lineGame = payload.game ?? appRef.current.game;
      const offer = offerFromWhisper(parsed, lineGame, appRef.current.leagueFor(lineGame));
      if (!offer) return;
      addOffer(offer);
      if (settingsRef.current.soundAlerts) playAlertTone();
      refresh();
    });
    return () => {
      window.removeEventListener('exile-trader:tracker-changed', refresh);
      window.removeEventListener('storage', refresh);
      offWhisper?.();
    };
  }, [bridge]);

  const parsed = quick.parsed;
  const overviewFor = parsed && app.overview && app.overview.game === parsed.game ? app.overview : null;
  const displayCurrency = parsed ? app.displayCurrencyFor(parsed.game) : app.displayCurrency;
  const checkingCurrency = Boolean(parsed && (parsed.rarity === 'currency' || parsed.category === 'currency'));
  const exchangeMatch = useMemo(
    () => (checkingCurrency && parsed && overviewFor ? findExchangeMatch(overviewFor, parsed.baseType) ?? null : null),
    [checkingCurrency, parsed, overviewFor],
  );
  const priced = useMemo(() => priceListings(quick.listings, overviewFor, displayCurrency), [quick.listings, overviewFor, displayCurrency]);
  const estimate = useMemo<PriceEstimate | null>(() => {
    if (!parsed) return null;
    if (checkingCurrency) {
      if (exchangeMatch && overviewFor) return estimateFromExchange(exchangeMatch, overviewFor, displayCurrency, parsed.stackSize?.current ?? 1);
      return null;
    }
    if (!overviewFor || !priced.length) return null;
    const base = estimateFromListings(priced, displayCurrency, quick.filters);
    return base ? withDisplayValues(base, overviewFor) : null;
  }, [parsed, checkingCurrency, exchangeMatch, overviewFor, displayCurrency, priced, quick.filters]);

  const busy = quick.stage === 'parsing' || quick.stage === 'searching' || quick.stage === 'fetching';
  const activeOffers = offers.filter(
    (o) => o.game === app.game && o.league === app.league && (o.status === 'new' || o.status === 'invited' || o.status === 'trading'),
  );
  const activeWatches = watches.filter((w) => !w.error);
  // Adaptive denomination for listed-item estimates (div -> chaos -> exalted -> ...).
  const adaptiveEstimate =
    estimate && !checkingCurrency ? adaptivePrice(estimate.amountPrimary, estimate.displayCurrency, overviewFor) : null;
  const estCurrency = adaptiveEstimate?.currency ?? estimate?.displayCurrency ?? displayCurrency;
  const estAmount = adaptiveEstimate?.amount ?? estimate?.amountDisplay ?? 0;
  const estPrimary = overviewFor?.primary ?? estimate?.displayCurrency ?? displayCurrency;
  const estLow =
    (estimate && overviewFor ? priceInCurrency(estimate.lowPrimary, estCurrency, overviewFor)?.amount : null) ??
    estimate?.lowDisplay ??
    0;
  const estHigh =
    (estimate && overviewFor ? priceInCurrency(estimate.highPrimary, estCurrency, overviewFor)?.amount : null) ??
    estimate?.highDisplay ??
    0;
  const tradeUrl =
    parsed && quick.queryId && !checkingCurrency
      ? tradeWebUrl(parsed.game, app.leagueFor(parsed.game), quick.queryId)
      : null;
  const lookupKeyLabel = app.settings.lookupKey || 'Ctrl+Q';
  const hideoutKeyLabel = app.settings.hideoutKey || 'F5';
  const priceCheckKeyLabel = app.settings.priceCheckKey || 'Ctrl+D';

  function openLookupForCurrent() {
    if (!parsed) return;
    setLookup({ open: true, item: parsed, error: null, primary: false });
  }

  function updateQuickFilter(key: string, patch: Partial<StatFilter>) {
    const prev = quickRef.current;
    const target = prev.filters.find((f) => f.key === key);
    const filters = prev.filters.map((filter) => {
      if (filter.key !== key) return filter;
      const merged: StatFilter = { ...filter, ...patch };
      // When a previously disabled affix is switched on, fill a sensible
      // minimum from the currently selected tolerance (or 85% by default).
      if (
        patch.enabled === true &&
        merged.value != null &&
        merged.min == null &&
        merged.max == null
      ) {
        merged.min = toleranceMinimum(merged, prev.tolerance ?? 85);
      }
      return merged;
    });
    const derivedToggle = Boolean(target?.derived && typeof patch.enabled === 'boolean');
    const nextState: QuickState = derivedToggle
      ? { ...prev, filters, isDirty: false }
      : { ...prev, filters, isDirty: true, tolerance: null };
    // Keep the ref in sync immediately so the follow-up search sees the toggle.
    quickRef.current = nextState;
    setQuick(nextState);
    // Ticking / unticking a derived DPS or defence threshold searches
    // immediately with that calculated value, updating the trade-site link.
    if (derivedToggle) {
      const item = prev.parsed;
      if (!item || !prev.rawText) return;
      if (item.rarity === 'currency' || item.category === 'currency') return;
      if (prev.stage === 'parsing' || prev.stage === 'searching' || prev.stage === 'fetching') return;
      const token = ++runToken.current;
      void searchItemInternal(item, filters, token, prev.profile, prev.tolerance);
    }
  }

  function applyQuickTolerance(percent: number) {
    const item = parsed;
    if (!item || checkingCurrency || busy || !quick.filters.length) return;
    const nextFilters = applyTolerance(quick.filters, percent);
    const token = ++runToken.current;
    void searchItemInternal(item, nextFilters, token, quick.profile, percent);
  }

  function applyQuickRanges() {
    const item = parsed;
    if (!item || checkingCurrency || busy || !quick.filters.length) return;
    const token = ++runToken.current;
    void searchItemInternal(item, quick.filters, token, quick.profile, quick.tolerance);
  }

  function retryQuick() {
    const item = parsed;
    if (!item || !quick.rawText) return;
    if (checkingCurrency) return;
    if (!quick.filters.length) {
      void checkItem(quick.rawText, quick.profile);
      return;
    }
    const token = ++runToken.current;
    void searchItemInternal(item, quick.filters, token, quick.profile, quick.tolerance);
  }

  function changeListingType(next: ListingType) {
    if (next === listingTypeRef.current) return;
    listingTypeRef.current = next;
    setListingType(next);
    const snapshot = quickRef.current;
    const item = snapshot.parsed;
    if (!item || !snapshot.rawText) return;
    if (item.rarity === 'currency' || item.category === 'currency') return;
    if (snapshot.stage === 'parsing' || snapshot.stage === 'searching' || snapshot.stage === 'fetching') return;
    if (!snapshot.filters.length) {
      void checkItem(snapshot.rawText, snapshot.profile);
      return;
    }
    const token = ++runToken.current;
    void searchItemInternal(item, snapshot.filters, token, snapshot.profile, snapshot.tolerance);
  }

  async function pasteFromClipboard() {
    const text = await readClipboardText();
    if (!text.trim()) {
      app.pushToast('Clipboard is empty. Hover an item in-game and copy it first.', 'warning');
      return;
    }
    await checkItem(text);
  }

  async function copyForCraft() {
    const item = parsed;
    if (!item) return;
    const { copied, url } = await copyItemForCraftOfExile(item.rawText, item.game);
    if (!copied) {
      app.pushToast('Could not copy the item text to the clipboard.', 'error', 'Craft of Exile');
      return;
    }
    if (looksLikeAdvancedItemText(item.rawText) || item.mods.length === 0) {
      app.pushToast(
        `Copied advanced item text — paste it into Craft of Exile → Import an item at ${url.replace(/^https?:\/\//, '').split('?')[0]}.`,
        'success',
        'Craft of Exile',
      );
    } else {
      app.pushToast(
        'Copied item text, but it looks like a plain Ctrl+C copy. Hover the item in-game and press Ctrl+D (now uses Ctrl+Alt+C) for a Craft of Exile-compatible copy.',
        'warning',
        'Craft of Exile',
      );
    }
  }

  async function whisperListing(listing: PricedListing) {
    if (!parsed) return;
    if (!listing.whisper && !listing.price) {
      app.pushToast('This listing has no whisper attached.', 'warning');
      return;
    }
    const league = app.leagueFor(parsed.game);
    const offer = offerFromListingForOverlay(listing, parsed.game, league);
    const res = await sendToGame(offer.message);
    if (res === 'sent') {
      addOffer(offer);
      app.pushToast(`Whispered ${listing.account.ign || listing.account.name}.`, 'success');
    } else if (res === 'copied') {
      addOffer(offer);
      app.pushToast('Whisper copied — the desktop app sends it to game chat.', 'info');
    } else {
      app.pushToast('Could not copy the whisper.', 'error');
    }
  }

  async function startWatch() {
    if (!parsed || !quick.query || quick.isDirty) {
      app.pushToast(
        parsed && checkingCurrency
          ? 'Currency items use the Exchange view - live watch is for trade listings.'
          : quick.isDirty
            ? 'Apply your affix range changes before starting a live watch.'
            : 'Check a non-currency item first.',
        'warning',
      );
      return;
    }
    if (activeWatches.length >= 2) {
      app.pushToast('Two overlay watches are already running. Stop one first.', 'warning');
      return;
    }
    const label = parsed.name || parsed.baseType;
    const runGame = parsed.game;
    const runLeague = app.leagueFor(runGame);
    try {
      const info = await api.startLive({ game: runGame, league: runLeague, query: quick.query });
      const ui: WatchUi = { id: info.id, label, game: runGame, league: runLeague, total: info.total, hits: 0 };
      setWatches((prev) => [ui, ...prev]);
      watchesRef.current = [ui, ...watchesRef.current];
      const es = new EventSource(liveEventsUrl(info.id));
      ui.es = es;
      setWatches((prev) => prev.map((w) => (w.id === info.id ? { ...w, es } : w)));
      es.addEventListener('hello', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as LiveEvent;
          setWatchMessage(data.message ?? '');
        } catch {
          // ignore
        }
      });
      es.addEventListener('listings', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as LiveEvent;
          const incoming = data.listings ?? [];
          if (!incoming.length) return;
          const now = Date.now();
          setWatches((prev) => prev.map((w) => (w.id === info.id ? { ...w, hits: w.hits + incoming.length, total: data.total ?? w.total } : w)));
          setHits((prev) =>
            [...incoming.map((listing) => ({ key: `${info.id}-${listing.id}`, game: runGame, league: runLeague, listing, at: now })), ...prev].slice(0, 20),
          );
          if (settingsRef.current.soundAlerts) playAlertTone();
        } catch {
          // ignore
        }
      });
      es.addEventListener('error', (ev) => {
        const raw = (ev as MessageEvent).data;
        if (typeof raw === 'string' && raw) {
          try {
            const data = JSON.parse(raw) as LiveEvent;
            setWatches((prev) => prev.map((w) => (w.id === info.id ? { ...w, error: data.message } : w)));
          } catch {
            // ignore
          }
        }
      });
      es.addEventListener('stopped', () => {
        es.close();
        setWatches((prev) => prev.map((w) => (w.id === info.id ? { ...w, es: undefined, error: 'Stopped' } : w)));
      });
      setTab('alerts');
      app.pushToast(`Watching ${label} in ${runLeague}.`, 'success', 'Live watch started');
    } catch (err) {
      app.pushToast(err instanceof Error ? err.message : 'Could not start live watch.', 'error');
    }
  }

  async function offerAction(offer: TradeOffer, action: 'invite' | 'hideout' | 'trade' | 'sold' | 'decline') {
    if (action === 'decline') {
      setOfferStatus(offer.id, 'declined');
      setOffers(loadOffers());
      return;
    }
    if (action === 'sold') {
      if (offer.direction === 'out') {
        // You whispered a seller: completing this is a purchase, not a sale.
        updateOffer(offer.id, { status: 'completed' });
        setOffers(loadOffers());
        app.pushToast('Marked as bought.', 'success');
        return;
      }
      const ov = app.overview && app.overview.game === offer.game ? app.overview : null;
      const revenue = ov ? convertToPrimary(offer.priceAmount, offer.priceCurrency, ov) : null;
      if (revenue == null) {
        app.pushToast('Exchange rates are still loading.', 'warning');
        return;
      }
      updateOffer(offer.id, { status: 'completed' });
      addSale({
        game: offer.game,
        league: offer.league,
        item: offer.item,
        quantity: 1,
        revenuePrimary: revenue,
        costPrimary: offer.costPrimary ?? 0,
        createdAt: Date.now(),
        note: `Buyer: ${offer.buyer}`,
      });
      setOffers(loadOffers());
      app.pushToast(`Sale recorded: ${offer.item}.`, 'success');
      return;
    }
    const command = action === 'invite' ? `/invite ${offer.buyer}` : action === 'hideout' ? `/hideout ${offer.buyer}` : `/tradewith ${offer.buyer}`;
    const res = await sendToGame(command);
    if (action === 'invite') setOfferStatus(offer.id, 'invited');
    if (action === 'trade') setOfferStatus(offer.id, 'trading');
    setOffers(loadOffers());
    if (res === 'sent') app.pushToast(`Sent “${command}”.`, 'success');
    else if (res === 'copied') app.pushToast(`Copied “${command}”.`, 'info');
    else app.pushToast('Could not copy the command.', 'error');
  }

  const closeOverlay = () => {
    if (mode === 'preview') onClose?.();
    else bridge?.hideOverlay();
  };

  // Ctrl + Q from the game opens the overlay as a focused lookup chooser.
  if (lookup.open && lookup.primary) {
    return (
      <div className={cx('overlay-root', mode === 'preview' && 'overlay-root--preview')}>
        {mode === 'preview' && <PreviewGameBackdrop />}
        <LookupCard
          item={lookup.item}
          error={lookup.error}
          hotkey={lookupKeyLabel}
          onClose={closeLookup}
          onOpen={openLookupLink}
        />
        {mode === 'desktop' && <ToastHost />}
      </div>
    );
  }

  return (
    <div className={cx('overlay-root', mode === 'preview' && 'overlay-root--preview')}>
      {mode === 'preview' && <PreviewGameBackdrop />}

      {mode === 'preview' && (
        <div className="overlay-preview__bar">
          <span className="overlay-preview__label">
            <MonitorUp size={14} /> Overlay preview
          </span>
          <span className="overlay-preview__hint">
            In the desktop app this HUD floats over the game. Press <kbd>Esc</kbd> or <kbd>Shift + Space</kbd> to close.
          </span>
          <button type="button" className="btn btn--outline btn--sm" onClick={onClose}>
            <X size={14} /> Close preview
          </button>
        </div>
      )}

      <div className="hud">
        <header className="hud__head">
          <div className="hud__brand">
            <BrandMark size={26} />
            <div>
              <div className="hud__title">EXILE TRADER</div>
              <div className="hud__sub">Overlay · {app.league}</div>
            </div>
          </div>
          <div className="hud__head-right">
            <div className="game-switch game-switch--sm" role="tablist" aria-label="Game">
              {(['poe1', 'poe2'] as GameId[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  role="tab"
                  aria-selected={app.game === g}
                  className={cx('game-switch__btn', app.game === g && 'is-active')}
                  onClick={() => app.setGame(g)}
                >
                  <span className={cx('game-switch__pip', g)} />
                  {GAMES[g].short}
                </button>
              ))}
            </div>
            <button type="button" className="icon-btn icon-btn--sm" onClick={closeOverlay} title="Close overlay (Esc)">
              <X size={16} />
            </button>
          </div>
        </header>

        <nav className="hud__tabs" role="tablist">
          {(
            [
              ['price', 'Price', Activity, 0],
              ['alerts', 'Alerts', BellRing, activeWatches.length ? hits.length : 0],
              ['trades', 'Trades', HandCoins, activeOffers.length],
              ['tools', 'Tools', Wrench, 0],
            ] as Array<[HudTab, string, typeof Activity, number]>
          ).map(([id, label, Icon, badge]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={cx('hud__tab', tab === id && 'is-active')}
              onClick={() => setTab(id)}
            >
              <Icon size={14} />
              {label}
              {badge > 0 && <span className="hud__badge">{badge > 99 ? '99+' : badge}</span>}
            </button>
          ))}
        </nav>

        <div className="hud__body">
          {tab === 'price' && (
            <div className="hud-pane">
              <div className="hud-actions">
                <button type="button" className="btn btn--gold btn--sm" onClick={() => void pasteFromClipboard()}>
                  <ClipboardPaste size={14} /> Check clipboard
                </button>
                <button type="button" className="btn btn--outline btn--sm" onClick={() => setShowPaste((v) => !v)}>
                  <Search size={14} /> Paste text
                </button>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => {
                    const sample = SAMPLE_ITEMS[app.game]?.find((s) => s.label === 'Rare Ring') ?? SAMPLE_ITEMS[app.game]?.[0];
                    if (sample) void checkItem(sample.text);
                  }}
                >
                  <Sparkles size={14} /> Sample
                </button>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => void copyForCraft()}
                  disabled={!parsed}
                  title="Copy advanced item text (Ctrl+Alt+C) and open Craft of Exile — paste it into Import an item"
                >
                  <Copy size={14} /> Craft of Exile
                </button>
                <label
                  className="hud-seller-filter"
                  title="Seller listing type: In Person (whisper), Instant Buyout (buy at the seller's hideout), Both, or Any"
                >
                  <span>Sellers</span>
                  <select
                    value={listingType}
                    onChange={(e) => changeListingType(e.target.value as ListingType)}
                    disabled={busy}
                    aria-label="Seller listing type"
                  >
                    {LISTING_TYPES.map((t) => (
                      <option key={t.id} value={t.id} title={t.hint}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {showPaste && (
                <div className="hud-paste">
                  <textarea
                    value={pasteDraft}
                    onChange={(e) => setPasteDraft(e.target.value)}
                    rows={3}
                    placeholder="Paste item text (Ctrl + C in game)…"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="btn btn--gold btn--sm"
                    onClick={() => {
                      if (pasteDraft.trim()) {
                        void checkItem(pasteDraft);
                        setShowPaste(false);
                      }
                    }}
                  >
                    Check item
                  </button>
                </div>
              )}

              {!parsed && !quick.error && (
                <div className="hud-idle">
                  <ClipboardPaste size={22} />
                  <div>
                    <strong>Hover an item and press your price-check hotkey.</strong>
                    <span>
                      In the desktop app, <kbd>Ctrl + D</kbd> copies the hovered item and opens this HUD. You can also copy with{' '}
                      <kbd>Ctrl + C</kbd> and press <strong>Check clipboard</strong>.
                    </span>
                  </div>
                </div>
              )}

              {quick.error && !parsed && (
                <div className="notice notice--error">
                  <AlertTriangle size={15} />
                  <div>
                    <p>{quick.error}</p>
                  </div>
                </div>
              )}

              {parsed && (
                <>
                  <div className="hud-item">
                    <div className={cx('hud-item__icon', `rarity-bg-${parsed.rarity}`)}>
                      {exchangeMatch?.icon ? <img src={exchangeMatch.icon} alt="" /> : <Sparkles size={15} />}
                    </div>
                    <div className="hud-item__text">
                      <div className={cx('hud-item__name', `rarity-text-${parsed.rarity}`)}>{parsed.name || parsed.baseType}</div>
                      <div className="hud-item__meta">
                        {parsed.name ? `${parsed.baseType} · ` : ''}
                        {parsed.rarity}
                        {parsed.itemLevel != null ? ` · ilvl ${parsed.itemLevel}` : ''}
                        {parsed.isCorrupted ? ' · corrupted' : ''}
                      </div>
                    </div>
                    <div className="hud-item__actions">
                      <button
                        type="button"
                        className="btn btn--outline btn--sm"
                        onClick={openLookupForCurrent}
                        title={`Look up this item type on the wiki and ${
                          parsed.game === 'poe2' ? 'PoE2DB' : 'PoEDB'
                        } (${lookupKeyLabel})`}
                      >
                        <BookOpen size={13} /> Lookup
                      </button>
                      {(quick.query || checkingCurrency || quick.isDirty) && !busy && (
                        <button
                          type="button"
                          className="btn btn--outline btn--sm"
                          onClick={() => void startWatch()}
                          disabled={checkingCurrency || !quick.query || quick.isDirty}
                          title={
                            checkingCurrency
                              ? 'Currency items are watched from the Exchange view'
                              : quick.isDirty
                                ? 'Apply your affix range changes first'
                                : 'Watch for new listings matching the current affix ranges'
                          }
                        >
                          <Radio size={13} /> Watch
                        </button>
                      )}
                    </div>
                  </div>

                  {!checkingCurrency && quick.stage !== 'parsing' && (
                    <HudAffixRanges
                      filters={quick.filters}
                      tolerance={quick.tolerance}
                      isDirty={quick.isDirty}
                      busy={busy}
                      onTolerance={applyQuickTolerance}
                      onUpdate={updateQuickFilter}
                      onApply={applyQuickRanges}
                    />
                  )}

                  {busy && !estimate && (
                    <div className="hud-loading">
                      <Spinner size={18} />
                      <span>
                        {quick.stage === 'parsing'
                          ? 'Matching modifiers…'
                          : quick.stage === 'searching'
                            ? 'Searching live market…'
                            : 'Fetching prices…'}
                      </span>
                    </div>
                  )}

                  {quick.stage === 'error' && (
                    <div className="notice notice--error">
                      <AlertTriangle size={15} />
                      <div>
                        <p>{quick.error}</p>
                        <button type="button" className="btn btn--outline btn--sm" onClick={retryQuick}>
                          Retry
                        </button>
                      </div>
                    </div>
                  )}

                  {checkingCurrency && estimate && exchangeMatch && overviewFor && (
                    <div className="hud-estimate">
                      <div className="hud-estimate__left">
                        <span className="eyebrow">
                          <Sparkles size={11} /> Currency Exchange
                        </span>
                        <div className="hud-estimate__value">
                          {formatAmount(estimate.amountDisplay ?? 0)} <span>{shortCurrency(displayCurrency)}</span>
                        </div>
                        <div className="hud-estimate__sub">
                          {parsed.stackSize && parsed.stackSize.current > 1 ? `${parsed.stackSize.current} × ${exchangeMatch.name} · ` : ''}
                          ≈ {formatAmount(estimate.amountPrimary)} {shortCurrency(overviewFor.primary)}
                        </div>
                      </div>
                      <div className="hud-estimate__right">
                        <span className={cx('trend', (estimate.changePercent ?? 0) >= 0 ? 'trend--up' : 'trend--down')}>
                          {formatSignedPercent(estimate.changePercent)} · 7d
                        </span>
                        <Sparkline data={estimate.sparkline ?? []} width={96} height={30} />
                      </div>
                    </div>
                  )}

                  {checkingCurrency && !estimate && !busy && !quick.error && (
                    <div className="notice notice--warn">
                      <AlertTriangle size={15} />
                      <div>
                        <p>{app.overviewLoading ? 'Loading Currency Exchange rates…' : 'No exchange rate found for this currency item.'}</p>
                      </div>
                    </div>
                  )}

                  {!checkingCurrency && estimate && (
                    <>
                      <div className="hud-estimate">
                        <div className="hud-estimate__left">
                          <span className="eyebrow">
                            <Activity size={11} /> Live estimate
                          </span>
                          <div className="hud-estimate__value">
                            {formatAmount(estAmount)} <span>{shortCurrency(estCurrency)}</span>
                          </div>
                          <div className="hud-estimate__sub">
                            {estCurrency !== estPrimary && (
                              <>
                                ≈ {formatAmount(estimate.amountPrimary)} {shortCurrency(estPrimary)} ·{' '}
                              </>
                            )}
                            range {formatAmount(estLow)}–{formatAmount(estHigh)} {shortCurrency(estCurrency)} ·{' '}
                            {estimate.sampleSize} listings
                          </div>
                        </div>
                        <div className="hud-estimate__right">
                          <span className={cx('reliability', `reliability--${estimate.reliability}`)}>
                            <span className="reliability__dot" />
                            {estimate.reliability}
                          </span>
                          {estimate.modImpacts.slice(0, 2).map((impact) => (
                            <span key={impact.text} className={cx('hud-impact', impact.factor >= 1 ? 'is-up' : 'is-down')} title={`${impact.text} ×${impact.factor.toFixed(2)}`}>
                              {impact.text.length > 24 ? `${impact.text.slice(0, 24)}…` : impact.text} ×{impact.factor.toFixed(2)}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="hud-listings">
                        {priced.slice(0, 3).map((listing) => (
                          <ListingCard
                            key={listing.id}
                            listing={listing}
                            displayCurrency={estimate.displayCurrency}
                            overview={overviewFor}
                            onWhisper={(l) => void whisperListing(l)}
                            compact
                          />
                        ))}
                      </div>
                      {priced.length === 0 && (
                        <div className="hud-muted">Listings came back without usable prices. Press Watch or open the full app.</div>
                      )}
                    </>
                  )}

                  {quick.stage === 'done' && !checkingCurrency && quick.total === 0 && !estimate && (
                    <div className="hud-muted">No listings matched. Press Sample or open the full app to loosen modifiers.</div>
                  )}

                  {tradeUrl && (
                    <div className="hud-tradelink">
                      <a
                        className="btn btn--outline btn--sm"
                        href={tradeUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        title={`Open this exact ${parsed?.game === 'poe2' ? 'PoE 2' : 'PoE 1'} search on the official trade site`}
                      >
                        <ExternalLink size={13} /> Open on trade site
                      </a>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() =>
                          void copyText(tradeUrl).then((ok) =>
                            app.pushToast(
                              ok ? 'Trade site link copied.' : 'Could not copy the trade link.',
                              ok ? 'success' : 'error',
                            ),
                          )
                        }
                        title="Copy the trade site link"
                      >
                        <Copy size={13} /> Copy link
                      </button>
                    </div>
                  )}

                  <div className="hud-footer">
                    <span className="hud-hint">
                      {bridge
                        ? `${priceCheckKeyLabel} checks item · ${lookupKeyLabel} wiki/DB · ${hideoutKeyLabel} hideout · ${app.settings.overlayKey} toggles`
                        : 'Preview mode — the desktop app reads the clipboard automatically'}
                    </span>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        if (mode === 'preview') onClose?.();
                        if (bridge) bridge.showDashboard();
                        app.setView('price-check');
                      }}
                    >
                      Open full app
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'alerts' && (
            <div className="hud-pane">
              {watches.length === 0 ? (
                <EmptyState
                  className="empty-state--compact"
                  icon={<BellRing size={24} />}
                  title="No live watch on the overlay yet"
                  description={
                    <>
                      Check an item on the <strong>Price</strong> tab and press <strong>Watch</strong>. Exile Trader re-checks the
                      search every 15 seconds and alerts you here when a new listing appears.
                    </>
                  }
                >
                  <button type="button" className="btn btn--gold btn--sm" onClick={() => setTab('price')}>
                    Go to Price
                  </button>
                </EmptyState>
              ) : (
                <>
                  <div className="hud-watch-list">
                    {watches.map((watch) => (
                      <div className={cx('hud-watch', !watch.error && 'is-active')} key={watch.id}>
                        <div className="hud-watch__body">
                          <div className="hud-watch__title">
                            {!watch.error && <span className="live-dot" />}
                            {watch.label} <span className="muted">· {watch.league}</span>
                          </div>
                          <div className="hud-watch__meta">
                            {formatAmount(watch.total)} matches · {watch.hits} new
                            {watch.error && watch.error !== 'Stopped' ? ` · ${watch.error}` : ''}
                          </div>
                        </div>
                        {!watch.error ? (
                          <button type="button" className="icon-btn icon-btn--sm" onClick={() => void stopWatch(watch.id)} title="Stop watching">
                            <Square size={12} />
                          </button>
                        ) : (
                          <span className="mini-badge">stopped</span>
                        )}
                      </div>
                    ))}
                  </div>
                  {watchMessage && <div className="hud-muted">{watchMessage}</div>}
                  {hits.length === 0 ? (
                    <div className="hud-waiting">
                      <span className="live-dot" /> Waiting for a new listing… you can keep playing, a chime will play when one arrives.
                    </div>
                  ) : (
                    <div className="hud-listings">
                      {hits.map((hit) => {
                        const ov = app.overview && app.overview.game === hit.game && app.overview.league === hit.league ? app.overview : null;
                        const dc = app.displayCurrencyFor(hit.game);
                        const primary = ov && hit.listing.price ? convertToPrimary(hit.listing.price.amount, hit.listing.price.currency, ov) : null;
                        const pricedHit = {
                          ...hit.listing,
                          primaryValue: primary,
                          displayValue: primary != null && ov ? primaryToCurrency(primary, dc, ov) : null,
                        };
                        return (
                          <div className="hud-hit" key={hit.key}>
                            <div className="hud-hit__meta">
                              <span className="chip chip--new">NEW</span> {hit.league} · {new Date(hit.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            <ListingCard
                              listing={pricedHit}
                              displayCurrency={dc}
                              overview={ov}
                              compact
                              isNew
                              onWhisper={(l) => void whisperListing(l)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'trades' && (
            <div className="hud-pane">
              {activeOffers.length === 0 ? (
                <EmptyState
                  className="empty-state--compact"
                  icon={<HandCoins size={24} />}
                  title="No active trade whispers"
                  description="Incoming buyer whispers and whispers you send from listings appear here. Invite, trade and mark sold without leaving the overlay."
                />
              ) : (
                <div className="hud-trade-list">
                  {activeOffers.map((offer) => {
                    const ov = app.overview && app.overview.game === offer.game ? app.overview : null;
                    const dc = offer.game === 'poe1' || offer.game === 'poe2' ? app.displayCurrencyFor(offer.game) : displayCurrency;
                    const primary = ov ? convertToPrimary(offer.priceAmount, offer.priceCurrency, ov) : null;
                    const disp = primary != null && ov ? primaryToCurrency(primary, dc, ov) : null;
                    return (
                      <div className="hud-trade" key={offer.id}>
                        <div className="hud-trade__head">
                          <span className={cx('status-pill', `status-pill--${offer.status}`)}>{offer.status}</span>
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
                            <button type="button" className="btn btn--gold btn--sm" onClick={() => void offerAction(offer, 'invite')}>
                              <UserPlus size={13} /> Invite
                            </button>
                          )}
                          {(offer.status === 'new' || offer.status === 'invited') && (
                            <button type="button" className="btn btn--outline btn--sm" onClick={() => void offerAction(offer, 'hideout')}>
                              <Home size={13} /> Hideout
                            </button>
                          )}
                          {offer.status === 'invited' && (
                            <button type="button" className="btn btn--gold btn--sm" onClick={() => void offerAction(offer, 'trade')}>
                              <HandCoins size={13} /> Trade
                            </button>
                          )}
                          <button type="button" className="btn btn--ghost btn--sm" onClick={() => void offerAction(offer, 'sold')}>
                            <CheckCircle2 size={13} /> {offer.direction === 'in' ? 'Sold' : 'Bought'}
                          </button>
                          <button type="button" className="btn btn--ghost btn--sm btn--danger-text" onClick={() => void offerAction(offer, 'decline')}>
                            Decline
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="hud-footnote">
                <Clock3 size={12} /> Whispers are captured automatically from Client.txt in the desktop app and stored locally.
              </div>
            </div>
          )}

          {tab === 'tools' && <OverlayTools onOpenApp={() => { if (mode === 'preview') onClose?.(); if (bridge) bridge.showDashboard(); app.setView('toolbox'); }} />}
        </div>
      </div>

      {lookup.open && !lookup.primary && (
        <div className="lookup-layer">
          <LookupCard
            item={lookup.item}
            error={lookup.error}
            hotkey={lookupKeyLabel}
            onClose={closeLookup}
            onOpen={openLookupLink}
          />
        </div>
      )}

      {mode === 'desktop' && <ToastHost />}
    </div>
  );
}

// ───────────────────────────── Affix range editor ─────────────────────────────

function parseBound(raw: string): number | undefined | null {
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function HudAffixRanges({
  filters,
  tolerance,
  isDirty,
  busy,
  onTolerance,
  onUpdate,
  onApply,
}: {
  filters: StatFilter[];
  tolerance: number | null;
  isDirty: boolean;
  busy: boolean;
  onTolerance: (percent: number) => void;
  onUpdate: (key: string, patch: Partial<StatFilter>) => void;
  onApply: () => void;
}) {
  const enabledCount = filters.filter((f) => f.enabled).length;
  const hasFilters = filters.length > 0;

  return (
    <section className={cx('hud-affixes', !hasFilters && 'hud-affixes--empty')} aria-label="Affix ranges">
      <div className="hud-affixes__head">
        <div className="hud-affixes__title">
          <SlidersHorizontal size={13} />
          <strong>Affix ranges</strong>
          {hasFilters && (
            <span className="hud-affixes__count" title={`${enabledCount} of ${filters.length} affixes included in the search`}>
              {enabledCount}/{filters.length} on
            </span>
          )}
        </div>
        <div className="hud-affixes__quick" role="group" aria-label="Quick range tolerance">
          <span className="hud-affixes__quick-label">Within</span>
          {TOLERANCE_OPTIONS.map((pct) => (
            <button
              key={pct}
              type="button"
              className={cx('tol-chip', tolerance === pct && 'is-active')}
              disabled={busy || !hasFilters}
              onClick={() => onTolerance(pct)}
              aria-pressed={tolerance === pct}
              title={
                pct === 100
                  ? 'Exact rolls: set every affix minimum to 100% of your item’s roll and search again'
                  : `Set every affix minimum to ${pct}% of your item’s roll and search again`
              }
            >
              {pct}%
            </button>
          ))}
        </div>
      </div>

      {!hasFilters ? (
        <div className="hud-affixes__empty">
          No trade affixes matched this item. The search uses its name, base type and rarity only.
        </div>
      ) : (
        <>
          <div className="hud-affixes__list">
            {filters.map((filter) => {
              const label = filter.pseudo ? filter.text.split(':')[0] : filter.text;
              const tag = filter.pseudo
                ? 'PSEUDO'
                : filter.tier ?? (filter.kind !== 'explicit' ? KIND_LABEL[filter.kind] ?? filter.kind : null);
              const noValue = filter.value == null;
              const rolled =
                filter.value == null
                  ? 'no numeric roll'
                  : filter.pseudo
                    ? `rolled sum ${filter.value}`
                    : `rolled ${filter.value}`;
              const title = filter.derived
                ? `${filter.text} — calculated ${filter.value != null ? formatDerivedValue(filter.value) : '—'} from ${filter.contributors?.join(' ') ?? 'item properties'}. The min box starts at the profile percentage of this value. ${
                    filter.enabled ? 'Included' : 'Excluded'
                  }; tick to include and search immediately, or edit min / max then Apply.`
                : `${filter.text} — ${rolled}. ${
                    filter.enabled ? 'Included' : 'Excluded'
                  }; edit min / max, leave a box blank for no limit.`;
              const setBound = (field: 'min' | 'max', raw: string) => {
                const parsed = parseBound(raw);
                if (parsed !== null) onUpdate(filter.key, { [field]: parsed });
              };
              return (
                <div
                  key={filter.key}
                  className={cx(
                    'hud-affix',
                    filter.enabled && 'is-on',
                    filter.pseudo && 'is-pseudo',
                    filter.derived && 'is-derived',
                  )}
                >
                  <input
                    type="checkbox"
                    className="checkbox hud-affix__check"
                    checked={filter.enabled}
                    disabled={busy}
                    onChange={(e) => onUpdate(filter.key, { enabled: e.target.checked })}
                    aria-label={`Include ${label}`}
                    title={filter.enabled ? 'Exclude this affix from the search' : 'Include this affix in the search'}
                  />
                  <div className="hud-affix__label" title={title}>
                    <span className="hud-affix__name">{label}</span>
                    {filter.derived && filter.value != null && (
                      <span
                        className="hud-affix__calc"
                        title="Calculated from the item's shown damage (quality and local modifiers already included) × attacks per second, before tolerance scaling"
                      >
                        = {formatDerivedValue(filter.value)}
                      </span>
                    )}
                    {tag && <span className={cx('hud-affix__tag', filter.pseudo && 'is-pseudo')}>{tag}</span>}
                  </div>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    className="hud-affix__num"
                    value={filter.min ?? ''}
                    placeholder={noValue ? 'flag' : 'min'}
                    disabled={busy || noValue}
                    onChange={(e) => setBound('min', e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && isDirty && !busy) {
                        e.preventDefault();
                        onApply();
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onUpdate(filter.key, { min: undefined });
                    }}
                    aria-label={`${label} minimum`}
                    title={`Minimum ${label} (blank = no minimum, right-click to clear)`}
                  />
                  <span className="hud-affix__dash" aria-hidden="true">
                    –
                  </span>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    className="hud-affix__num"
                    value={filter.max ?? ''}
                    placeholder={noValue ? '—' : 'max'}
                    disabled={busy || noValue}
                    onChange={(e) => setBound('max', e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && isDirty && !busy) {
                        e.preventDefault();
                        onApply();
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onUpdate(filter.key, { max: undefined });
                    }}
                    aria-label={`${label} maximum`}
                    title={`Maximum ${label} (blank = no maximum, right-click to clear)`}
                  />
                </div>
              );
            })}
          </div>
          <div className="hud-affixes__foot">
            <span className="hud-affixes__hint">
              {isDirty ? (
                <>
                  <span className="unsaved-dot">Ranges edited</span> — apply to refresh listings.
                </>
              ) : tolerance === 100 ? (
                'Exact rolled minimums (100%) are active.'
              ) : tolerance != null ? (
                `Minimums set to ${tolerance}% of each roll. Leave a box blank for no limit.`
              ) : (
                'Edit min / max, tick affixes to include them. Blank means any value.'
              )}
            </span>
            <button
              type="button"
              className="btn btn--gold btn--sm hud-affixes__apply"
              onClick={onApply}
              disabled={!isDirty || busy}
              title="Run the search again with the edited affix ranges"
            >
              {busy ? <Spinner size={12} /> : <Search size={13} />}
              Apply &amp; search
            </button>
          </div>
        </>
      )}
    </section>
  );
}

// ───────────────────────────── Preview backdrop ─────────────────────────────

function PreviewGameBackdrop() {
  return (
    <div className="game-backdrop" aria-hidden="true">
      <div className="game-backdrop__vignette" />
      <div className="game-backdrop__hud">
        <div className="fake-orbs">
          <div className="fake-orb fake-orb--life" />
          <div className="fake-orb fake-orb--mana" />
          <div className="fake-flasks">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
        <div className="fake-bar">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} />
          ))}
        </div>
        <div className="fake-minimap">
          <div className="fake-minimap__terrain" />
          <span className="fake-minimap__pin" />
        </div>
        <div className="fake-chat">
          <div>#&lt;Conquerors of Wraeclast&gt; Welcome to Wraeclast, Exile.</div>
          <div className="fake-chat__whisper">@From Kayn_Buyer: Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine…</div>
          <div>#&lt;Trade&gt; WTB Expert Sapphire Ring, paying well.</div>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── Overlay tools ─────────────────────────────

function OverlayTools({ onOpenApp }: { onOpenApp: () => void }) {
  const app = useApp();
  const { overview, game } = app;
  const defaults = game === 'poe1' ? { from: 'chaos', to: 'divine' } : { from: 'divine', to: 'chaos' };
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [amountText, setAmountText] = useState('1');
  const [macroTick, setMacroTick] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const startRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const next = game === 'poe1' ? { from: 'chaos', to: 'divine' } : { from: 'divine', to: 'chaos' };
    setFrom(next.from);
    setTo(next.to);
  }, [game]);

  useEffect(() => {
    if (!running) return;
    startRef.current = performance.now() - elapsed;
    const tick = () => {
      setElapsed(performance.now() - startRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // Refresh macros when the Tools tab mounts.
  useEffect(() => {
    setMacroTick((v) => v + 1);
  }, []);

  const items = useMemo(() => (overview ? overview.items.filter((i) => i.primaryValue > 0) : []), [overview]);
  const ids = new Set(items.map((i) => i.id));
  const activeFrom = ids.has(from) ? from : items[0]?.id ?? '';
  const activeTo = ids.has(to) && to !== activeFrom ? to : items.find((i) => i.id !== activeFrom)?.id ?? '';
  const amount = Number(amountText);
  const result = overview && activeFrom && activeTo && Number.isFinite(amount) ? convertCurrency(Math.max(0, amount), activeFrom, activeTo, overview) : null;
  const macros = useMemo(() => readStored('toolbox.macros', defaultMacros()).slice(0, 6), [macroTick]);

  return (
    <div className="hud-pane hud-tools">
      <div className="hud-tool-card">
        <div className="hud-tool-card__title">
          <ArrowLeftRight size={14} /> Quick convert
        </div>
        {overview ? (
          <>
            <div className="hud-convert">
              <input
                type="number"
                min={0}
                step="any"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                onFocus={(e) => e.target.select()}
                aria-label="Amount"
              />
              <select value={activeFrom} onChange={(e) => setFrom(e.target.value)} aria-label="From currency">
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
              <span className="hud-convert__arrow">→</span>
              <select value={activeTo} onChange={(e) => setTo(e.target.value)} aria-label="To currency">
                {items
                  .filter((i) => i.id !== activeFrom)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="hud-convert__result">
              {result != null ? `${formatAmount(result)} ${shortCurrency(activeTo)}` : '—'}
              {overview && (
                <span className="muted">
                  1 {shortCurrency(activeFrom)} = {formatAmount(convertCurrency(1, activeFrom, activeTo, overview) ?? 0)} {shortCurrency(activeTo)}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="hud-muted">Loading exchange rates…</div>
        )}
      </div>

      <div className="hud-tool-card">
        <div className="hud-tool-card__title">
          <Clock3 size={14} /> Stopwatch
          <span className="hud-stopwatch">{formatClock(elapsed)}</span>
        </div>
        <div className="hud-stopwatch-actions">
          <button type="button" className={cx('btn', 'btn--sm', running ? 'btn--outline' : 'btn--gold')} onClick={() => setRunning((v) => !v)}>
            {running ? <Pause size={13} /> : <Play size={13} />}
            {running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              setRunning(false);
              setElapsed(0);
            }}
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>

      <div className="hud-tool-card">
        <div className="hud-tool-card__title">
          <Wrench size={14} /> Quick macros
        </div>
        <div className="hud-macro-grid">
          {macros.map((macro) => (
            <button
              key={macro.id}
              type="button"
              className="hud-macro"
              title={macro.hotkey ? `${macro.text} · hotkey ${macro.hotkey}` : macro.text}
              onClick={() => void sendToGame(macro.text).then((res) => app.pushToast(res === 'sent' ? `Sent ${macro.text}` : res === 'copied' ? `Copied ${macro.text}` : 'Could not copy macro', res === 'failed' ? 'error' : 'success'))}
            >
              <Send size={12} /> {macro.label}
            </button>
          ))}
        </div>
        <div className="hud-footnote">
          <RefreshCw size={11} /> Manage macros, stash regexes and notes in the Toolbox.
        </div>
      </div>

      <button type="button" className="btn btn--outline btn--block" onClick={onOpenApp}>
        <MonitorUp size={14} /> Open the full app
      </button>
    </div>
  );
}

function offerFromListingForOverlay(listing: PricedListing, game: GameId, league: string) {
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
