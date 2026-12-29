import type { LeagueInfo } from './types';

const PERMANENT_LEAGUES = new Set(['standard', 'hardcore', 'ruthless', 'hardcore ruthless']);
const VARIANT_PREFIX = /^(?:hardcore|hc|ruthless)\b/i;

/** Standard, Hardcore and their Ruthless variants are never the new challenge league. */
export function isPermanentLeague(league: Pick<LeagueInfo, 'id'>): boolean {
  return PERMANENT_LEAGUES.has(league.id.trim().toLowerCase());
}

/**
 * True for the softcore challenge league in the trade API / poe.ninja league
 * list. Hardcore and Ruthless variants share the challenge name but start with
 * a variant prefix, and the official API lists the softcore challenge first.
 */
export function isChallengeLeague(league: Pick<LeagueInfo, 'id'>): boolean {
  const id = league.id.trim();
  return Boolean(id) && !isPermanentLeague(league) && !VARIANT_PREFIX.test(id);
}

/** The first softcore challenge league in the returned list, if any. */
export function newestChallengeLeague(leagues: readonly LeagueInfo[]): LeagueInfo | null {
  return leagues.find((league) => isChallengeLeague(league)) ?? null;
}

export interface LeagueRefreshInput {
  leagues: readonly LeagueInfo[];
  currentLeague: string;
  /** Last challenge league observed for this game (persisted across restarts). */
  knownChallenge?: string;
  /** Fallback when no challenge league is present. */
  fallbackLeague?: string;
}

export interface LeagueRefreshResult {
  /** New league to select when the current choice should change. */
  league?: string;
  /** Latest observed challenge league to remember. */
  challengeLeague?: string;
}

/**
 * Resolve how a refreshed league list affects the selected league:
 * - A newly detected challenge league replaces the current selection.
 * - On a routine refresh, a still-valid manual choice (for example Standard) is kept.
 * - If the saved league disappeared, prefer the current challenge league, then
 *   the default league, then the first returned entry.
 */
export function resolveLeagueRefresh({
  leagues,
  currentLeague,
  knownChallenge,
  fallbackLeague,
}: LeagueRefreshInput): LeagueRefreshResult {
  if (!leagues.length) return {};
  const challenge = newestChallengeLeague(leagues);
  const currentStillListed = leagues.some((league) => league.id === currentLeague);
  let league: string | undefined;

  if (challenge && knownChallenge && challenge.id !== knownChallenge) {
    league = challenge.id;
  } else if (!currentStillListed) {
    const fallback = fallbackLeague && leagues.some((item) => item.id === fallbackLeague) ? fallbackLeague : undefined;
    league = challenge?.id ?? fallback ?? leagues[0].id;
  }

  return {
    ...(league && league !== currentLeague ? { league } : {}),
    ...(challenge ? { challengeLeague: challenge.id } : {}),
  };
}
