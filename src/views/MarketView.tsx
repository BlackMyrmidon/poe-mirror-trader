import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Bookmark, BookmarkPlus, Radio, RefreshCw, Search, Square, Store, Trash2, X } from 'lucide-react';
import { EmptyState, RateLimitBadge, Spinner } from '../components/Feedback';
import { ListingCard } from '../components/ListingCard';
import {
  TRADE_PRICE_CURRENCIES,
  defaultTradePriceCurrency,
  normalizeTradePriceCurrency,
  tradePriceCurrencyLabel,
} from '../core/constants';
import {
  convertToPrimary,
  formatAmount,
  formatPrice,
  primaryToCurrency,
  relativeTime,
  shortCurrency,
} from '../core/format';
import { tradeCategoryFromQuery, tradeCategoryOption, tradeRarityFromQuery } from '../core/tradeCategory';
import type { GameId, LiveEvent, RateLimitInfo, TradeListing, TradeQuery } from '../core/types';
import { buildMarketQuery, type MarketSearchForm } from '../core/tradeQuery';
import { api, liveEventsUrl } from '../lib/api';
import { playAlertTone, sendToGame } from '../lib/clipboard';
import { usePersistentState } from '../lib/storage';
import { addOffer, offerFromListing } from '../lib/tracker';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';

interface SavedSearch {
  id: string;
  name: string;
  game: GameId;
  league: string;
  form: MarketSearchForm;
  createdAt: number;
}

interface MarketResult {
  game: GameId;
  league: string;
  queryId: string;
  query: TradeQuery;
  sellerCategory: string | null;
  sellerRarity: string | null;
  rawTotal: number;
}

interface LiveSessionUi {
  info: {
    id: string;
    game: GameId;
    league: string;
    total: number;
    queryId: string;
    createdAt: number;
  };
  label: string;
  sellerCategory: string | null;
  sellerRarity: string | null;
  error?: string;
  hits: number;
  es?: EventSource;
}

interface LiveHit {
  key: string;
  sessionId: string;
  game: GameId;
  league: string;
  sellerCategory: string | null;
  sellerRarity: string | null;
  listing: TradeListing;
  at: number;
}

const CATEGORY_OPTIONS: Record<GameId, Array<{ value: string; label: string }>> = {
  poe1: [
    { value: 'currency', label: 'Currency' },
    { value: 'card', label: 'Divination Cards' },
    { value: 'gem', label: 'Gems' },
    { value: 'map', label: 'Maps' },
    { value: 'flask', label: 'Flasks' },
    { value: 'jewel', label: 'Jewels' },
    { value: 'armour.quiver', label: 'Quivers' },
  ],
  poe2: [
    { value: 'currency', label: 'Currency' },
    { value: 'card', label: 'Divination Cards' },
    { value: 'gem', label: 'Gems' },
    { value: 'map.waystone', label: 'Waystones' },
    { value: 'map.tablet', label: 'Tablets' },
    { value: 'flask', label: 'Flasks & Charms' },
    { value: 'jewel', label: 'Jewels' },
  ],
};

function emptyForm(game: GameId): MarketSearchForm {
  return {
    name: '',
    type: '',
    category: '',
    rarity: '',
    ilvlMin: undefined,
    qualityMin: undefined,
    priceMin: undefined,
    priceMax: undefined,
    priceCurrency: defaultTradePriceCurrency(game),
    onlineOnly: true,
  };
}

function formIsEmpty(form: MarketSearchForm): boolean {
  return !form.name.trim() && !form.type.trim() && !form.category;
}

function describeForm(form: MarketSearchForm, game: GameId): string {
  if (form.name.trim()) return form.name.trim();
  if (form.type.trim()) return form.type.trim();
  if (form.category) {
    return CATEGORY_OPTIONS[game].find((c) => c.value === form.category)?.label ?? form.category;
  }
  return 'Untitled search';
}

