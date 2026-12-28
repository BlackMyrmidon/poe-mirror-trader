import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { GameId, TradeAuthState, TravelResult } from '../core/types';
import { desktop } from '../lib/desktop';
import { useToast } from './ToastContext';

interface TradeAuthContextValue {
  tradeAuth: TradeAuthState;
  loginTradeSite: () => Promise<void>;
  logoutTradeSite: () => Promise<void>;
  refreshTradeAuth: () => Promise<TradeAuthState>;
  travelToHideout: (game: GameId, listingId: string) => Promise<TravelResult>;
}

const TradeAuthContext = createContext<TradeAuthContextValue | null>(null);

/**
 * Optional pathofexile.com account connection used for direct Travel to
 * Hideout on Instant Buyout listings (desktop only). Kept separate from the
 * main app context so components such as ListingCard only subscribe to auth.
 */
export function TradeAuthProvider({ children }: { children: ReactNode }) {
  const { pushToast } = useToast();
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

  const value = useMemo<TradeAuthContextValue>(
    () => ({ tradeAuth, loginTradeSite, logoutTradeSite, refreshTradeAuth, travelToHideout }),
    [tradeAuth, loginTradeSite, logoutTradeSite, refreshTradeAuth, travelToHideout],
  );
  return <TradeAuthContext.Provider value={value}>{children}</TradeAuthContext.Provider>;
}

export function useTradeAuth(): TradeAuthContextValue {
  const ctx = useContext(TradeAuthContext);
  if (!ctx) throw new Error('useTradeAuth must be used inside TradeAuthProvider');
  return ctx;
}
