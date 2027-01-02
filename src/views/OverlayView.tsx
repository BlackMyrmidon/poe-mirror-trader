import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  BookOpen,
  ClipboardPaste,
  Clock3,
  Copy,
  Eraser,
  ExternalLink,
  HandCoins,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  MonitorUp,
  Pin,
  Radio,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/Brand';
import { Spinner, ToastHost } from '../components/Feedback';
import { ListingCard } from '../components/ListingCard';
import { LookupCard } from '../components/LookupCard';
import { PriceRangeFilter } from '../components/PriceRangeFilter';
import { HudAffixRanges } from '../components/overlay/HudAffixRanges';
import { OverlayAlertsPane } from '../components/overlay/OverlayAlertsPane';
import { PreviewGameBackdrop } from '../components/overlay/OverlayBackdrop';
import { OverlayTools } from '../components/overlay/OverlayTools';
import { OverlayTradesPane } from '../components/overlay/OverlayTradesPane';
import { offerFromListingForOverlay } from '../components/overlay/overlayUtils';
import type { OfferAction, WatchHit, WatchUi } from '../components/overlay/types';
import { Sparkline } from '../components/Sparkline';
import { EMPTY_TRADE_BASE_TYPE_CATALOG, withResolvedBaseType } from '../core/baseTypes';
import {
  bestWholeCurrencyTradeFor,
  coreCurrencyShort,
  currencyLookupLabel,
  isExchangeCurrencyItem,
  wholeCurrencyTradeRoundedNote,
} from '../core/currency';
import {
  COMPARE_METRIC_LABELS,
  COMPARE_PIN_STORAGE_KEY,
  compareAffixCanonicals,
  compareMetrics,
  type CompareSnapshot,
} from '../core/compare';
import { formatDerivedValue } from '../core/equipmentFilters';
import {
  DEFAULT_LISTING_AGE,
  GAMES,
  LISTING_AGES,
  LISTING_TYPES,
  defaultTradePriceCurrency,
  normalizeTradePriceCurrency,
  tradeWebUrl,
} from '../core/constants';
import {
  adaptivePrice,
  convertToPrimary,
  currencyTitle,
  cx,
  findExchangeMatch,
  formatAmount,
  formatClock,
  formatSignedPercent,
  priceInCurrency,
  relativeTime,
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
import { applyFilterUpdate, applyTolerance, buildStatFilters, toleranceMinimum } from '../core/stats';
import { tradeActionCommand } from '../core/tradeActions';
import { tradeCategoryOption, tradeRarityOption } from '../core/tradeCategory';
import { buildTradeQuery } from '../core/tradeQuery';
import type {
  ExchangeItem,
  ExchangeOverview,
  GameId,
  ListingAge,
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
import { parseWhisperLine, offerFromWhisper } from '../core/whisper';
import { api, liveEventsUrl } from '../lib/api';
import { copyText, playAlertTone, readClipboardText, sendToGame } from '../lib/clipboard';
import { copyItemForCraftOfExile, looksLikeAdvancedItemText } from '../lib/craft';
import { findExchangeForItem } from '../lib/currencyExchange';
import { desktop } from '../lib/desktop';
import { openExternalUrl } from '../lib/external';
import { recordPriceHistory, usePriceHistory, type PriceCheckHistoryEntry } from '../lib/history';
import { localizeItemForParsing } from '../lib/itemLocalization';
import { readStored, removeStored, writeStored } from '../lib/storage';
import { loadOffers, addOffer, addSale, setOfferStatus, updateOffer } from '../lib/tracker';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';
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
  /** When the current item was last checked/searched. */
  checkedAt: number | null;
}

interface LookupState {
  open: boolean;
  item: ParsedItem | null;
  error: string | null;
  /** True when the overlay was opened just for this lookup (Ctrl + Q from the game). */
  primary: boolean;
  /** True while a Magic item's real base type is being resolved from the catalog. */
  resolving?: boolean;
}

const EMPTY_LOOKUP: LookupState = { open: false, item: null, error: null, primary: false };

function historyEstimateLabel(entry: PriceCheckHistoryEntry, overview?: ExchangeOverview | null): string | null {
  if (overview && entry.estimatePrimary != null) {
    const adaptive = adaptivePrice(entry.estimatePrimary, entry.displayCurrency, overview);
    if (adaptive) return adaptive.text;
  }
  if (entry.estimateDisplay != null && entry.displayCurrency) {
    return `${formatAmount(entry.estimateDisplay)} ${shortCurrency(entry.displayCurrency)}`;
  }
  if (entry.estimatePrimary != null && entry.primaryCurrency) {
    return `${formatAmount(entry.estimatePrimary)} ${shortCurrency(entry.primaryCurrency)}`;
  }
  return null;
}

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
    checkedAt: null,
  };
}

