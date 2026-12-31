import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, DEFAULT_TRADE_MESSAGE_TEMPLATES, GAMES } from '../core/constants';
import { displayOptionsFor } from '../core/format';
import { resolveLeagueRefresh } from '../core/leagues';
import type { AppSettings, ExchangeOverview, GameId, LeagueInfo } from '../core/types';
import { api } from '../lib/api';
import { clearAllStored, usePersistentState } from '../lib/storage';

export type ViewId =
  'price-check' | 'market' | 'exchange' | 'tracker' | 'stash' | 'campaign' | 'map-check' | 'toolbox' | 'settings';

export type SettingsSection = 'trading' | 'overlay' | 'controls';

interface AppContextValue {
  view: ViewId;
  setView: (view: ViewId) => void;
  settingsSection: SettingsSection;
  setSettingsSection: (section: SettingsSection) => void;
  game: GameId;
  setGame: (game: GameId) => void;
  /** Switch game (and optionally that game's league) in one update, e.g. when a trade whisper arrives. */
  switchToGame: (game: GameId, league?: string) => void;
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
}

const AppContext = createContext<AppContextValue | null>(null);

function fallbackLeagues(game: GameId): LeagueInfo[] {
  const defaults =
    game === 'poe1'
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

  const [leagueByGame, setLeagueByGame] = usePersistentState<Record<GameId, string>>('leagueByGame', {
    poe1: GAMES.poe1.defaultLeague,
    poe2: GAMES.poe2.defaultLeague,
  });
  const [knownChallengeByGame, setKnownChallengeByGame] = usePersistentState<Partial<Record<GameId, string>>>(
    'challengeLeagueByGame',
    {},
  );
  const league = leagueByGame[game] || GAMES[game].defaultLeague;
  const setLeague = useCallback(
    (next: string) => {
      setLeagueByGame((prev) => ({ ...prev, [game]: next }));
    },
    [game, setLeagueByGame],
  );
  const switchToGame = useCallback(
    (nextGame: GameId, nextLeague?: string) => {
      if (nextGame !== 'poe1' && nextGame !== 'poe2') return;
      setGameState(nextGame);
      const cleaned = nextLeague?.trim();
      if (cleaned) {
        setLeagueByGame((prev) => (prev[nextGame] === cleaned ? prev : { ...prev, [nextGame]: cleaned }));
      }
    },
    [setGameState, setLeagueByGame],
  );
  const leagueFor = useCallback((g: GameId) => leagueByGame[g] || GAMES[g].defaultLeague, [leagueByGame]);

  const [leaguesByGame, setLeaguesByGame] = useState<Record<GameId, LeagueInfo[]>>({
    poe1: fallbackLeagues('poe1'),
    poe2: fallbackLeagues('poe2'),
  });
  const leagueByGameRef = useRef(leagueByGame);
  leagueByGameRef.current = leagueByGame;
  const knownChallengeRef = useRef(knownChallengeByGame);
  knownChallengeRef.current = knownChallengeByGame;

  const applyLeagueList = useCallback(
    (targetGame: GameId, list: LeagueInfo[]) => {
      if (!list.length) return;
      const currentLeague = leagueByGameRef.current[targetGame] || GAMES[targetGame].defaultLeague;
      const knownChallenge = knownChallengeRef.current[targetGame];
      const result = resolveLeagueRefresh({
        leagues: list,
        currentLeague,
        knownChallenge,
        fallbackLeague: GAMES[targetGame].defaultLeague,
      });
      setLeaguesByGame((prev) => {
        const previous = prev[targetGame];
        const unchanged =
          previous?.length === list.length &&
          previous.every((league, index) => league.id === list[index].id && league.text === list[index].text);
        return unchanged ? prev : { ...prev, [targetGame]: list };
      });
      if (result.challengeLeague && result.challengeLeague !== knownChallenge) {
        const nextChallenge = result.challengeLeague;
        knownChallengeRef.current = { ...knownChallengeRef.current, [targetGame]: nextChallenge };
        setKnownChallengeByGame((prev) =>
          prev[targetGame] === nextChallenge ? prev : { ...prev, [targetGame]: nextChallenge },
        );
      }
      if (result.league && result.league !== currentLeague) {
        const nextLeague = result.league;
        leagueByGameRef.current = { ...leagueByGameRef.current, [targetGame]: nextLeague };
        setLeagueByGame((prev) => (prev[targetGame] === nextLeague ? prev : { ...prev, [targetGame]: nextLeague }));
      }
    },
    [setLeagueByGame, setKnownChallengeByGame],
  );

  const [leaguesLoading, setLeaguesLoading] = useState(false);
  const [leaguesError, setLeaguesError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const refresh = (silent: boolean) => {
      if (inFlight) return;
      inFlight = true;
      if (!silent) {
        setLeaguesLoading(true);
        setLeaguesError(null);
      }
      api
        .leagues(game)
        .then((list) => {
          if (cancelled) return;
          setLeaguesError(null);
          applyLeagueList(game, list);
        })
        .catch((error) => {
          if (cancelled || silent) return;
          setLeaguesError(error instanceof Error ? error.message : 'Could not load leagues.');
        })
        .finally(() => {
          inFlight = false;
          if (!cancelled && !silent) setLeaguesLoading(false);
        });
    };
    refresh(false);
    // Leagues launch months apart, so there is no polling. Check again when the
    // window is focused or revealed; the server's 10-minute cache limits
    // upstream requests.
    const onFocus = () => refresh(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh(true);
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [game, applyLeagueList]);

  const [rawSettings, setRawSettings] = usePersistentState<AppSettings>('settings', DEFAULT_SETTINGS);
  const settings = useMemo<AppSettings>(
    () => ({
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      displayCurrency: {
        ...DEFAULT_SETTINGS.displayCurrency,
        ...(rawSettings?.displayCurrency ?? {}),
      },
      tradeMessageTemplates: {
        ...DEFAULT_TRADE_MESSAGE_TEMPLATES,
        ...(rawSettings?.tradeMessageTemplates ?? {}),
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
          tradeMessageTemplates: {
            ...DEFAULT_TRADE_MESSAGE_TEMPLATES,
            ...(prev?.tradeMessageTemplates ?? {}),
            ...(patch.tradeMessageTemplates ?? {}),
          },
        };
      });
    },
    [setRawSettings],
  );

  // The dashboard and overlay are separate renderer windows sharing localStorage.
  // Sync settings, game and league across windows so overlay behaviour and
  // workspace switches (for example from an incoming trade whisper) apply live.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (!event.newValue) return;
      try {
        if (event.key === 'exileTrader.v1.settings') {
          setRawSettings(JSON.parse(event.newValue) as AppSettings);
        } else if (event.key === 'exileTrader.v1.game') {
          const next = JSON.parse(event.newValue);
          if (next === 'poe1' || next === 'poe2') setGameState(next);
        } else if (event.key === 'exileTrader.v1.leagueByGame') {
          const next = JSON.parse(event.newValue) as Record<GameId, string> | null;
          if (next && typeof next === 'object') {
            setLeagueByGame((prev) => {
              const merged = { ...prev, ...next };
              return JSON.stringify(merged) === JSON.stringify(prev) ? prev : merged;
            });
          }
        } else if (event.key === 'exileTrader.v1.challengeLeagueByGame') {
          const next = JSON.parse(event.newValue) as Partial<Record<GameId, string>> | null;
          if (next && typeof next === 'object') {
            setKnownChallengeByGame((prev) => {
              const merged = { ...prev, ...next };
              return JSON.stringify(merged) === JSON.stringify(prev) ? prev : merged;
            });
          }
        }
      } catch {
        // ignore malformed storage events
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [setRawSettings, setGameState, setLeagueByGame, setKnownChallengeByGame]);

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
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('trading');
  const [exchangeFocus, setExchangeFocus] = useState<string | null>(null);
  const openExchangeFor = useCallback(
    (itemId: string | null) => {
      setExchangeFocus(itemId);
      setView('exchange');
    },
    [setView],
  );

  const resetAllData = useCallback(() => {
    clearAllStored();
    window.location.reload();
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      view,
      setView,
      settingsSection,
      setSettingsSection,
      game,
      setGame,
      switchToGame,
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
    }),
    [
      view,
      setView,
      settingsSection,
      game,
      setGame,
      switchToGame,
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
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
