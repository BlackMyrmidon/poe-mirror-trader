import type { GameId, TradeListing } from '../../core/types';

export interface WatchUi {
  id: string;
  label: string;
  game: GameId;
  league: string;
  total: number;
  hits: number;
  error?: string;
  es?: EventSource;
}

export interface WatchHit {
  key: string;
  game: GameId;
  league: string;
  listing: TradeListing;
  at: number;
}

export type OfferAction = 'invite' | 'hideout' | 'trade' | 'sold' | 'decline';