function numberOrUndefined(value: string): number | undefined {
  if (value.trim() === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export function MarketView() {
  const app = useApp();
  const { game, league, settings } = app;
  const { pushToast } = useToast();
  const [form, setForm] = useState<MarketSearchForm>(() => emptyForm(game));
  const [saved, setSaved] = usePersistentState<SavedSearch[]>('market.saved', []);
  const [savedName, setSavedName] = useState('');
  const [result, setResult] = useState<MarketResult | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [listings, setListings] = useState<TradeListing[]>([]);
  const [fetchedCount, setFetchedCount] = useState(0);
  const [stage, setStage] = useState<'idle' | 'searching' | 'fetching' | 'done' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | undefined>(undefined);
  const [liveSessions, setLiveSessions] = useState<LiveSessionUi[]>([]);
  const [liveHits, setLiveHits] = useState<LiveHit[]>([]);
  const [liveMessage, setLiveMessage] = useState<string>('');

  const searchToken = useRef(0);
  const contextKey = `${game}|${league}`;
  const prevContext = useRef(contextKey);
  const sessionsRef = useRef<LiveSessionUi[]>([]);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    sessionsRef.current = liveSessions;
  }, [liveSessions]);

  const stopSession = useCallback(async (id: string, silent = false) => {
    const session = sessionsRef.current.find((s) => s.info.id === id);
    session?.es?.close();
    setLiveSessions((prev) =>
      prev.map((s) => (s.info.id === id ? { ...s, es: undefined, error: silent ? s.error : 'Stopped' } : s)),
    );
    try {
      await api.stopLive(id);
    } catch {
      // Session may already have expired server-side.
    }
  }, []);

  const stopAllSessions = useCallback(() => {
    for (const session of sessionsRef.current) {
      session.es?.close();
      void api.stopLive(session.info.id).catch(() => undefined);
    }
    setLiveSessions([]);
  }, []);

  // Reset results when game or league changes, and stop watchers bound to the old league.
  useEffect(() => {
    if (prevContext.current === contextKey) return;
    prevContext.current = contextKey;
    searchToken.current++;
    stopAllSessions();
    setResult(null);
    setIds([]);
    setListings([]);
    setFetchedCount(0);
    setStage('idle');
    setError(null);
    setRateLimit(undefined);
    setLiveHits([]);
    setLiveMessage('');
    setForm((prev) => ({
      ...prev,
      priceCurrency: normalizeTradePriceCurrency(game, prev.priceCurrency),
    }));
  }, [contextKey, game, stopAllSessions]);

  // Stop watch sessions when leaving the view.
  useEffect(
    () => () => {
      for (const session of sessionsRef.current) {
        session.es?.close();
        void api.stopLive(session.info.id).catch(() => undefined);
      }
    },
    [],
  );

  const overviewForResults = useMemo(() => {
    if (!result || !app.overview) return null;
    return app.overview.game === result.game && app.overview.league === result.league ? app.overview : null;
  }, [app.overview, result]);

  const pricedListings = useMemo(() => {
    if (!result) return [];
    const displayCurrency = app.displayCurrencyFor(result.game);
    return listings.map((listing) => {
      const primary =
        overviewForResults && listing.price
          ? convertToPrimary(listing.price.amount, listing.price.currency, overviewForResults)
          : null;
      const display =
        primary != null && overviewForResults ? primaryToCurrency(primary, displayCurrency, overviewForResults) : null;
      return { ...listing, primaryValue: primary, displayValue: display };
    });
  }, [listings, overviewForResults, result, app]);

  async function runSearch(formArg?: MarketSearchForm) {
    const f = formArg ?? form;
    if (formIsEmpty(f)) {
      pushToast(
        'Enter a unique/currency name, a base type, or pick a category first.',
        'warning',
        'Add a search filter',
      );
      return;
    }
    const token = ++searchToken.current;
    const runGame = game;
    const runLeague = league;
    setStage('searching');
    setError(null);
    setResult(null);
    setIds([]);
    setListings([]);
    setFetchedCount(0);
    try {
      const query = buildMarketQuery(f);
      const sellerCategory =
        tradeCategoryFromQuery(query) ??
        (f.type.trim() ? tradeCategoryOption({ game: runGame, baseType: f.type.trim() }) : null);
      const sellerRarity = tradeRarityFromQuery(query);
      const res = await api.search({ game: runGame, league: runLeague, query });
      if (token !== searchToken.current) return;
      setRateLimit(res.rateLimit);
      setIds(res.result);
      setResult({
        game: runGame,
        league: runLeague,
        queryId: res.id,
        query,
        sellerCategory,
        sellerRarity,
        rawTotal: res.total,
      });
      if (!res.result.length) {
        setStage('done');
        return;
      }
      setStage('fetching');
      const firstIds = res.result.slice(0, 20);
      const fetched = await api.fetchListings({ game: runGame, ids: firstIds, queryId: res.id });
      if (token !== searchToken.current) return;
      setListings(fetched.listings);
      setFetchedCount(firstIds.length);
      if (fetched.rateLimit) setRateLimit(fetched.rateLimit);
      setStage('done');
    } catch (err) {
      if (token !== searchToken.current) return;
      setError(err instanceof Error ? err.message : 'Search failed.');
      setStage('error');
    }
  }

  async function loadMore() {
    if (!result || fetchedCount >= ids.length) return;
    const token = searchToken.current;
    const next = ids.slice(fetchedCount, fetchedCount + 20);
    try {
      const fetched = await api.fetchListings({ game: result.game, ids: next, queryId: result.queryId });
      if (token !== searchToken.current) return;
      setListings((prev) => {
        const seen = new Set(prev.map((l) => l.id));
        return [...prev, ...fetched.listings.filter((l) => !seen.has(l.id))];
      });
      setFetchedCount(fetchedCount + next.length);
      if (fetched.rateLimit) setRateLimit(fetched.rateLimit);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not load more listings.', 'error');
    }
  }

  function saveSearch() {
    if (formIsEmpty(form)) {
      pushToast('Run a search with at least one filter before saving it.', 'warning');
      return;
    }
    const name = savedName.trim() || describeForm(form, game);
    const entry: SavedSearch = {
      id: `saved_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      game,
      league,
      form: { ...form },
      createdAt: Date.now(),
    };
    setSaved((prev) => [entry, ...prev].slice(0, 60));
    setSavedName('');
    pushToast(`Saved “${name}” for ${league}.`, 'success');
  }

  function loadSaved(entry: SavedSearch) {
    setForm({ ...entry.form });
    setSavedName('');
    void runSearch(entry.form);
  }

  function deleteSaved(entry: SavedSearch) {
    setSaved((prev) => prev.filter((s) => s.id !== entry.id));
  }

  async function startLive() {
    if (formIsEmpty(form)) {
      pushToast('Add a name, base type or category before starting a live watch.', 'warning');
      return;
    }
    const watching = sessionsRef.current.filter((s) => !s.error).length;
    if (watching >= 3) {
      pushToast('Three live watches are already running. Stop one first.', 'warning', 'Live watch limit');
      return;
    }
    const f = { ...form };
    const runGame = game;
    const runLeague = league;
    const label = describeForm(f, runGame);
    try {
      const query = buildMarketQuery(f);
      const sellerCategory =
        tradeCategoryFromQuery(query) ??
        (f.type.trim() ? tradeCategoryOption({ game: runGame, baseType: f.type.trim() }) : null);
      const sellerRarity = tradeRarityFromQuery(query);
      const info = await api.startLive({ game: runGame, league: runLeague, query });
      const ui: LiveSessionUi = { info, label, sellerCategory, sellerRarity, hits: 0 };
      setLiveSessions((prev) => [ui, ...prev]);
      sessionsRef.current = [ui, ...sessionsRef.current];
      const es = new EventSource(liveEventsUrl(info.id));
      ui.es = es;
      setLiveSessions((prev) => prev.map((s) => (s.info.id === info.id ? { ...s, es } : s)));

      es.addEventListener('hello', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as LiveEvent;
          setLiveMessage(data.message ?? 'Watching for new listings.');
        } catch {
          // ignore malformed event
        }
      });
      es.addEventListener('listings', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as LiveEvent;
          const incoming = data.listings ?? [];
          if (!incoming.length) return;
          const now = Date.now();
          setLiveSessions((prev) =>
            prev.map((s) =>
              s.info.id === info.id
                ? { ...s, hits: s.hits + incoming.length, info: { ...s.info, total: data.total ?? s.info.total } }
                : s,
            ),
          );
          setLiveHits((prev) =>
            [
              ...incoming.map((listing) => ({
                key: `${info.id}-${listing.id}`,
                sessionId: info.id,
                game: runGame,
                league: runLeague,
                sellerCategory,
                sellerRarity,
                listing,
                at: now,
              })),
              ...prev,
            ].slice(0, 30),
          );
          if (settingsRef.current.soundAlerts) playAlertTone();
          const first = incoming[0];
          const priceText = first.price ? ` at ${formatPrice(first.price.amount, first.price.currency)}` : '';
          pushToast(`${first.item.name || first.item.typeLine}${priceText}`, 'success', 'New live listing');
        } catch {
          // ignore
        }
      });
      es.addEventListener('error', (ev) => {
        const raw = (ev as MessageEvent).data;
        if (typeof raw === 'string' && raw) {
          try {
            const data = JSON.parse(raw) as LiveEvent;
            setLiveSessions((prev) => prev.map((s) => (s.info.id === info.id ? { ...s, error: data.message } : s)));
          } catch {
            // ignore
          }
        }
      });
      es.addEventListener('stopped', () => {
        es.close();
        setLiveSessions((prev) =>
          prev.map((s) => (s.info.id === info.id ? { ...s, es: undefined, error: 'Stopped' } : s)),
        );
      });
      pushToast(
        `Watching ${label} in ${runLeague}. New listings arrive every ~15 seconds.`,
        'success',
        'Live watch started',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not start live watch.', 'error', 'Live watch failed');
    }
  }

  async function whisper(listing: Parameters<typeof ListingCard>[0]['listing'], hitGame: GameId, hitLeague: string) {
    if (!listing.whisper && !listing.price) {
      pushToast('This listing has no whisper attached.', 'warning');
      return;
    }
    const offer = offerFromListing(listing, hitGame, hitLeague);
    const sent = await sendToGame(offer.message);
    if (sent === 'sent') {
      addOffer(offer);
      pushToast(`Whispered ${listing.account.ign || listing.account.name}.`, 'success', 'Whisper sent');
    } else if (sent === 'copied') {
      addOffer(offer);
      pushToast(
        'Whisper copied to clipboard. The desktop app sends it straight to game chat.',
        'info',
        'Whisper copied',
      );
    } else {
      pushToast('Could not copy the whisper.', 'error');
    }
  }

  const savedForLeague = saved.filter((s) => s.game === game && s.league === league);
  const hiddenSaved = saved.length - savedForLeague.length;
  const busy = stage === 'searching' || stage === 'fetching';
  const activeLive = liveSessions.filter((s) => !s.error);
  const currencyOptions = TRADE_PRICE_CURRENCIES[game];
  const resultDisplayCurrency = result ? app.displayCurrencyFor(result.game) : app.displayCurrency;

  return (
    <div className="market-view">
      <div className="market-grid">
        <div className="market-main">
          <form
            className="panel market-form"
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch();
            }}
          >
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Official trade market</span>
                <h2>Find listings</h2>
              </div>
              <span className="pill game-pill">
                <span className={`game-switch__pip ${game}`} />
                {app.leagues.find((l) => l.id === league)?.text ?? league}
              </span>
            </div>

            <div className="form-grid form-grid--market">
              <label className="field field--span2">
                <span>
                  Name <em>unique / currency</em>
                </span>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Headhunter, Divine Orb, Mageblood…"
                  autoComplete="off"
                />
              </label>
              <label className="field field--span2">
                <span>
                  Base type <em>rares, magic, normal</em>
                </span>
                <input
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  placeholder="Sapphire Ring, Waystone, Heavy Belt…"
                  autoComplete="off"
                />
              </label>
              <label className="field">
                <span>Category</span>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value, rarity: e.target.value ? '' : form.rarity })
                  }
                >
                  <option value="">Any category</option>
                  {CATEGORY_OPTIONS[game].map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Rarity</span>
                <select
                  value={form.rarity}
                  onChange={(e) =>
                    setForm({ ...form, rarity: e.target.value, category: e.target.value ? '' : form.category })
                  }
                  disabled={Boolean(form.category)}
                  title={form.category ? 'Rarity is implied by the selected category' : undefined}
                >
                  <option value="">Any rarity</option>
                  <option value="normal">Normal</option>
                  <option value="magic">Magic</option>
                  <option value="rare">Rare</option>
                  <option value="unique">Unique</option>
                  <option value="nonunique">Non-unique</option>
                </select>
              </label>
              <label className="field">
                <span>Item level ≥</span>
                <input
                  type="number"
                  min={0}
                  value={form.ilvlMin ?? ''}
                  onChange={(e) => setForm({ ...form, ilvlMin: numberOrUndefined(e.target.value) })}
                  placeholder="any"
                />
              </label>
              <label className="field">
                <span>Quality ≥</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.qualityMin ?? ''}
                  onChange={(e) => setForm({ ...form, qualityMin: numberOrUndefined(e.target.value) })}
                  placeholder="any"
                />
              </label>
              <label className="field">
                <span>Price from</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={form.priceMin ?? ''}
                  onChange={(e) => setForm({ ...form, priceMin: numberOrUndefined(e.target.value) })}
                  placeholder="no min"
                />
              </label>
              <label className="field">
                <span>Price to</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={form.priceMax ?? ''}
                  onChange={(e) => setForm({ ...form, priceMax: numberOrUndefined(e.target.value) })}
                  placeholder="no max"
                />
              </label>
              <label className="field">
                <span>Price currency</span>
                <select
                  value={normalizeTradePriceCurrency(game, form.priceCurrency)}
                  onChange={(e) => setForm({ ...form, priceCurrency: e.target.value })}
                >
                  {currencyOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="toggle-field">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={form.onlineOnly}
                  onChange={(e) => setForm({ ...form, onlineOnly: e.target.checked })}
                />
                <span>Online sellers only</span>
              </label>
            </div>

            <div className="market-form__actions">
              <button type="submit" className="btn btn--gold" disabled={busy}>
                {busy ? <Spinner size={15} /> : <Search size={15} />}
                {busy ? 'Searching…' : 'Search market'}
              </button>
              <button type="button" className="btn btn--outline" onClick={() => void startLive()} disabled={busy}>
                <Radio size={15} /> Start live watch
              </button>
              <div className="save-inline">
                <input
                  value={savedName}
                  onChange={(e) => setSavedName(e.target.value)}
                  placeholder="Name this search (optional)"
                  aria-label="Saved search name"
                />
                <button type="button" className="btn btn--ghost btn--sm" onClick={saveSearch}>
                  <BookmarkPlus size={14} /> Save
                </button>
              </div>
            </div>
            <p className="form-hint">
              Use <strong>Name</strong> for uniques and currency, or <strong>Base type</strong> for rare and magic
              items. For modifier-level pricing, use <strong>Price Check</strong>. Searches are sent to the official
              trade site and cached for 30 seconds when fetching prices.
            </p>
          </form>

          <section className="panel market-results">
            <div className="panel__head results-head">
              <div>
                <span className="eyebrow">Results</span>
                <h2>
                  {result
                    ? `${formatAmount(ids.length)} match${ids.length === 1 ? '' : 'es'}${
                        listings.length > 0 && listings.length < ids.length ? ` · showing ${listings.length}` : ''
                      }`
                    : 'Search the market'}
                </h2>
              </div>
              <div className="results-head__right">
                <RateLimitBadge info={rateLimit} />
                {result && (
                  <>
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => void runSearch()}
                      disabled={busy}
                      title="Re-run the search"
                    >
                      <RefreshCw size={13} className={busy ? 'spin' : undefined} /> Refresh
                    </button>
                    <a
                      className="btn btn--ghost btn--sm"
                      href={
                        result.game === 'poe1'
                          ? `https://www.pathofexile.com/trade/search/${encodeURIComponent(result.league)}/${result.queryId}`
                          : `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(result.league)}/${result.queryId}`
                      }
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      Trade site
                    </a>
                  </>
                )}
              </div>
            </div>

            {stage === 'idle' && (
              <EmptyState
                icon={<Store size={26} />}
                title="Search live listings without opening a browser tab"
                description="Try a unique or base type above, or start a live watch. Saved searches stay tied to this league so they keep working when the economy moves on."
              />
            )}

            {busy && listings.length === 0 && (
              <div className="listing-skeletons" aria-label="Loading market results">
                {[0, 1, 2, 3].map((i) => (
                  <div className="skeleton skeleton--listing" key={i} />
                ))}
              </div>
            )}

            {stage === 'error' && (
              <div className="notice notice--error notice--wide">
                <span>
                  <strong>Market search failed</strong>
                  <p>{error}</p>
                </span>
                <button type="button" className="btn btn--outline btn--sm" onClick={() => void runSearch()}>
                  Retry
                </button>
              </div>
            )}

            {stage === 'done' && ids.length === 0 && (
              <EmptyState
                icon={<Search size={26} />}
                title="No listings matched"
                description="Check the spelling of the name or base type, loosen the price range, or make sure the right league is selected."
              />
            )}

            {listings.length > 0 && (
              <>
                <div className="listing-summary">
                  <span>Lowest price first</span>
                  {result && <span>Showing prices in {shortCurrency(resultDisplayCurrency)}</span>}
                </div>
                <div className={`listing-list ${settings.compactListings ? 'listing-list--compact' : ''}`}>
                  {pricedListings.map((listing, index) => (
                    <ListingCard
                      key={listing.id}
                      listing={listing}
                      displayCurrency={resultDisplayCurrency}
                      overview={overviewForResults}
                      onWhisper={(l) => void whisper(l, result!.game, result!.league)}
                      sellerCategory={result?.sellerCategory}
                      sellerRarity={result?.sellerRarity}
                      compact={settings.compactListings}
                      rank={index + 1}
                    />
                  ))}
                </div>
                {result && fetchedCount < ids.length && (
                  <div className="listing-more">
                    <button type="button" className="btn btn--outline btn--sm" onClick={() => void loadMore()}>
                      Load more listings
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <aside className="market-side">
          <section className="panel saved-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Saved for {league}</span>
                <h2>Saved searches</h2>
              </div>
              <span className="count-badge">{savedForLeague.length}</span>
            </div>
            {savedForLeague.length === 0 ? (
              <EmptyState
                className="empty-state--compact"
                icon={<Bookmark size={20} />}
                title="No saved searches yet"
                description="Name a search above and hit Save. It stays available for this game and league."
              />
            ) : (
              <div className="saved-list">
                {savedForLeague.map((entry) => (
                  <div className="saved-item" key={entry.id}>
                    <button type="button" className="saved-item__main" onClick={() => loadSaved(entry)}>
                      <Bookmark size={14} />
                      <span className="saved-item__name">{entry.name}</span>
                      <span className="saved-item__meta">
                        {entry.form.priceMin != null || entry.form.priceMax != null
                          ? `${entry.form.priceMin ?? '0'}–${entry.form.priceMax ?? '∞'} ${tradePriceCurrencyLabel(entry.game, entry.form.priceCurrency, true)}`
                          : 'no price range'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm"
                      onClick={() => deleteSaved(entry)}
                      title={`Delete “${entry.name}”`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {hiddenSaved > 0 && (
              <p className="panel-note">
                {hiddenSaved} more saved search{hiddenSaved === 1 ? '' : 'es'} for other leagues or games. Switch league
                to see them.
              </p>
            )}
          </section>

          <section className="panel live-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">No browser tab needed</span>
                <h2>Live watch</h2>
              </div>
              {activeLive.length > 0 && (
                <span className="live-pill">
                  <span className="live-dot" /> {activeLive.length} live
                </span>
              )}
            </div>

            {liveSessions.length === 0 ? (
              <div className="live-empty">
                <BellRing size={22} />
                <p>
                  Start a live watch from any search. PoE Mirror Trader re-checks it every 15 seconds, dedupes results
                  and fetches only new listings — with a soft chime and an inline alert.
                </p>
                <p className="muted">
                  No WebSocket or browser needed. One live watch stays well inside the search rate limit.
                </p>
              </div>
            ) : (
              <div className="live-session-list">
                {liveSessions.map((session) => {
                  const active = !session.error;
                  return (
                    <div className={`live-session ${active ? 'is-active' : ''}`} key={session.info.id}>
                      <div className="live-session__body">
                        <div className="live-session__title">
                          {active && <span className="live-dot" />}
                          <span>{session.label}</span>
                          {!active && <span className="mini-badge">stopped</span>}
                        </div>
                        <div className="live-session__meta">
                          {session.info.league} · {formatAmount(session.info.total)} matches · {session.hits} new
                        </div>
                        {session.error && session.error !== 'Stopped' && (
                          <div className="live-session__error">{session.error}</div>
                        )}
                      </div>
                      {active && (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => void stopSession(session.info.id)}
                          title="Stop watching"
                        >
                          <Square size={13} />
                        </button>
                      )}
                    </div>
                  );
                })}
                {liveMessage && <p className="panel-note">{liveMessage}</p>}
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setLiveSessions((prev) => prev.filter((s) => !s.error))}
                >
                  Clear stopped
                </button>
              </div>
            )}
          </section>

          {liveHits.length > 0 && (
            <section className="panel live-feed">
              <div className="panel__head panel__head--tight">
                <div>
                  <span className="eyebrow">New listings</span>
                  <h2>Live feed</h2>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn--sm"
                  onClick={() => setLiveHits([])}
                  title="Clear live feed"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="live-feed__list">
                {liveHits.map((hit) => {
                  const applicableOverview =
                    app.overview && app.overview.game === hit.game && app.overview.league === hit.league
                      ? app.overview
                      : null;
                  const displayCurrency = app.displayCurrencyFor(hit.game);
                  const primaryValue =
                    applicableOverview && hit.listing.price
                      ? convertToPrimary(hit.listing.price.amount, hit.listing.price.currency, applicableOverview)
                      : null;
                  const profileDisplay = {
                    ...hit.listing,
                    primaryValue,
                    displayValue:
                      primaryValue != null && applicableOverview
                        ? primaryToCurrency(primaryValue, displayCurrency, applicableOverview)
                        : null,
                  };
                  const isFresh = Date.now() - hit.at < 60_000;
                  return (
                    <div key={hit.key} className="live-feed__item">
                      <div className="live-feed__time">
                        {isFresh ? 'NEW · ' : ''}
                        {relativeTime(new Date(hit.at).toISOString())}
                      </div>
                      <ListingCard
                        listing={profileDisplay}
                        displayCurrency={displayCurrency}
                        overview={applicableOverview}
                        onWhisper={(l) => void whisper(l, hit.game, hit.league)}
                        sellerCategory={hit.sellerCategory}
                        sellerRarity={hit.sellerRarity}
                        compact
                        isNew={isFresh}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
