import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EMPTY_TRADE_BASE_TYPE_CATALOG, withResolvedBaseType, type TradeBaseTypeCatalog } from '../core/baseTypes';
import {
  DEFAULT_LISTING_AGE,
  defaultTradePriceCurrency,
  normalizeTradePriceCurrency,
  tradeWebUrl,
} from '../core/constants';
import { isExchangeCurrencyItem } from '../core/currency';
import { findExchangeMatch } from '../core/format';
import { parseItem } from '../core/itemParser';
import {
  estimateFromExchange,
  estimateFromListings,
  priceListings,
  withDisplayValues,
  type PriceEstimate,
  type PricedListing,
} from '../core/pricing';
import { SAMPLE_ITEMS } from '../core/sampleItems';
import { applyFilterUpdate, buildStatFilters } from '../core/stats';
import { buildTradeQuery } from '../core/tradeQuery';
import type {
  ExchangeItem,
  ExchangeOverview,
  GameId,
  ListingAge,
  ListingType,
  ParsedItem,
  ProfileId,
  RateLimitInfo,
  StatFilter,
  TradeListing,
  TradeStat,
  UnmatchedMod,
} from '../core/types';
import { api } from '../lib/api';
import { findExchangeForItem } from '../lib/currencyExchange';
import { recordPriceHistory, type PriceCheckHistoryEntry } from '../lib/history';
import { localizeItemForParsing } from '../lib/itemLocalization';
import { useApp } from './AppContext';
import { useToast } from './ToastContext';
import { useTradeAuth } from './TradeAuthContext';

export type CheckStage = 'idle' | 'parsing' | 'searching' | 'fetching' | 'done' | 'error';
export type { ListingAge, ListingType } from '../core/types';

interface PriceCheckContextValue {
  rawText: string;
  parsed: ParsedItem | null;
  parseError: string | null;
  profile: ProfileId;
  listingType: ListingType;
  listingAge: ListingAge;
  priceMin?: number;
  priceMax?: number;
  priceCurrency: string;
  filters: StatFilter[];
  unmatched: UnmatchedMod[];
  rawListings: TradeListing[];
  priced: PricedListing[];
  estimate: PriceEstimate | null;
  exchangeItem: ExchangeItem | null;
  /** Overview used for a currency item (can come from an extra exchange category feed). */
  currencyOverview: ExchangeOverview | null;
  currencyLookupLoading: boolean;
  total: number | null;
  queryId: string | null;
  tradeUrl: string | null;
  stage: CheckStage;
  error: string | null;
  rateLimit?: RateLimitInfo;
  isDirty: boolean;
  hasMore: boolean;
  checkingCurrency: boolean;
  checkItem: (
    text: string,
    opts?: { profile?: ProfileId; recordHistory?: boolean; forceNewSnapshot?: boolean },
  ) => Promise<void>;
  openHistoryEntry: (entry: PriceCheckHistoryEntry, recheck?: boolean) => Promise<void>;
  selectProfile: (profile: ProfileId) => Promise<void>;
  updateFilter: (key: string, patch: Partial<StatFilter>) => void;
  selectListingType: (type: ListingType) => Promise<void>;
  selectListingAge: (age: ListingAge) => Promise<void>;
  selectPriceRange: (min?: number, max?: number, currency?: string) => Promise<void>;
  runSearch: () => Promise<void>;
  loadMore: () => Promise<void>;
  clear: () => void;
  retry: () => void;
}

const PriceCheckContext = createContext<PriceCheckContextValue | null>(null);

const statsCache = new Map<GameId, TradeStat[]>();
const statsInflight = new Map<GameId, Promise<TradeStat[]>>();
const baseTypesCache = new Map<GameId, TradeBaseTypeCatalog>();
const baseTypesInflight = new Map<GameId, Promise<TradeBaseTypeCatalog>>();

export async function loadTradeStats(game: GameId): Promise<TradeStat[]> {
  const cached = statsCache.get(game);
  if (cached) return cached;
  const existing = statsInflight.get(game);
  if (existing) return existing;
  const promise = api
    .tradeStats(game)
    .then((stats) => {
      statsCache.set(game, stats);
      return stats;
    })
    .finally(() => {
      statsInflight.delete(game);
    });
  statsInflight.set(game, promise);
  return promise;
}

