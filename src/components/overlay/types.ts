import type { GameId, TradeListing } from '../../core/types';

export interface WatchUi {
  id: string;
  label: string;
  game: GameId;
  league: string;
  sellerCategory: string | null;
  sellerRarity: string | null;
  total: number;
  hits: number;
  error?: string;
  es?: EventSource;
}

export interface WatchHit {
  key: string;
  game: GameId;
  league: string;
  sellerCategory: string | null;
  sellerRarity: string | null;
  listing: TradeListing;
  at: number;
}

export type OfferAction = 'invite' | 'hideout' | 'trade' | 'sold' | 'decline';
