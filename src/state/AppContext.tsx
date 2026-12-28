import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_SETTINGS, GAMES } from '../core/constants';
import { displayOptionsFor } from '../core/format';
import type { AppSettings, ExchangeOverview, GameId, LeagueInfo, TradeAuthState, TravelResult } from '../core/types';
import { api } from '../lib/api';
import { desktop } from '../lib/desktop';
import { clearAllStored, usePersistentState } from '../lib/storage';

export type ViewId =
  | 'price-check'
  | 'market'
  | 'exchange'
  | 'tracker'
  | 'stash'
  | 'campaign'
  | 'map-check'
  | 'toolbox'
  | 'settings';

export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  tone: 'info' | 'success' | 'error' | 'warning';
}

interface AppContextValue {
  view: ViewId;
  setView: (view: ViewId) => void;
  game: GameId;
  setGame: (game: GameId) => void;
  league: string;
  setLeague: (league: string) => void;
  leagueFor: (game: GameId) => string;
  leagues: LeagueInfo[];
  leaguesLoading: boolean;
  leaguesError: string | null;
  overview: ExchangeOverview | null;
  overviewLoading: boolean;
  overviewError: string | null;
  refreshOverview: () => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetAllData: () => void;
  displayCurrency: string;
  setDisplayCurrency: (currency: string) => void;
  displayCurrencyFor: (game: GameId) => string;
  overlayPreview: boolean;
  setOverlayPreview: (open: boolean) => void;
  exchangeFocus: string | null;
  openExchangeFor: (itemId: string | null) => void;
  toasts: ToastItem[];
  pushToast: (message: string, tone?: ToastItem['tone'], title?: string) => void;
  dismissToast: (id: string) => void;
  /** Optional pathofexile.com login used for direct Travel to Hideout. */
  tradeAuth: TradeAuthState;
  loginTradeSite: () => Promise<void>;
  logoutTradeSite: () => Promise<void>;
  refreshTradeAuth: () => Promise<TradeAuthState>;
  travelToHideout: (game: GameId, listingId: string) => Promise<TravelResult>;
}

const AppContext = createContext<AppContextValue | null>(null);

function fallbackLeagues(game: GameId): LeagueInfo[] {
  const defaults = game === 'poe1'
    ? ['Covens', 'Hardcore Covens', 'Standard', 'Hardcore']
    : ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore'];
  return defaults.map((id) => ({ id, text: id, isPopular: true }));
}