export function OverlayView({ mode, onClose }: OverlayProps) {
  const app = useApp();
  const { pushToast } = useToast();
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
  const [listingAge, setListingAge] = useState<ListingAge>(DEFAULT_LISTING_AGE);
  const [priceMin, setPriceMin] = useState<number | undefined>(undefined);
  const [priceMax, setPriceMax] = useState<number | undefined>(undefined);
  const [priceCurrency, setPriceCurrency] = useState<string>(() => defaultTradePriceCurrency(app.game));
  const [sampleIndex, setSampleIndex] = useState(0);
  const [listingFocus, setListingFocus] = useState(-1);
  const [collapsed, setCollapsed] = useState(() => Boolean(app.settings.overlayStartCollapsed));
  const [overlayLocked, setOverlayLocked] = useState(false);
  const [stopwatchElapsed, setStopwatchElapsed] = useState(0);
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const stopwatchStartRef = useRef(0);
  const stopwatchRafRef = useRef<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const historyEntries = usePriceHistory();
  const [comparePin, setComparePin] = useState<CompareSnapshot | null>(() => {
    const stored = readStored<CompareSnapshot | null>(COMPARE_PIN_STORAGE_KEY, null);
    return stored && typeof stored.rawText === 'string' && (stored.game === 'poe1' || stored.game === 'poe2')
      ? stored
      : null;
  });
  const [extraExchange, setExtraExchange] = useState<{
    key: string;
    overview: ExchangeOverview;
    item: ExchangeItem;
  } | null>(null);
  const [currencyLookupLoading, setCurrencyLookupLoading] = useState(false);
  const runToken = useRef(0);
  const watchesRef = useRef<WatchUi[]>([]);
  const listingTypeRef = useRef<ListingType>('available');
  const listingAgeRef = useRef<ListingAge>(DEFAULT_LISTING_AGE);
  const priceMinRef = useRef<number | undefined>(undefined);
  const priceMaxRef = useRef<number | undefined>(undefined);
  const priceCurrencyRef = useRef<string>(defaultTradePriceCurrency(app.game));
  const settingsRef = useRef(app.settings);
  settingsRef.current = app.settings;
  const quickRef = useRef(quick);
  quickRef.current = quick;
  const toleranceRef = useRef<number | null>(null);
  const appRef = useRef(app);
  appRef.current = app;
  const lookupRef = useRef<LookupState>(EMPTY_LOOKUP);
  lookupRef.current = lookup;
  const lookupSeq = useRef(0);

  useEffect(() => {
    watchesRef.current = watches;
  }, [watches]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // The overlay stopwatch lives here rather than in OverlayTools so collapsing
  // the HUD (which unmounts the Tools tab) keeps it running. It is stopped and
  // reset when the overlay disappears, and this effect's cleanup cancels the
  // animation frame when the overlay view unmounts.
  useEffect(() => {
    if (!stopwatchRunning) return;
    stopwatchStartRef.current = performance.now() - stopwatchElapsed;
    const tick = () => {
      setStopwatchElapsed(performance.now() - stopwatchStartRef.current);
      stopwatchRafRef.current = requestAnimationFrame(tick);
    };
    stopwatchRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (stopwatchRafRef.current != null) cancelAnimationFrame(stopwatchRafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopwatchRunning]);

  useEffect(() => {
    if (comparePin) writeStored(COMPARE_PIN_STORAGE_KEY, comparePin);
    else removeStored(COMPARE_PIN_STORAGE_KEY);
  }, [comparePin]);

  const toggleStopwatch = useCallback(() => setStopwatchRunning((value) => !value), []);
  const resetStopwatch = useCallback(() => {
    setStopwatchRunning(false);
    setStopwatchElapsed(0);
  }, []);

  const closeLookup = useCallback(() => {
    const primary = lookupRef.current.open && lookupRef.current.primary;
    lookupSeq.current += 1;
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
      if (!item || lookupRef.current.resolving || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      // Holding a number key must open one browser tab, not one per key repeat.
      if (e.repeat || !/^[1-9]$/.test(e.key)) return;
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

  const clearAlerts = useCallback(() => {
    for (const watch of watchesRef.current) {
      if (watch.error) watch.es?.close();
    }
    setHits([]);
    setWatchMessage('');
    setWatches((prev) => prev.filter((w) => !w.error).map((w) => ({ ...w, hits: 0 })));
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

  const recordOverlayHistory = useCallback(
    (
      item: ParsedItem,
      filterList: StatFilter[],
      activeProfile: ProfileId,
      listings: TradeListing[],
      totalCount: number,
    ) => {
      if (isExchangeCurrencyItem(item)) return;
      const currentApp = appRef.current;
      const ov = currentApp.overview && currentApp.overview.game === item.game ? currentApp.overview : null;
      const disp = currentApp.displayCurrencyFor(item.game);
      const pricedForHistory = priceListings(listings, ov, disp);
      const baseEstimate =
        ov && pricedForHistory.length ? estimateFromListings(pricedForHistory, disp, filterList) : null;
      const est = baseEstimate && ov ? withDisplayValues(baseEstimate, ov) : null;
      const activePriceMin = priceMinRef.current;
      const activePriceMax = priceMaxRef.current;
      const hasPriceFilter = activePriceMin != null || activePriceMax != null;
      recordPriceHistory(
        {
          game: item.game,
          league: currentApp.leagueFor(item.game),
          rawText: item.rawText,
          name: item.name || item.baseType,
          baseType: item.baseType,
          rarity: item.rarity,
          icon: ov ? findExchangeMatch(ov, item.baseType)?.icon : undefined,
          itemLevel: item.itemLevel,
          stackSize: item.stackSize?.current,
          profile: activeProfile,
          listingType: listingTypeRef.current,
          listingAge: listingAgeRef.current,
          priceMin: activePriceMin,
          priceMax: activePriceMax,
          priceCurrency: hasPriceFilter ? priceCurrencyRef.current : undefined,
          displayCurrency: disp,
          primaryCurrency: ov?.primary,
          estimatePrimary: est?.amountPrimary ?? null,
          estimateLowPrimary: est?.lowPrimary ?? null,
          estimateHighPrimary: est?.highPrimary ?? null,
          estimateDisplay: est?.amountDisplay ?? null,
          estimateLowDisplay: est?.lowDisplay ?? null,
          estimateHighDisplay: est?.highDisplay ?? null,
          reliability: est?.reliability,
          sampleSize: est?.usedSampleSize,
          totalListings: totalCount,
        },
        { consolidate: true },
      );
    },
    [],
  );

  const searchItemInternal = useCallback(
    async (
      item: ParsedItem,
      filterList: StatFilter[],
      token: number,
      profile: ProfileId,
      tolerance: number | null,
      recordHistory = true,
    ) => {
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
        checkedAt: Date.now(),
      }));
      try {
        const activePriceMin = priceMinRef.current;
        const activePriceMax = priceMaxRef.current;
        const hasPriceFilter = activePriceMin != null || activePriceMax != null;
        const query = buildTradeQuery(item, filterList, {
          profile,
          listingType: listingTypeRef.current,
          listingAge: listingAgeRef.current,
          ...(hasPriceFilter
            ? { currency: priceCurrencyRef.current, priceMin: activePriceMin, priceMax: activePriceMax }
            : {}),
        });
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
        if (!res.result.length) {
          if (recordHistory) recordOverlayHistory(item, filterList, profile, [], res.total);
          return;
        }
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
        if (recordHistory) recordOverlayHistory(item, filterList, profile, fetched.listings, res.total);
      } catch (err) {
        if (token !== runToken.current) return;
        setQuick((prev) => ({
          ...prev,
          stage: 'error',
          error: err instanceof Error ? err.message : 'Price check failed.',
        }));
      }
    },
    [app, recordOverlayHistory],
  );

  const checkItem = useCallback(
    async (text: string, profileOverride?: ProfileId, recordHistory = true, foregroundGame?: GameId) => {
      const token = ++runToken.current;
      const preferred = profileOverride ?? (settingsRef.current.defaultProfile as ProfileId) ?? 'quick';
      // The overlay always needs affix filters so the HUD can show roll ranges.
      const profile: ProfileId = preferred === 'crafting' ? 'quick' : preferred;
      // Keep a selected Within % across lookups until changed manually or reset.
      const carriedTolerance = toleranceRef.current;
      setQuick({ ...emptyQuick(), rawText: text, stage: 'parsing', tolerance: carriedTolerance });
      let item: ParsedItem;
      try {
        const localizedText = await localizeItemForParsing(text, foregroundGame ?? app.game);
        if (token !== runToken.current) return;
        item = parseItem(localizedText, { game: app.game, foregroundGame });
      } catch (err) {
        if (token !== runToken.current) return;
        setQuick({
          ...emptyQuick(),
          rawText: text,
          tolerance: carriedTolerance,
          error: err instanceof Error ? err.message : 'Could not read the item.',
        });
        return;
      }
      if (item.game !== app.game) app.setGame(item.game);
      const nextPriceCurrency = normalizeTradePriceCurrency(item.game, priceCurrencyRef.current);
      if (nextPriceCurrency !== priceCurrencyRef.current) {
        priceCurrencyRef.current = nextPriceCurrency;
        setPriceCurrency(nextPriceCurrency);
      }
      setQuick({
        ...emptyQuick(),
        parsed: item,
        rawText: text,
        stage: 'parsing',
        profile,
        tolerance: carriedTolerance,
      });
      if (isExchangeCurrencyItem(item)) {
        setQuick({
          ...emptyQuick(),
          parsed: item,
          rawText: text,
          stage: 'done',
          profile,
          tolerance: carriedTolerance,
          checkedAt: Date.now(),
        });
        return;
      }
      try {
        const [stats, baseTypes] = await Promise.all([
          loadTradeStats(item.game),
          loadTradeBaseTypes(item.game).catch(() => EMPTY_TRADE_BASE_TYPE_CATALOG),
        ]);
        if (token !== runToken.current) return;
        item = withResolvedBaseType(item, baseTypes);
        const built = buildStatFilters(item, stats, profile);
        const nextFilters = carriedTolerance != null ? applyTolerance(built.filters, carriedTolerance) : built.filters;
        await searchItemInternal(item, nextFilters, token, profile, carriedTolerance, recordHistory);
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
      if (sample) void checkItem(sample.text, undefined, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bridge events from the Electron shell.
  useEffect(() => {
    if (!bridge) return;
    const offClip = bridge.onClipboardItem((payload) => {
      setTab('price');
      void checkItem(payload.text, undefined, true, payload.game);
    });
    const offVisibility = bridge.onOverlayVisibility((visible) => {
      // Clear a chooser opened from the game when the overlay hides on blur so
      // the next overlay open starts from the normal HUD.
      if (!visible) {
        lookupSeq.current += 1;
        setLookup(EMPTY_LOOKUP);
        setOverlayLocked(false);
        setStopwatchRunning(false);
        setStopwatchElapsed(0);
      } else {
        setCollapsed(Boolean(settingsRef.current.overlayStartCollapsed));
      }
    });
    const offLocked = bridge.onOverlayLocked((locked) => setOverlayLocked(locked));
    const offLookup = bridge.onLookupItem((payload) => {
      setTab('price');
      const seq = ++lookupSeq.current;
      void (async () => {
        const current = quickRef.current.parsed;
        let item: ParsedItem | null = null;
        let error: string | null = null;
        if (!payload.fromGame && current) {
          // Ctrl + Q while the HUD is open: look up the item already on screen.
          item = current;
        } else if (payload.text?.trim()) {
          try {
            const localizedText = await localizeItemForParsing(payload.text, payload.game ?? appRef.current.game);
            if (seq !== lookupSeq.current) return;
            item = parseItem(localizedText, {
              game: appRef.current.game,
              foregroundGame: payload.game,
            });
          } catch (err) {
            error = err instanceof Error ? err.message : 'Clipboard does not contain a readable item.';
          }
        } else {
          error = `Clipboard is empty. Hover an item in-game and press ${settingsRef.current.lookupKey || 'Ctrl+Q'}.`;
        }
        if (seq !== lookupSeq.current) return;
        if (item && item.game !== appRef.current.game) appRef.current.setGame(item.game);
        const primary = !payload.overlayWasVisible;
        const needsResolution = Boolean(item && item.rarity === 'magic');
        setLookup({
          open: true,
          item,
          error,
          primary,
          ...(needsResolution ? { resolving: true } : {}),
        });
        // Ctrl + Q copies the raw Magic display name (prefix + base + suffix)
        // with no separate base-type line. Resolve it within the item's class
        // before building lookup links so "Tyrannical Hexed Blade of Assimilation"
        // links to Hexed Blade instead of the full magic name.
        if (item && needsResolution) {
          void loadTradeBaseTypes(item.game)
            .catch(() => EMPTY_TRADE_BASE_TYPE_CATALOG)
            .then((baseTypes) => {
              if (seq !== lookupSeq.current) return;
              const resolved = withResolvedBaseType(item, baseTypes);
              setLookup({ open: true, item: resolved, error: null, primary });
            });
        }
      })();
    });
    const offTradeAuth = bridge.onTradeAuth((state) => {
      if (!state.loggedIn) return;
      // Re-fetch the item on screen after sign-in so Instant Buyout listings
      // receive hideout tokens and offer the direct Travel button.
      const snapshot = quickRef.current;
      const item = snapshot.parsed;
      if (!item || !snapshot.rawText) return;
      if (isExchangeCurrencyItem(item)) return;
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
      offLocked();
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
          if (item && snapshot.rawText && !isExchangeCurrencyItem(item) && snapshot.filters.length) {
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
    window.addEventListener('poe-mirror-trader:tracker-changed', refresh);
    window.addEventListener('storage', refresh);
    const offWhisper = bridge?.onWhisperLine((payload) => {
      const parsed = parseWhisperLine(payload.line);
      if (!parsed?.item || parsed.priceAmount == null || !parsed.priceCurrency) return;
      const lineGame = payload.game ?? appRef.current.game;
      const offer = offerFromWhisper(parsed, lineGame, appRef.current.leagueFor(lineGame));
      if (!offer) return;
      const before = new Set(loadOffers().map((o) => o.id));
      const saved = addOffer(offer);
      if (!before.has(saved.id)) {
        const current = appRef.current;
        if (saved.game !== current.game || saved.league !== current.league) {
          current.switchToGame(saved.game, saved.league);
        }
      }
      if (settingsRef.current.soundAlerts) playAlertTone();
      refresh();
    });
    return () => {
      window.removeEventListener('poe-mirror-trader:tracker-changed', refresh);
      window.removeEventListener('storage', refresh);
      offWhisper?.();
    };
  }, [bridge]);

  const parsed = quick.parsed;
  const recentEntries = useMemo(() => [...historyEntries].sort((a, b) => b.at - a.at).slice(0, 3), [historyEntries]);
  const sellerCategory = parsed ? tradeCategoryOption(parsed) : null;
  const sellerRarity = parsed ? tradeRarityOption(parsed) : null;
  const baseOverviewFor = parsed && app.overview && app.overview.game === parsed.game ? app.overview : null;
  const displayCurrency = parsed ? app.displayCurrencyFor(parsed.game) : app.displayCurrency;
  const checkingCurrency = Boolean(parsed && isExchangeCurrencyItem(parsed));
  const currencyKey =
    parsed && checkingCurrency ? `${parsed.game}:${app.leagueFor(parsed.game)}:${parsed.rawText}` : null;
  const extraForItem = extraExchange && extraExchange.key === currencyKey ? extraExchange : null;
  const overviewFor = checkingCurrency ? (extraForItem?.overview ?? baseOverviewFor) : baseOverviewFor;
  const exchangeMatch = useMemo(() => {
    if (!checkingCurrency || !parsed) return null;
    if (baseOverviewFor) {
      const baseMatch =
        findExchangeMatch(baseOverviewFor, parsed.baseType) ??
        (parsed.name ? findExchangeMatch(baseOverviewFor, parsed.name) : undefined);
      if (baseMatch) return baseMatch;
    }
    return extraForItem?.item ?? null;
  }, [checkingCurrency, parsed, baseOverviewFor, extraForItem]);
  useEffect(() => {
    if (!parsed || !checkingCurrency) {
      setExtraExchange(null);
      setCurrencyLookupLoading(false);
      return;
    }
    if (exchangeMatch) {
      setExtraExchange(null);
      setCurrencyLookupLoading(false);
      return;
    }
    const key = `${parsed.game}:${app.leagueFor(parsed.game)}:${parsed.rawText}`;
    let cancelled = false;
    setCurrencyLookupLoading(true);
    void findExchangeForItem(parsed, app.leagueFor(parsed.game), baseOverviewFor)
      .then((result) => {
        if (cancelled) return;
        setExtraExchange(result ? { key, overview: result.overview, item: result.item } : null);
      })
      .catch(() => {
        if (!cancelled) setExtraExchange(null);
      })
      .finally(() => {
        if (!cancelled) setCurrencyLookupLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // exchangeMatch identifies whether the base Currency feed already matched;
    // extra category lookup runs only when it did not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, checkingCurrency, baseOverviewFor, app.leagueFor]);
  const priced = useMemo(
    () => priceListings(quick.listings, overviewFor, displayCurrency),
    [quick.listings, overviewFor, displayCurrency],
  );
  const topListings = priced.slice(0, 3);
  const listingKey = topListings.map((listing) => listing.id).join('|');

  useEffect(() => {
    setListingFocus(-1);
  }, [listingKey]);

  useEffect(() => {
    if (listingFocus < 0) return;
    const wrap = document.querySelectorAll<HTMLElement>('.hud-listings .listing-wrap')[listingFocus];
    wrap?.scrollIntoView({ block: 'nearest' });
  }, [listingFocus]);

  // Keyboard navigation of the overlay price listings: Up/Down highlights a
  // listing, Enter triggers its primary action (Whisper, Travel or Seller).
  useEffect(() => {
    if (tab !== 'price') return;
    const onKey = (e: KeyboardEvent) => {
      if (lookupRef.current.open) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
      // Enter triggers Whisper / Travel / Seller; never repeat it while held.
      if (e.key === 'Enter' && e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'Enter' && target?.closest('button, a')) return;
      const wrappers = Array.from(document.querySelectorAll<HTMLElement>('.hud-listings .listing-wrap'));
      if (!wrappers.length) return;
      if (e.key === 'Enter') {
        if (listingFocus < 0 || listingFocus >= wrappers.length) return;
        const action = wrappers[listingFocus].querySelector<HTMLElement>(
          '.listing-card__actions .btn, .listing-card__actions a.btn',
        );
        if (!action) return;
        e.preventDefault();
        action.click();
        return;
      }
      e.preventDefault();
      setListingFocus((prev) => {
        if (e.key === 'ArrowDown') return prev < 0 ? 0 : (prev + 1) % wrappers.length;
        return prev <= 0 ? wrappers.length - 1 : prev - 1;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, listingFocus]);

  const estimate = useMemo<PriceEstimate | null>(() => {
    if (!parsed) return null;
    if (checkingCurrency) {
      if (exchangeMatch && overviewFor)
        return estimateFromExchange(exchangeMatch, overviewFor, displayCurrency, parsed.stackSize?.current ?? 1);
      return null;
    }
    if (!overviewFor || !priced.length) return null;
    const base = estimateFromListings(priced, displayCurrency, quick.filters);
    return base ? withDisplayValues(base, overviewFor) : null;
  }, [parsed, checkingCurrency, exchangeMatch, overviewFor, displayCurrency, priced, quick.filters]);
  const currencyTrade = useMemo(() => {
    if (!checkingCurrency || !exchangeMatch || !overviewFor) return null;
    return bestWholeCurrencyTradeFor(exchangeMatch.primaryValue, exchangeMatch.id, overviewFor);
  }, [checkingCurrency, exchangeMatch, overviewFor]);
  const currencyTradeLookup = exchangeMatch
    ? {
        short: coreCurrencyShort(exchangeMatch.id),
        label: currencyLookupLabel(exchangeMatch.id, exchangeMatch.name),
      }
    : null;

  const currentCompareMetrics = useMemo(() => (parsed ? compareMetrics(parsed) : {}), [parsed]);
  const currentAffixCanonicals = useMemo(() => new Set(parsed ? compareAffixCanonicals(parsed) : []), [parsed]);
  const isCurrentPinned = Boolean(
    comparePin && parsed && comparePin.game === parsed.game && comparePin.rawText === quick.rawText,
  );
  const sharedAffixTexts = useMemo(() => {
    if (!comparePin || !parsed) return [];
    const pinnedSet = new Set(comparePin.affixCanonicals);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const filter of quick.filters) {
      if (filter.pseudo || filter.derived || filter.openAffix) continue;
      if (
        !pinnedSet.has(filter.canonical) ||
        !currentAffixCanonicals.has(filter.canonical) ||
        seen.has(filter.canonical)
      ) {
        continue;
      }
      seen.add(filter.canonical);
      out.push(filter.text);
    }
    return out;
  }, [comparePin, parsed, quick.filters, currentAffixCanonicals]);
  const compareMetricIds =
    comparePin && parsed && comparePin.game === parsed.game
      ? Array.from(new Set([...Object.keys(comparePin.metrics), ...Object.keys(currentCompareMetrics)]))
      : [];
  const comparePriceDelta =
    comparePin &&
    parsed &&
    comparePin.game === parsed.game &&
    estimate?.amountPrimary != null &&
    comparePin.estimatePrimary != null
      ? estimate.amountPrimary - comparePin.estimatePrimary
      : null;
  const compareCurrency =
    overviewFor?.primary ?? estimate?.displayCurrency ?? comparePin?.primaryCurrency ?? displayCurrency;
  const comparePinnedPriceLabel =
    comparePin?.estimatePrimary != null
      ? (adaptivePrice(comparePin.estimatePrimary, comparePin.primaryCurrency ?? displayCurrency, overviewFor)?.text ??
        `${formatAmount(comparePin.estimatePrimary)} ${shortCurrency(comparePin.primaryCurrency ?? compareCurrency)}`)
      : 'No estimate';
  const compareCurrentPriceLabel =
    estimate?.amountPrimary != null
      ? (adaptivePrice(estimate.amountPrimary, displayCurrency, overviewFor)?.text ??
        (overviewFor?.primary
          ? `${formatAmount(estimate.amountPrimary)} ${shortCurrency(overviewFor.primary)}`
          : estimate.amountDisplay != null
            ? `${formatAmount(estimate.amountDisplay)} ${shortCurrency(estimate.displayCurrency)}`
            : 'No estimate'))
      : 'No estimate';

  const busy = quick.stage === 'parsing' || quick.stage === 'searching' || quick.stage === 'fetching';
  const samples = SAMPLE_ITEMS[app.game] ?? [];
  const nextSample = samples.length ? samples[sampleIndex % samples.length] : null;
  const activeOffers = offers.filter(
    (o) =>
      o.game === app.game &&
      o.league === app.league &&
      (o.status === 'new' || o.status === 'invited' || o.status === 'trading'),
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
  const overlayOpacity = Math.min(1, Math.max(0.5, app.settings.overlayOpacity ?? 1));
  const overlayScale = Math.min(1.15, Math.max(0.85, app.settings.overlayScale ?? 1));
  const overlayStyle = {
    '--hud-opacity': overlayOpacity,
    '--hud-scale': overlayScale,
  } as CSSProperties;

  function toggleComparePin() {
    if (!parsed) return;
    if (isCurrentPinned) {
      setComparePin(null);
      pushToast('Unpinned comparison item.', 'info', 'Compare');
      return;
    }
    setComparePin({
      game: parsed.game,
      rawText: quick.rawText,
      name: parsed.name || parsed.baseType,
      baseType: parsed.baseType,
      rarity: parsed.rarity,
      estimatePrimary: estimate?.amountPrimary ?? null,
      primaryCurrency: overviewFor?.primary ?? estimate?.displayCurrency ?? null,
      metrics: compareMetrics(parsed),
      affixCanonicals: compareAffixCanonicals(parsed),
      pinnedAt: Date.now(),
    });
    pushToast(`Pinned ${parsed.name || parsed.baseType} for comparison.`, 'info', 'Compare');
  }

  function openLookupForCurrent() {
    if (!parsed) return;
    setLookup({ open: true, item: parsed, error: null, primary: false });
  }

  function updateQuickFilter(key: string, patch: Partial<StatFilter>) {
    const prev = quickRef.current;
    const target = prev.filters.find((f) => f.key === key);
    const filters = prev.filters.map((filter) => {
      if (filter.key !== key) return filter;
      const merged = applyFilterUpdate(filter, patch);
      // When a previously disabled affix is switched on, fill a sensible
      // minimum from the currently selected tolerance (or 85% by default).
      if (patch.enabled === true && merged.value != null && merged.min == null && merged.max == null) {
        merged.min = toleranceMinimum(merged, prev.tolerance ?? 85);
      }
      return merged;
    });
    const derivedToggle = Boolean((target?.derived || target?.openAffix) && typeof patch.enabled === 'boolean');
    if (!derivedToggle) toleranceRef.current = null;
    const nextState: QuickState = derivedToggle
      ? { ...prev, filters, isDirty: false }
      : { ...prev, filters, isDirty: true, tolerance: null };
    // Keep the ref in sync immediately so the follow-up search sees the toggle.
    quickRef.current = nextState;
    setQuick(nextState);
    // Ticking / unticking a derived DPS/defence threshold or an open
    // prefix/suffix filter searches immediately, updating the trade-site link.
    if (derivedToggle) {
      const item = prev.parsed;
      if (!item || !prev.rawText) return;
      if (isExchangeCurrencyItem(item)) return;
      if (prev.stage === 'parsing' || prev.stage === 'searching' || prev.stage === 'fetching') return;
      const token = ++runToken.current;
      void searchItemInternal(item, filters, token, prev.profile, prev.tolerance);
    }
  }

  function applyQuickTolerance(percent: number) {
    const item = parsed;
    if (!item || checkingCurrency || busy || !quick.filters.length) return;
    const nextFilters = applyTolerance(quick.filters, percent);
    toleranceRef.current = percent;
    const token = ++runToken.current;
    void searchItemInternal(item, nextFilters, token, quick.profile, percent);
  }

  function clearQuickItem() {
    runToken.current += 1;
    const cleared = emptyQuick();
    quickRef.current = cleared;
    setQuick(cleared);
    setListingFocus(-1);
  }

  function clearQuickAffixes() {
    const snapshot = quickRef.current;
    if (checkingCurrency || busy) return;
    if (!snapshot.filters.some((filter) => filter.enabled)) return;
    const filters = snapshot.filters.map((filter) => (filter.enabled ? { ...filter, enabled: false } : filter));
    toleranceRef.current = null;
    const nextState: QuickState = { ...snapshot, filters, isDirty: true, tolerance: null };
    quickRef.current = nextState;
    setQuick(nextState);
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

  function rerunQuickForFilterChange() {
    const snapshot = quickRef.current;
    const item = snapshot.parsed;
    if (!item || !snapshot.rawText) return;
    if (isExchangeCurrencyItem(item)) return;
    if (snapshot.stage === 'parsing' || snapshot.stage === 'searching' || snapshot.stage === 'fetching') return;
    if (!snapshot.filters.length) {
      void checkItem(snapshot.rawText, snapshot.profile);
      return;
    }
    const token = ++runToken.current;
    void searchItemInternal(item, snapshot.filters, token, snapshot.profile, snapshot.tolerance);
  }

  function changeListingType(next: ListingType) {
    if (next === listingTypeRef.current) return;
    listingTypeRef.current = next;
    setListingType(next);
    rerunQuickForFilterChange();
  }

  function changeListingAge(next: ListingAge) {
    if (next === listingAgeRef.current) return;
    listingAgeRef.current = next;
    setListingAge(next);
    rerunQuickForFilterChange();
  }

  function applyPriceRange(min?: number, max?: number, currency?: string) {
    const cleanMin = typeof min === 'number' && Number.isFinite(min) && min >= 0 ? min : undefined;
    const cleanMax = typeof max === 'number' && Number.isFinite(max) && max >= 0 ? max : undefined;
    if (cleanMin != null && cleanMax != null && cleanMin > cleanMax) return;
    const targetGame = quickRef.current.parsed?.game ?? app.game;
    const nextCurrency = normalizeTradePriceCurrency(targetGame, currency ?? priceCurrencyRef.current);
    priceMinRef.current = cleanMin;
    priceMaxRef.current = cleanMax;
    priceCurrencyRef.current = nextCurrency;
    setPriceMin(cleanMin);
    setPriceMax(cleanMax);
    setPriceCurrency(nextCurrency);
    rerunQuickForFilterChange();
  }

  async function pasteFromClipboard() {
    const text = await readClipboardText();
    if (!text.trim()) {
      pushToast('Clipboard is empty. Hover an item in-game and copy it first.', 'warning');
      return;
    }
    await checkItem(text);
  }

  async function openRecentHistoryEntry(entry: PriceCheckHistoryEntry) {
    listingTypeRef.current = entry.listingType;
    setListingType(entry.listingType);
    listingAgeRef.current = entry.listingAge;
    setListingAge(entry.listingAge);
    const nextPriceCurrency = normalizeTradePriceCurrency(entry.game, entry.priceCurrency ?? priceCurrencyRef.current);
    priceMinRef.current = entry.priceMin;
    priceMaxRef.current = entry.priceMax;
    priceCurrencyRef.current = nextPriceCurrency;
    setPriceMin(entry.priceMin);
    setPriceMax(entry.priceMax);
    setPriceCurrency(nextPriceCurrency);
    if (entry.game !== appRef.current.game) appRef.current.setGame(entry.game);
    await checkItem(entry.rawText, entry.profile, false);
  }

  async function copyForCraft() {
    const item = parsed;
    if (!item) return;
    const { copied, url } = await copyItemForCraftOfExile(item.rawText, item.game);
    if (!copied) {
      pushToast('Could not copy the item text to the clipboard.', 'error', 'Craft of Exile');
      return;
    }
    if (looksLikeAdvancedItemText(item.rawText) || item.mods.length === 0) {
      pushToast(
        `Copied advanced item text — paste it into Craft of Exile → Import an item at ${url.replace(/^https?:\/\//, '').split('?')[0]}.`,
        'success',
        'Craft of Exile',
      );
    } else {
      pushToast(
        'Copied item text, but it looks like a plain Ctrl+C copy. Hover the item in-game and press Ctrl+D (now uses Ctrl+Alt+C) for a Craft of Exile-compatible copy.',
        'warning',
        'Craft of Exile',
      );
    }
  }

  async function whisperListing(listing: PricedListing) {
    if (!parsed) return;
    if (!listing.whisper && !listing.price) {
      pushToast('This listing has no whisper attached.', 'warning');
      return;
    }
    const league = app.leagueFor(parsed.game);
    const offer = offerFromListingForOverlay(listing, parsed.game, league);
    const res = await sendToGame(offer.message);
    if (res === 'sent') {
      addOffer(offer);
      pushToast(`Whispered ${listing.account.ign || listing.account.name}.`, 'success');
    } else if (res === 'copied') {
      addOffer(offer);
      pushToast('Whisper copied — the desktop app sends it to game chat.', 'info');
    } else {
      pushToast('Could not copy the whisper.', 'error');
    }
  }

  async function startWatch() {
    if (!parsed || !quick.query || quick.isDirty) {
      pushToast(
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
      pushToast('Two overlay watches are already running. Stop one first.', 'warning');
      return;
    }
    const label = parsed.name || parsed.baseType;
    const runGame = parsed.game;
    const runLeague = app.leagueFor(runGame);
    const watchQuery = quick.query;
    const watchSellerCategory = tradeCategoryOption(parsed);
    const watchSellerRarity = tradeRarityOption(parsed);
    try {
      const info = await api.startLive({ game: runGame, league: runLeague, query: watchQuery });
      const ui: WatchUi = {
        id: info.id,
        label,
        game: runGame,
        league: runLeague,
        sellerCategory: watchSellerCategory,
        sellerRarity: watchSellerRarity,
        total: info.total,
        hits: 0,
      };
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
          setWatches((prev) =>
            prev.map((w) =>
              w.id === info.id ? { ...w, hits: w.hits + incoming.length, total: data.total ?? w.total } : w,
            ),
          );
          setHits((prev) =>
            [
              ...incoming.map((listing) => ({
                key: `${info.id}-${listing.id}`,
                game: runGame,
                league: runLeague,
                sellerCategory: watchSellerCategory,
                sellerRarity: watchSellerRarity,
                listing,
                at: now,
              })),
              ...prev,
            ].slice(0, 20),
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
      pushToast(`Watching ${label} in ${runLeague}.`, 'success', 'Live watch started');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not start live watch.', 'error');
    }
  }

  async function offerAction(offer: TradeOffer, action: OfferAction) {
    if (action === 'decline') {
      setOfferStatus(offer.id, 'declined');
      setOffers(loadOffers());
      return;
    }
    if (action === 'sold') {
      if (offer.direction === 'out') {
        // You whispered a seller: completing this is a purchase, not a sale.
        // Send the same customizable Thank seller message as the Completed
        // button, while leaving thankedAt unset so the Completed buttons stay
        // manually usable.
        updateOffer(offer.id, { status: 'completed', completedAt: Date.now() });
        setOffers(loadOffers());
        const thank = tradeActionCommand(offer, 'thank', app.settings.tradeMessageTemplates);
        const res = thank ? await sendToGame(thank) : 'failed';
        if (res === 'sent') pushToast('Marked as bought and thanked the seller.', 'success');
        else if (res === 'copied') pushToast('Marked as bought. Thank-you copied - paste it in game chat.', 'info');
        else pushToast('Marked as bought.', 'success');
        return;
      }
      const ov = app.overview && app.overview.game === offer.game ? app.overview : null;
      const revenue = ov ? convertToPrimary(offer.priceAmount, offer.priceCurrency, ov) : null;
      // Marking an item sold always completes the request; without exchange
      // rates the ledger entry is skipped with a warning instead of leaving
      // the offer stuck in the Trading state.
      updateOffer(offer.id, { status: 'completed', completedAt: Date.now() });
      if (revenue != null) {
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
        pushToast(`Sale recorded: ${offer.item}.`, 'success', 'Marked sold');
      } else {
        setOffers(loadOffers());
        pushToast(
          `Marked ${offer.item} as sold. Exchange rates are unavailable, so the sale was not added to the ledger.`,
          'warning',
          'Marked sold',
        );
      }
      return;
    }
    const command =
      action === 'invite'
        ? `/invite ${offer.buyer}`
        : action === 'hideout'
          ? `/hideout ${offer.buyer}`
          : `/tradewith ${offer.buyer}`;
    const res = await sendToGame(command);
    if (action === 'invite') setOfferStatus(offer.id, 'invited');
    if (action === 'trade') setOfferStatus(offer.id, 'trading');
    setOffers(loadOffers());
    if (res === 'sent') pushToast(`Sent “${command}”.`, 'success');
    else if (res === 'copied') pushToast(`Copied “${command}”.`, 'info');
    else pushToast('Could not copy the command.', 'error');
  }

  const closeOverlay = () => {
    if (mode === 'preview') onClose?.();
    else bridge?.hideOverlay();
  };

  // Ctrl + Q from the game opens the overlay as a focused lookup chooser.
  if (lookup.open && lookup.primary) {
    return (
      <div className={cx('overlay-root', mode === 'preview' && 'overlay-root--preview')} style={overlayStyle}>
        {mode === 'preview' && <PreviewGameBackdrop />}
        <LookupCard
          item={lookup.item}
          error={lookup.error}
          resolving={lookup.resolving}
          hotkey={lookupKeyLabel}
          onClose={closeLookup}
          onOpen={openLookupLink}
        />
        {mode === 'desktop' && <ToastHost />}
      </div>
    );
  }

  return (
    <div className={cx('overlay-root', mode === 'preview' && 'overlay-root--preview')} style={overlayStyle}>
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

      <div className={cx('hud', collapsed && 'hud--collapsed')}>
        <header className="hud__head">
          <div className="hud__brand">
            <BrandMark size={26} />
            <div>
              <div className="hud__title">POE MIRROR TRADER</div>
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
            {parsed && (
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={clearQuickItem}
                title="Clear last checked item"
                aria-label="Clear last checked item"
              >
                <Eraser size={15} />
              </button>
            )}
            {mode === 'desktop' && (
              <button
                type="button"
                className={cx('icon-btn icon-btn--sm', overlayLocked && 'is-active')}
                onClick={() => void bridge?.setOverlayLocked(!overlayLocked)}
                disabled={!bridge}
                title={
                  overlayLocked
                    ? 'Unpin overlay (allow it to hide when clicking away)'
                    : 'Pin overlay open (keep it visible when clicking away)'
                }
                aria-label={overlayLocked ? 'Unpin overlay' : 'Pin overlay open'}
              >
                {overlayLocked ? <Lock size={15} /> : <LockOpen size={15} />}
              </button>
            )}
            <button
              type="button"
              className="icon-btn icon-btn--sm"
              onClick={() => setCollapsed((value) => !value)}
              title={collapsed ? 'Expand overlay' : 'Collapse overlay'}
              aria-label={collapsed ? 'Expand overlay' : 'Collapse overlay'}
              aria-expanded={!collapsed}
            >
              {collapsed ? <Maximize2 size={15} /> : <Minimize2 size={15} />}
            </button>
            <button type="button" className="icon-btn icon-btn--sm" onClick={closeOverlay} title="Close overlay (Esc)">
              <X size={16} />
            </button>
          </div>
        </header>

        {collapsed && stopwatchRunning && (
          <div className="hud-collapsed-stopwatch" role="timer" aria-live="off">
            <Clock3 size={13} />
            <span>Stopwatch</span>
            <strong>{formatClock(stopwatchElapsed)}</strong>
          </div>
        )}

        {overlayLocked && (
          <div className="hud-locked" role="status">
            <Lock size={11} /> Overlay pinned open - stays visible when clicking away &middot; click the pin again to
            unpin
          </div>
        )}

        {!collapsed && (
          <>
            <nav className="hud__tabs" role="tablist">
              {(
                [
                  ['price', 'Price', Activity, 0],
                  ['alerts', 'Alerts', BellRing, hits.length],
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
                      disabled={busy || !samples.length}
                      title={
                        nextSample
                          ? `Load sample: ${nextSample.label} — ${nextSample.hint}. Click again to cycle through samples.`
                          : 'No sample item for this game.'
                      }
                      onClick={() => {
                        if (!nextSample) return;
                        setSampleIndex((index) => (index + 1) % samples.length);
                        void checkItem(nextSample.text, undefined, false);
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
                    <label className="hud-seller-filter" title="Hide listings older than the selected age">
                      <span>Listed</span>
                      <select
                        value={listingAge}
                        onChange={(e) => changeListingAge(e.target.value as ListingAge)}
                        disabled={busy}
                        aria-label="Listing age"
                      >
                        {LISTING_AGES.map((age) => (
                          <option key={age.id} value={age.id} title={age.hint}>
                            {age.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <PriceRangeFilter
                      game={parsed?.game ?? app.game}
                      min={priceMin}
                      max={priceMax}
                      currency={priceCurrency}
                      disabled={busy}
                      compact
                      onApply={applyPriceRange}
                    />
                  </div>

                  {recentEntries.length > 0 && (
                    <div className="hud-recent" aria-label="Recent price checks">
                      <span className="hud-recent__label">Recent</span>
                      <div className="hud-recent__list">
                        {recentEntries.map((entry) => {
                          const entryOverview =
                            app.overview && app.overview.game === entry.game && app.overview.league === entry.league
                              ? app.overview
                              : null;
                          const estimateLabel = historyEstimateLabel(entry, entryOverview);
                          const active = Boolean(
                            parsed && parsed.game === entry.game && quick.rawText === entry.rawText,
                          );
                          const checkedLabel = relativeTime(new Date(entry.at).toISOString(), nowTick);
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              className={cx('hud-recent__item', active && 'is-active')}
                              onClick={() => void openRecentHistoryEntry(entry)}
                              title={`${entry.name || entry.baseType} - ${entry.baseType} - ${entry.league} - checked ${checkedLabel}`}
                            >
                              <span className={cx('history-game-dot', entry.game)} />
                              <span className={cx('hud-recent__name', `rarity-text-${entry.rarity}`)}>
                                {entry.name || entry.baseType}
                              </span>
                              {estimateLabel && <span className="hud-recent__price">{estimateLabel}</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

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
                          In the desktop app, <kbd>Ctrl + D</kbd> copies the hovered item and opens this HUD. You can
                          also copy with <kbd>Ctrl + C</kbd> and press <strong>Check clipboard</strong>.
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
                          <div className={cx('hud-item__name', `rarity-text-${parsed.rarity}`)}>
                            {parsed.name || parsed.baseType}
                          </div>
                          <div className="hud-item__meta">
                            {parsed.name ? `${parsed.baseType} · ` : ''}
                            {parsed.rarity}
                            {parsed.itemLevel != null ? ` · ilvl ${parsed.itemLevel}` : ''}
                            {parsed.isCorrupted ? ' · corrupted' : ''}
                            {quick.checkedAt != null && (
                              <span className="hud-item__checked">
                                {' '}
                                · checked {relativeTime(new Date(quick.checkedAt).toISOString(), nowTick)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="hud-item__actions">
                          <button
                            type="button"
                            className={cx('btn btn--sm', isCurrentPinned ? 'btn--gold' : 'btn--outline')}
                            onClick={toggleComparePin}
                            title={
                              isCurrentPinned
                                ? 'Unpin comparison item'
                                : comparePin
                                  ? 'Replace pinned comparison with this item'
                                  : 'Pin this item to compare with the next Ctrl+D item'
                            }
                            aria-pressed={isCurrentPinned}
                          >
                            <Pin size={13} /> {isCurrentPinned ? 'Pinned' : 'Compare'}
                          </button>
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

                      {comparePin && (
                        <div className="hud-compare" role="region" aria-label="Item comparison">
                          <div className="hud-compare__head">
                            <span className="hud-compare__title">
                              <Pin size={11} /> Compare
                            </span>
                            <button
                              type="button"
                              className="icon-btn icon-btn--sm"
                              onClick={() => setComparePin(null)}
                              title="Unpin comparison item"
                              aria-label="Unpin comparison"
                            >
                              <X size={12} />
                            </button>
                          </div>
                          {parsed && comparePin.game === parsed.game ? (
                            <>
                              <div className="hud-compare__grid">
                                <div className="hud-compare__item">
                                  <span>Pinned</span>
                                  <strong>{comparePin.name}</strong>
                                  <small>{comparePinnedPriceLabel}</small>
                                </div>
                                <div className="hud-compare__item">
                                  <span>Current</span>
                                  <strong>{parsed.name || parsed.baseType}</strong>
                                  <small>
                                    {compareCurrentPriceLabel}
                                    {comparePriceDelta != null && (
                                      <em
                                        className={cx(
                                          comparePriceDelta > 0 ? 'is-up' : comparePriceDelta < 0 ? 'is-down' : '',
                                        )}
                                      >
                                        {comparePriceDelta > 0 ? '+' : comparePriceDelta < 0 ? '-' : ''}
                                        {formatAmount(Math.abs(comparePriceDelta))} {shortCurrency(compareCurrency)}
                                      </em>
                                    )}
                                  </small>
                                </div>
                              </div>
                              {compareMetricIds.length > 0 && (
                                <div className="hud-compare__metrics">
                                  {compareMetricIds.map((id) => {
                                    const pinnedValue = comparePin.metrics[id];
                                    const currentValue = currentCompareMetrics[id];
                                    const delta =
                                      pinnedValue != null && currentValue != null ? currentValue - pinnedValue : null;
                                    return (
                                      <span
                                        key={id}
                                        className={cx(
                                          delta != null && delta > 0
                                            ? 'is-up'
                                            : delta != null && delta < 0
                                              ? 'is-down'
                                              : '',
                                        )}
                                      >
                                        {COMPARE_METRIC_LABELS[id] ?? id}:{' '}
                                        {currentValue != null ? formatDerivedValue(currentValue) : '-'}
                                        {delta != null && (
                                          <em>
                                            {delta > 0 ? '+' : ''}
                                            {formatDerivedValue(delta)}
                                          </em>
                                        )}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                              {isCurrentPinned ? (
                                <div className="hud-compare__hint">Pinned item - check another item to compare.</div>
                              ) : (
                                <div className="hud-compare__shared" title={sharedAffixTexts.join(' - ')}>
                                  {sharedAffixTexts.length
                                    ? `Shared affixes: ${sharedAffixTexts.slice(0, 3).join(', ')}${
                                        sharedAffixTexts.length > 3 ? ` +${sharedAffixTexts.length - 3} more` : ''
                                      }`
                                    : 'No matching affixes'}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="hud-compare__hint">
                              Pinned {comparePin.name} ({GAMES[comparePin.game].short}) - check an item in the same game
                              to compare.
                            </div>
                          )}
                        </div>
                      )}

                      {!checkingCurrency && quick.stage !== 'parsing' && (
                        <HudAffixRanges
                          filters={quick.filters}
                          tolerance={quick.tolerance}
                          isDirty={quick.isDirty}
                          busy={busy}
                          onTolerance={applyQuickTolerance}
                          onUpdate={updateQuickFilter}
                          onClear={clearQuickAffixes}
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
                              {currencyTrade ? (
                                <>
                                  {currencyTrade.getAmount}{' '}
                                  <span>{currencyTradeLookup?.short ?? currencyTitle(exchangeMatch.name)}</span>{' '}
                                  {currencyTrade.approximate ? '≈' : '='} {currencyTrade.payAmount}{' '}
                                  <span>{shortCurrency(currencyTrade.payCurrency)}</span>
                                </>
                              ) : (
                                <>
                                  {formatAmount(estimate.amountDisplay ?? 0)}{' '}
                                  <span>{shortCurrency(displayCurrency)}</span>
                                </>
                              )}
                            </div>
                            <div className="hud-estimate__sub">
                              {currencyTrade
                                ? `${currencyTitle(exchangeMatch.name)}${
                                    parsed.stackSize && parsed.stackSize.current > 1
                                      ? ` · stack ${parsed.stackSize.current}`
                                      : ''
                                  }${
                                    currencyTrade.approximate
                                      ? ` · ${wholeCurrencyTradeRoundedNote(currencyTrade).toLowerCase()}`
                                      : ' · whole-number trade'
                                  }`
                                : `≈ ${formatAmount(estimate.amountPrimary)} ${shortCurrency(overviewFor.primary)}`}
                            </div>
                          </div>
                          <div className="hud-estimate__right">
                            <span
                              className={cx('trend', (estimate.changePercent ?? 0) >= 0 ? 'trend--up' : 'trend--down')}
                            >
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
                            <p>
                              {app.overviewLoading || currencyLookupLoading
                                ? 'Loading Currency Exchange rates…'
                                : 'No exchange rate found for this currency item.'}
                            </p>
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
                                <span
                                  key={impact.text}
                                  className={cx('hud-impact', impact.factor >= 1 ? 'is-up' : 'is-down')}
                                  title={`${impact.text} ×${impact.factor.toFixed(2)}`}
                                >
                                  {impact.text.length > 24 ? `${impact.text.slice(0, 24)}…` : impact.text} ×
                                  {impact.factor.toFixed(2)}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="hud-listings">
                            {topListings.map((listing, index) => (
                              <ListingCard
                                key={listing.id}
                                listing={listing}
                                displayCurrency={estimate.displayCurrency}
                                overview={overviewFor}
                                onWhisper={(l) => void whisperListing(l)}
                                sellerCategory={sellerCategory}
                                sellerRarity={sellerRarity}
                                compact
                                hotkeyActive={listingFocus === index}
                              />
                            ))}
                          </div>
                          {topListings.length > 0 && (
                            <div
                              className="hud-listings__hint"
                              title="Up/Down selects a listing; Enter triggers Whisper, Travel or Seller"
                            >
                              ↑/↓ select · Enter whisper / travel
                            </div>
                          )}
                          {topListings.length === 0 && (
                            <div className="hud-muted">
                              Listings came back without usable prices. Press Watch or open the full app.
                            </div>
                          )}
                        </>
                      )}

                      {quick.stage === 'done' && !checkingCurrency && quick.total === 0 && !estimate && (
                        <div className="hud-muted">
                          No listings matched. Press Sample or open the full app to loosen modifiers.
                        </div>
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
                                pushToast(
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
                <OverlayAlertsPane
                  watches={watches}
                  watchMessage={watchMessage}
                  hits={hits}
                  onStopWatch={(id) => void stopWatch(id)}
                  onGoToPrice={() => setTab('price')}
                  onWhisper={(listing) => void whisperListing(listing)}
                  onClearAlerts={clearAlerts}
                />
              )}

              {tab === 'trades' && (
                <OverlayTradesPane
                  offers={activeOffers}
                  onOfferAction={(offer, action) => void offerAction(offer, action)}
                />
              )}

              {tab === 'tools' && (
                <OverlayTools
                  stopwatchElapsed={stopwatchElapsed}
                  stopwatchRunning={stopwatchRunning}
                  onToggleStopwatch={toggleStopwatch}
                  onResetStopwatch={resetStopwatch}
                  onOpenApp={() => {
                    if (mode === 'preview') onClose?.();
                    if (bridge) bridge.showDashboard();
                    app.setView('toolbox');
                  }}
                />
              )}
            </div>
          </>
        )}
      </div>

      {lookup.open && !lookup.primary && (
        <div className="lookup-layer">
          <LookupCard
            item={lookup.item}
            error={lookup.error}
            resolving={lookup.resolving}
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