/** Official trade base types grouped by item category, used to strip Magic prefixes/suffixes from names. */
export async function loadTradeBaseTypes(game: GameId): Promise<TradeBaseTypeCatalog> {
  const cached = baseTypesCache.get(game);
  if (cached) return cached;
  const existing = baseTypesInflight.get(game);
  if (existing) return existing;
  const promise = api
    .tradeBaseTypes(game)
    .then((baseTypes) => {
      baseTypesCache.set(game, baseTypes);
      return baseTypes;
    })
    .finally(() => {
      baseTypesInflight.delete(game);
    });
  baseTypesInflight.set(game, promise);
  return promise;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

export function PriceCheckProvider({ children }: { children: ReactNode }) {
  const app = useApp();
  const { game, overview, settings, displayCurrencyFor, leagueFor, setGame } = app;
  const { pushToast } = useToast();
  const { tradeAuth } = useTradeAuth();

  const [rawText, setRawText] = useState('');
  const [parsed, setParsed] = useState<ParsedItem | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileId>(settings.defaultProfile ?? 'quick');
  const [listingType, setListingType] = useState<ListingType>('available');
  const [listingAge, setListingAge] = useState<ListingAge>(DEFAULT_LISTING_AGE);
  const [priceMin, setPriceMin] = useState<number | undefined>(undefined);
  const [priceMax, setPriceMax] = useState<number | undefined>(undefined);
  const [priceCurrency, setPriceCurrency] = useState<string>(() => defaultTradePriceCurrency(game));
  const [filters, setFilters] = useState<StatFilter[]>([]);
  const [unmatched, setUnmatched] = useState<UnmatchedMod[]>([]);
  const [rawListings, setRawListings] = useState<TradeListing[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [queryId, setQueryId] = useState<string | null>(null);
  const [stage, setStage] = useState<CheckStage>('idle');
  const [error, setError] = useState<string | null>(null);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | undefined>(undefined);
  const [isDirty, setIsDirty] = useState(false);
  const [fetchedCount, setFetchedCount] = useState(0);
  const [extraExchange, setExtraExchange] = useState<{
    key: string;
    overview: ExchangeOverview;
    item: ExchangeItem;
  } | null>(null);
  const [currencyLookupLoading, setCurrencyLookupLoading] = useState(false);

  const parsedRef = useRef<ParsedItem | null>(null);
  const filtersRef = useRef<StatFilter[]>([]);
  const profileRef = useRef<ProfileId>(profile);
  const listingTypeRef = useRef<ListingType>(listingType);
  const listingAgeRef = useRef<ListingAge>(listingAge);
  const priceMinRef = useRef<number | undefined>(priceMin);
  const priceMaxRef = useRef<number | undefined>(priceMax);
  const priceCurrencyRef = useRef<string>(priceCurrency);
  const resultIdsRef = useRef<string[]>([]);
  const runToken = useRef(0);
  const didAutoLoad = useRef(false);
  const appRef = useRef(app);
  appRef.current = app;

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);
  useEffect(() => {
    parsedRef.current = parsed;
  }, [parsed]);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const activeOverview = useMemo(() => {
    if (!parsed || !overview) return null;
    return overview.game === parsed.game ? overview : null;
  }, [parsed, overview]);

  const displayCurrency = parsed ? displayCurrencyFor(parsed.game) : displayCurrencyFor(game);
  const checkingCurrency = Boolean(parsed && isExchangeCurrencyItem(parsed));
  const currencyKey = parsed && checkingCurrency ? `${parsed.game}:${leagueFor(parsed.game)}:${parsed.rawText}` : null;
  const extraForItem = extraExchange && extraExchange.key === currencyKey ? extraExchange : null;
  const currencyOverview = extraForItem?.overview ?? activeOverview;

  const priced = useMemo(
    () => priceListings(rawListings, activeOverview, displayCurrency),
    [rawListings, activeOverview, displayCurrency],
  );

  const exchangeItem = useMemo(() => {
    if (!parsed || !checkingCurrency) return null;
    if (activeOverview) {
      const baseMatch =
        findExchangeMatch(activeOverview, parsed.baseType) ??
        (parsed.name ? findExchangeMatch(activeOverview, parsed.name) : undefined);
      if (baseMatch) return baseMatch;
    }
    return extraForItem?.item ?? null;
  }, [parsed, checkingCurrency, activeOverview, extraForItem]);

  useEffect(() => {
    if (!parsed || !checkingCurrency) {
      setExtraExchange(null);
      setCurrencyLookupLoading(false);
      return;
    }
    if (exchangeItem) {
      setExtraExchange(null);
      setCurrencyLookupLoading(false);
      return;
    }
    const key = `${parsed.game}:${leagueFor(parsed.game)}:${parsed.rawText}`;
    let cancelled = false;
    setCurrencyLookupLoading(true);
    void findExchangeForItem(parsed, leagueFor(parsed.game), activeOverview)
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
    // exchangeItem distinguishes a base Currency match from an extra-category lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, checkingCurrency, activeOverview, leagueFor]);

  const estimate = useMemo<PriceEstimate | null>(() => {
    if (!parsed) return null;
    if (checkingCurrency) {
      if (exchangeItem && currencyOverview) {
        return estimateFromExchange(exchangeItem, currencyOverview, displayCurrency, parsed.stackSize?.current ?? 1);
      }
      return null;
    }
    if (!activeOverview || !priced.length) return null;
    const base = estimateFromListings(priced, displayCurrency, filters);
    return base ? withDisplayValues(base, activeOverview) : null;
  }, [parsed, checkingCurrency, exchangeItem, currencyOverview, activeOverview, displayCurrency, priced, filters]);

  const recordSearchHistory = useCallback(
    (
      item: ParsedItem,
      filterList: StatFilter[],
      activeProfile: ProfileId,
      activeListingType: ListingType,
      activeListingAge: ListingAge,
      listings: TradeListing[],
      totalCount: number,
      consolidate: boolean,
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
          listingType: activeListingType,
          listingAge: activeListingAge,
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
        { consolidate },
      );
    },
    [],
  );

  const runSearchInternal = useCallback(
    async (
      item: ParsedItem,
      filterList: StatFilter[],
      activeProfile: ProfileId,
      activeListingType: ListingType,
      activeListingAge: ListingAge,
      token: number,
      history: { record: boolean; consolidate: boolean } = { record: true, consolidate: true },
    ) => {
      if (isExchangeCurrencyItem(item)) {
        setIsDirty(false);
        setStage('done');
        return;
      }
      setError(null);
      setStage('searching');
      setIsDirty(false);
      setRawListings([]);
      setTotal(null);
      setQueryId(null);
      setFetchedCount(0);
      resultIdsRef.current = [];
      try {
        const activePriceMin = priceMinRef.current;
        const activePriceMax = priceMaxRef.current;
        const hasPriceFilter = activePriceMin != null || activePriceMax != null;
        const query = buildTradeQuery(item, filterList, {
          profile: activeProfile,
          listingType: activeListingType,
          listingAge: activeListingAge,
          ...(hasPriceFilter
            ? { currency: priceCurrencyRef.current, priceMin: activePriceMin, priceMax: activePriceMax }
            : {}),
        });
        const res = await api.search({ game: item.game, league: leagueFor(item.game), query });
        if (token !== runToken.current) return;
        setQueryId(res.id);
        setTotal(res.total);
        if (res.rateLimit) setRateLimit(res.rateLimit);
        resultIdsRef.current = res.result;
        if (!res.result.length) {
          if (history.record) {
            recordSearchHistory(
              item,
              filterList,
              activeProfile,
              activeListingType,
              activeListingAge,
              [],
              res.total,
              history.consolidate,
            );
          }
          setStage('done');
          return;
        }
        setStage('fetching');
        const slice = res.result.slice(0, 20);
        const fetched = await api.fetchListings({
          game: item.game,
          ids: slice,
          queryId: res.id,
        });
        if (token !== runToken.current) return;
        setRawListings(fetched.listings);
        setFetchedCount(slice.length);
        if (fetched.rateLimit) setRateLimit(fetched.rateLimit);
        setStage('done');
        if (history.record) {
          recordSearchHistory(
            item,
            filterList,
            activeProfile,
            activeListingType,
            activeListingAge,
            fetched.listings,
            res.total,
            history.consolidate,
          );
        }
        if (fetched.partial) {
          pushToast('Some listings could not be fetched because of a rate limit.', 'warning', 'Partial results');
        }
      } catch (err) {
        if (token !== runToken.current) return;
        setError(errorMessage(err));
        setStage('error');
      }
    },
    [leagueFor, pushToast, recordSearchHistory],
  );

  const checkItem = useCallback(
    async (text: string, opts?: { profile?: ProfileId; recordHistory?: boolean; forceNewSnapshot?: boolean }) => {
      const token = ++runToken.current;
      setRawText(text);
      setParseError(null);
      setError(null);
      setRateLimit(undefined);
      setRawListings([]);
      setTotal(null);
      setQueryId(null);
      setFetchedCount(0);
      setFilters([]);
      setUnmatched([]);
      setIsDirty(false);
      resultIdsRef.current = [];
      let item: ParsedItem;
      try {
        const localizedText = await localizeItemForParsing(text, game);
        if (token !== runToken.current) return;
        item = parseItem(localizedText, { game });
      } catch (err) {
        if (token !== runToken.current) return;
        setParsed(null);
        setParseError(errorMessage(err));
        setStage('idle');
        return;
      }
      if (item.game !== game) setGame(item.game);
      const nextPriceCurrency = normalizeTradePriceCurrency(item.game, priceCurrencyRef.current);
      if (nextPriceCurrency !== priceCurrencyRef.current) {
        priceCurrencyRef.current = nextPriceCurrency;
        setPriceCurrency(nextPriceCurrency);
      }

      const nextProfile = opts?.profile ?? profileRef.current;
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      setStage('parsing');
      try {
        // Resolve Magic item base types within the item's own class/category
        // before building the query ("Frosted Amethyst Ring of X" -> "Amethyst
        // Ring", "Prospero's Coin - Intricate Sigils" -> "Prospero's Coin").
        const [stats, baseTypes] = await Promise.all([
          loadTradeStats(item.game),
          loadTradeBaseTypes(item.game).catch(() => EMPTY_TRADE_BASE_TYPE_CATALOG),
        ]);
        if (token !== runToken.current) return;
        item = withResolvedBaseType(item, baseTypes);
        setParsed(item);
        parsedRef.current = item;
        const built = buildStatFilters(item, stats, nextProfile);
        setFilters(built.filters);
        filtersRef.current = built.filters;
        setUnmatched(built.unmatched);
        await runSearchInternal(
          item,
          built.filters,
          nextProfile,
          listingTypeRef.current,
          listingAgeRef.current,
          token,
          {
            record: opts?.recordHistory !== false,
            consolidate: opts?.forceNewSnapshot !== true,
          },
        );
      } catch (err) {
        if (token !== runToken.current) return;
        setError(errorMessage(err));
        setStage('error');
      }
    },
    [game, runSearchInternal, setGame],
  );

  const openHistoryEntry = useCallback(
    async (entry: PriceCheckHistoryEntry, recheck = false) => {
      listingTypeRef.current = entry.listingType;
      setListingType(entry.listingType);
      listingAgeRef.current = entry.listingAge;
      setListingAge(entry.listingAge);
      const nextPriceCurrency = normalizeTradePriceCurrency(
        entry.game,
        entry.priceCurrency ?? priceCurrencyRef.current,
      );
      priceMinRef.current = entry.priceMin;
      priceMaxRef.current = entry.priceMax;
      priceCurrencyRef.current = nextPriceCurrency;
      setPriceMin(entry.priceMin);
      setPriceMax(entry.priceMax);
      setPriceCurrency(nextPriceCurrency);
      await checkItem(entry.rawText, {
        profile: entry.profile,
        recordHistory: recheck,
        forceNewSnapshot: recheck,
      });
    },
    [checkItem],
  );

  const selectProfile = useCallback(
    async (nextProfile: ProfileId) => {
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      const item = parsedRef.current;
      if (!item) return;
      const token = ++runToken.current;
      setError(null);
      setStage('parsing');
      try {
        const stats = await loadTradeStats(item.game);
        if (token !== runToken.current) return;
        const built = buildStatFilters(item, stats, nextProfile);
        setFilters(built.filters);
        filtersRef.current = built.filters;
        setUnmatched(built.unmatched);
        await runSearchInternal(item, built.filters, nextProfile, listingTypeRef.current, listingAgeRef.current, token);
      } catch (err) {
        if (token !== runToken.current) return;
        setError(errorMessage(err));
        setStage('error');
      }
    },
    [runSearchInternal],
  );

  const updateFilter = useCallback(
    (key: string, patch: Partial<StatFilter>) => {
      const prev = filtersRef.current;
      const target = prev.find((f) => f.key === key);
      const next = prev.map((f) => (f.key === key ? applyFilterUpdate(f, patch) : f));
      filtersRef.current = next;
      setFilters(next);
      // Ticking (or unticking) a derived DPS / defence / block threshold or an
      // open prefix/suffix filter runs the search immediately, so the new
      // filter is in the query and the trade-site link updates without Apply.
      if ((target?.derived || target?.openAffix) && typeof patch.enabled === 'boolean') {
        setIsDirty(false);
        const item = parsedRef.current;
        if (item && !isExchangeCurrencyItem(item)) {
          const token = ++runToken.current;
          void runSearchInternal(item, next, profileRef.current, listingTypeRef.current, listingAgeRef.current, token);
        }
        return;
      }
      setIsDirty(true);
    },
    [runSearchInternal],
  );

  const runSearch = useCallback(async () => {
    const item = parsedRef.current;
    if (!item) return;
    const token = ++runToken.current;
    await runSearchInternal(
      item,
      filtersRef.current,
      profileRef.current,
      listingTypeRef.current,
      listingAgeRef.current,
      token,
    );
  }, [runSearchInternal]);

  const selectListingType = useCallback(
    async (type: ListingType) => {
      listingTypeRef.current = type;
      setListingType(type);
      await runSearch();
    },
    [runSearch],
  );

  const selectListingAge = useCallback(
    async (age: ListingAge) => {
      listingAgeRef.current = age;
      setListingAge(age);
      await runSearch();
    },
    [runSearch],
  );

  const selectPriceRange = useCallback(
    async (min?: number, max?: number, currency?: string) => {
      const cleanMin = typeof min === 'number' && Number.isFinite(min) && min >= 0 ? min : undefined;
      const cleanMax = typeof max === 'number' && Number.isFinite(max) && max >= 0 ? max : undefined;
      if (cleanMin != null && cleanMax != null && cleanMin > cleanMax) return;
      const item = parsedRef.current;
      const nextCurrency = normalizeTradePriceCurrency(item?.game ?? game, currency ?? priceCurrencyRef.current);
      priceMinRef.current = cleanMin;
      priceMaxRef.current = cleanMax;
      priceCurrencyRef.current = nextCurrency;
      setPriceMin(cleanMin);
      setPriceMax(cleanMax);
      setPriceCurrency(nextCurrency);
      if (!item || isExchangeCurrencyItem(item)) return;
      const token = ++runToken.current;
      await runSearchInternal(
        item,
        filtersRef.current,
        profileRef.current,
        listingTypeRef.current,
        listingAgeRef.current,
        token,
      );
    },
    [game, runSearchInternal],
  );

  const loadMore = useCallback(async () => {
    const item = parsedRef.current;
    const qid = queryId;
    if (!item || !qid) return;
    const ids = resultIdsRef.current;
    if (fetchedCount >= ids.length) return;
    const token = runToken.current;
    const next = ids.slice(fetchedCount, fetchedCount + 20);
    try {
      const fetched = await api.fetchListings({ game: item.game, ids: next, queryId: qid });
      if (token !== runToken.current) return;
      setRawListings((prev) => {
        const seen = new Set(prev.map((l) => l.id));
        return [...prev, ...fetched.listings.filter((l) => !seen.has(l.id))];
      });
      setFetchedCount(fetchedCount + next.length);
      if (fetched.rateLimit) setRateLimit(fetched.rateLimit);
    } catch (err) {
      pushToast(errorMessage(err), 'error', 'Could not load more listings');
    }
  }, [fetchedCount, pushToast, queryId]);

  const clear = useCallback(() => {
    runToken.current++;
    parsedRef.current = null;
    filtersRef.current = [];
    resultIdsRef.current = [];
    setRawText('');
    setParsed(null);
    setParseError(null);
    setFilters([]);
    setUnmatched([]);
    setRawListings([]);
    setTotal(null);
    setQueryId(null);
    setStage('idle');
    setError(null);
    setRateLimit(undefined);
    setIsDirty(false);
    setFetchedCount(0);
  }, []);

  const retry = useCallback(() => {
    const item = parsedRef.current;
    if (!item) return;
    if (error && item.mods.length === 0 && !isExchangeCurrencyItem(item)) {
      void checkItem(rawText, { profile: profileRef.current });
      return;
    }
    void runSearch();
  }, [checkItem, error, rawText, runSearch]);

  // Load one sample the first time Price Check is opened so the workspace is
  // immediately useful, without spending a search when the user starts on
  // another view (Stash, Exchange, Campaign, ...).
  const shellViewActive = app.view === 'price-check' && !app.overlayPreview;
  useEffect(() => {
    if (!shellViewActive || didAutoLoad.current) return;
    didAutoLoad.current = true;
    const sample = SAMPLE_ITEMS[game]?.[0];
    if (sample) void checkItem(sample.text, { recordHistory: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shellViewActive]);

  // After signing in (or restoring a session), refresh the current search so
  // Instant Buyout listings are re-fetched with hideout tokens for direct Travel.
  const prevTradeLoggedIn = useRef(false);
  useEffect(() => {
    const loggedIn = Boolean(tradeAuth.loggedIn);
    const was = prevTradeLoggedIn.current;
    prevTradeLoggedIn.current = loggedIn;
    if (!loggedIn || was) return;
    const item = parsedRef.current;
    if (item && !isExchangeCurrencyItem(item)) {
      void runSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tradeAuth.loggedIn]);

  const tradeUrl = queryId && parsed ? tradeWebUrl(parsed.game, leagueFor(parsed.game), queryId) : null;
  const hasMore = fetchedCount < resultIdsRef.current.length;

  const value = useMemo<PriceCheckContextValue>(
    () => ({
      rawText,
      parsed,
      parseError,
      profile,
      listingType,
      listingAge,
      priceMin,
      priceMax,
      priceCurrency,
      filters,
      unmatched,
      rawListings,
      priced,
      estimate,
      exchangeItem,
      currencyOverview,
      currencyLookupLoading,
      total,
      queryId,
      tradeUrl,
      stage,
      error,
      rateLimit,
      isDirty,
      hasMore,
      checkingCurrency,
      checkItem,
      openHistoryEntry,
      selectProfile,
      updateFilter,
      selectListingType,
      selectListingAge,
      selectPriceRange,
      runSearch,
      loadMore,
      clear,
      retry,
    }),
    [
      rawText,
      parsed,
      parseError,
      profile,
      listingType,
      listingAge,
      priceMin,
      priceMax,
      priceCurrency,
      filters,
      unmatched,
      rawListings,
      priced,
      estimate,
      exchangeItem,
      currencyOverview,
      currencyLookupLoading,
      total,
      queryId,
      tradeUrl,
      stage,
      error,
      rateLimit,
      isDirty,
      hasMore,
      checkingCurrency,
      checkItem,
      openHistoryEntry,
      selectProfile,
      updateFilter,
      selectListingType,
      selectListingAge,
      selectPriceRange,
      runSearch,
      loadMore,
      clear,
      retry,
    ],
  );

  return <PriceCheckContext.Provider value={value}>{children}</PriceCheckContext.Provider>;
}

export function usePriceCheck(): PriceCheckContextValue {
  const ctx = useContext(PriceCheckContext);
  if (!ctx) throw new Error('usePriceCheck must be used inside PriceCheckProvider');
  return ctx;
}