export function AppProvider({ children }: { children: ReactNode }) {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const overlayParam = params.get('overlay') === '1';

  const defaultView = (params.get('view') as ViewId | null) ?? 'price-check';
  const [view, setViewState] = useState<ViewId>(() => {
    try {
      const stored = window.localStorage.getItem('exileTrader.v1.view');
      const parsed = stored ? (JSON.parse(stored) as ViewId) : null;
      return parsed ?? defaultView;
    } catch {
      return defaultView;
    }
  });
  const setView = useCallback((next: ViewId) => {
    setViewState(next);
    try {
      window.localStorage.setItem('exileTrader.v1.view', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const [game, setGameState] = usePersistentState<GameId>('game', 'poe2');
  const setGame = useCallback((next: GameId) => setGameState(next), [setGameState]);

  const [leagueByGame, setLeagueByGame] = usePersistentState<Record<GameId, string>>(
    'leagueByGame',
    { poe1: GAMES.poe1.defaultLeague, poe2: GAMES.poe2.defaultLeague },
  );
  const league = leagueByGame[game] || GAMES[game].defaultLeague;
  const setLeague = useCallback(
    (next: string) => {
      setLeagueByGame((prev) => ({ ...prev, [game]: next }));
    },
    [game, setLeagueByGame],
  );
  const leagueFor = useCallback(
    (g: GameId) => leagueByGame[g] || GAMES[g].defaultLeague,
    [leagueByGame],
  );

  const [leaguesByGame, setLeaguesByGame] = useState<Record<GameId, LeagueInfo[]>>({
    poe1: fallbackLeagues('poe1'),
    poe2: fallbackLeagues('poe2'),
  });
  const [leaguesLoading, setLeaguesLoading] = useState(false);
  const [leaguesError, setLeaguesError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLeaguesLoading(true);
    setLeaguesError(null);
    api
      .leagues(game)
      .then((list) => {
        if (cancelled) return;
        if (list.length) {
          setLeaguesByGame((prev) => ({ ...prev, [game]: list }));
          const current = leagueByGame[game];
          if (!list.some((l) => l.id === current)) {
            const preferred =
              list.find((l) => l.id === GAMES[game].defaultLeague) ?? list[0];
            setLeague(preferred.id);
          }
        }
      })
      .catch((error) => {
        if (cancelled) return;
        setLeaguesError(error instanceof Error ? error.message : 'Could not load leagues.');
      })
      .finally(() => {
        if (!cancelled) setLeaguesLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // leagueByGame intentionally read at effect start; changing league should not refetch leagues.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  const [rawSettings, setRawSettings] = usePersistentState<AppSettings>('settings', DEFAULT_SETTINGS);
  const settings = useMemo<AppSettings>(
    () => ({
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      displayCurrency: {
        ...DEFAULT_SETTINGS.displayCurrency,
        ...(rawSettings?.displayCurrency ?? {}),
      },
    }),
    [rawSettings],
  );
  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setRawSettings((prev) => {
        const merged = { ...DEFAULT_SETTINGS, ...prev };
        return {
          ...merged,
          ...patch,
          displayCurrency: {
            ...DEFAULT_SETTINGS.displayCurrency,
            ...(prev?.displayCurrency ?? {}),
            ...(patch.displayCurrency ?? {}),
          },
        };
      });
    },
    [setRawSettings],
  );

  const displayCurrencyFor = useCallback(
    (g: GameId) => {
      const options = displayOptionsFor(g);
      const chosen = settings.displayCurrency[g];
      return chosen && options.includes(chosen) ? chosen : options[0];
    },
    [settings.displayCurrency],
  );
  const displayCurrency = displayCurrencyFor(game);
  const setDisplayCurrency = useCallback(
    (currency: string) => {
      updateSettings({ displayCurrency: { ...settings.displayCurrency, [game]: currency } });
    },
    [game, settings.displayCurrency, updateSettings],
  );

  const [overview, setOverview] = useState<ExchangeOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewNonce, setOverviewNonce] = useState(0);
  const overviewReq = useRef(0);

  useEffect(() => {
    const reqId = ++overviewReq.current;
    const controller = new AbortController();
    setOverviewLoading(true);
    setOverviewError(null);
    setOverview((prev) => (prev && prev.game === game && prev.league === league ? prev : null));
    api
      .economy(game, league, 'Currency', { force: overviewNonce > 0, signal: controller.signal })
      .then((data) => {
        if (reqId !== overviewReq.current) return;
        if (data.kind === 'exchange') {
          setOverview({
            game: data.game,
            league: data.league,
            primary: data.primary,
            secondary: data.secondary,
            rates: data.rates,
            items: data.items,
            fetchedAt: data.fetchedAt,
            stale: data.stale,
          });
        }
      })
      .catch((error) => {
        if (controller.signal.aborted || reqId !== overviewReq.current) return;
        setOverviewError(error instanceof Error ? error.message : 'Could not load exchange rates.');
      })
      .finally(() => {
        if (reqId === overviewReq.current) setOverviewLoading(false);
      });
    return () => controller.abort();
  }, [game, league, overviewNonce]);

  const refreshOverview = useCallback(() => setOverviewNonce((n) => n + 1), []);

  const [overlayPreview, setOverlayPreview] = useState(false);
  const [exchangeFocus, setExchangeFocus] = useState<string | null>(null);
  const openExchangeFor = useCallback((itemId: string | null) => {
    setExchangeFocus(itemId);
    setView('exchange');
  }, [setView]);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef<number[]>([]);
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);
  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info', title?: string) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone, title }]);
      const timer = window.setTimeout(() => dismissToast(id), tone === 'error' ? 7000 : 4200);
      timers.current.push(timer);
    },
    [dismissToast],
  );
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const resetAllData = useCallback(() => {
    clearAllStored();
    window.location.reload();
  }, []);

  // Optional pathofexile.com session for Instant Buyout travel (desktop only).
  const [tradeAuth, setTradeAuth] = useState<TradeAuthState>({ loggedIn: false });
  useEffect(() => {
    const bridge = desktop();
    if (!bridge) return;
    let cancelled = false;
    bridge
      .getTradeAuth()
      .then((state) => {
        if (!cancelled) setTradeAuth(state);
      })
      .catch(() => undefined);
    const off = bridge.onTradeAuth((state) => setTradeAuth(state));
    return () => {
      cancelled = true;
      off();
    };
  }, []);

  const loginTradeSite = useCallback(async () => {
    const bridge = desktop();
    if (!bridge) {
      pushToast('Signing in to pathofexile.com is available in the desktop app.', 'info');
      return;
    }
    try {
      const state = await bridge.loginTradeSite();
      setTradeAuth(state);
      if (state.loggedIn) {
        pushToast(
          `Signed in as ${state.accountName ?? 'your Path of Exile account'}. Instant Buyout listings can now use Travel to Hideout.`,
          'success',
          'Signed in',
        );
      } else if (state.error) {
        pushToast(state.error, 'warning', 'Not signed in');
      }
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Could not open the sign-in window.', 'error');
    }
  }, [pushToast]);

  const logoutTradeSite = useCallback(async () => {
    const bridge = desktop();
    if (!bridge) return;
    try {
      const state = await bridge.logoutTradeSite();
      setTradeAuth(state);
      pushToast('Signed out of pathofexile.com. Instant Buyout listings use the Seller link again.', 'info');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Could not sign out.', 'error');
    }
  }, [pushToast]);

  const refreshTradeAuth = useCallback(async (): Promise<TradeAuthState> => {
    const bridge = desktop();
    if (!bridge) return tradeAuth;
    try {
      const state = await bridge.refreshTradeAuth();
      setTradeAuth(state);
      return state;
    } catch {
      return tradeAuth;
    }
  }, [tradeAuth]);

  const travelToHideout = useCallback(async (targetGame: GameId, listingId: string): Promise<TravelResult> => {
    const bridge = desktop();
    if (!bridge) {
      return { status: 'not-signed-in', message: 'Direct Travel to Hideout is available in the desktop app.' };
    }
    try {
      return await bridge.travelToHideout(targetGame, listingId);
    } catch (error) {
      return {
        status: 'failed',
        message: error instanceof Error ? error.message : 'Could not reach the local desktop service.',
      };
    }
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      view,
      setView,
      game,
      setGame,
      league,
      setLeague,
      leagueFor,
      leagues: leaguesByGame[game],
      leaguesLoading,
      leaguesError,
      overview,
      overviewLoading,
      overviewError,
      refreshOverview,
      settings,
      updateSettings,
      resetAllData,
      displayCurrency,
      setDisplayCurrency,
      displayCurrencyFor,
      overlayPreview: overlayPreview || overlayParam,
      setOverlayPreview,
      exchangeFocus,
      openExchangeFor,
      toasts,
      pushToast,
      dismissToast,
      tradeAuth,
      loginTradeSite,
      logoutTradeSite,
      refreshTradeAuth,
      travelToHideout,
    }),
    [
      view,
      setView,
      game,
      setGame,
      league,
      setLeague,
      leagueFor,
      leaguesByGame,
      leaguesLoading,
      leaguesError,
      overview,
      overviewLoading,
      overviewError,
      refreshOverview,
      settings,
      updateSettings,
      resetAllData,
      displayCurrency,
      setDisplayCurrency,
      displayCurrencyFor,
      overlayPreview,
      overlayParam,
      exchangeFocus,
      openExchangeFor,
      toasts,
      pushToast,
      dismissToast,
      tradeAuth,
      loginTradeSite,
      logoutTradeSite,
      refreshTradeAuth,
      travelToHideout,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
