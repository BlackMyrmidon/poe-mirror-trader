import { describe, expect, it } from 'vitest';
import { isChallengeLeague, newestChallengeLeague, resolveLeagueRefresh } from '../src/core/leagues';
import type { LeagueInfo } from '../src/core/types';

const POE1_LEAGUES: LeagueInfo[] = [
  { id: 'Covens', text: 'Covens' },
  { id: 'Hardcore Covens', text: 'Hardcore Covens' },
  { id: 'Ruthless Covens', text: 'Ruthless Covens' },
  { id: 'HC Ruthless Covens', text: 'HC Ruthless Covens' },
  { id: 'Standard', text: 'Standard' },
  { id: 'Hardcore', text: 'Hardcore' },
  { id: 'Ruthless', text: 'Ruthless' },
  { id: 'Hardcore Ruthless', text: 'Hardcore Ruthless' },
];

const POE2_LEAGUES: LeagueInfo[] = [
  { id: 'Conquerors of Wraeclast', text: 'Conquerors of Wraeclast' },
  { id: 'HC Conquerors of Wraeclast', text: 'HC Conquerors of Wraeclast' },
  { id: 'Standard', text: 'Standard' },
  { id: 'Hardcore', text: 'Hardcore' },
];

const NEXT_LEAGUE: LeagueInfo[] = [
  { id: 'Dawn of the Hunt', text: 'Dawn of the Hunt' },
  { id: 'HC Dawn of the Hunt', text: 'HC Dawn of the Hunt' },
  { id: 'Standard', text: 'Standard' },
  { id: 'Hardcore', text: 'Hardcore' },
];

describe('league resolution', () => {
  it('identifies only the softcore challenge league', () => {
    expect(newestChallengeLeague(POE1_LEAGUES)?.id).toBe('Covens');
    expect(newestChallengeLeague(POE2_LEAGUES)?.id).toBe('Conquerors of Wraeclast');
    expect(isChallengeLeague({ id: 'Hardcore Covens' })).toBe(false);
    expect(isChallengeLeague({ id: 'HC Conquerors of Wraeclast' })).toBe(false);
    expect(isChallengeLeague({ id: 'Ruthless Covens' })).toBe(false);
    expect(isChallengeLeague({ id: 'Standard' })).toBe(false);
    expect(isChallengeLeague({ id: 'Hardcore Ruthless' })).toBe(false);
    expect(newestChallengeLeague([{ id: 'Standard', text: 'Standard' }])).toBeNull();
  });

  it('keeps a manual Standard selection on routine refreshes', () => {
    expect(
      resolveLeagueRefresh({
        leagues: POE2_LEAGUES,
        currentLeague: 'Standard',
        knownChallenge: 'Conquerors of Wraeclast',
        fallbackLeague: 'Conquerors of Wraeclast',
      }),
    ).toEqual({ challengeLeague: 'Conquerors of Wraeclast' });
    // First fetch records the baseline challenge without overriding a valid selection.
    expect(
      resolveLeagueRefresh({
        leagues: POE2_LEAGUES,
        currentLeague: 'Standard',
        fallbackLeague: 'Conquerors of Wraeclast',
      }),
    ).toEqual({ challengeLeague: 'Conquerors of Wraeclast' });
  });

  it('auto-selects a newly detected challenge league, even from Standard', () => {
    expect(
      resolveLeagueRefresh({
        leagues: NEXT_LEAGUE,
        currentLeague: 'Standard',
        knownChallenge: 'Conquerors of Wraeclast',
        fallbackLeague: 'Conquerors of Wraeclast',
      }),
    ).toEqual({ league: 'Dawn of the Hunt', challengeLeague: 'Dawn of the Hunt' });
    expect(
      resolveLeagueRefresh({
        leagues: NEXT_LEAGUE,
        currentLeague: 'Conquerors of Wraeclast',
        knownChallenge: 'Conquerors of Wraeclast',
        fallbackLeague: 'Conquerors of Wraeclast',
      }),
    ).toEqual({ league: 'Dawn of the Hunt', challengeLeague: 'Dawn of the Hunt' });
  });

  it('picks the challenge league when the saved league disappeared', () => {
    expect(
      resolveLeagueRefresh({
        leagues: NEXT_LEAGUE,
        currentLeague: 'Old Removed League',
        knownChallenge: 'Dawn of the Hunt',
        fallbackLeague: 'Conquerors of Wraeclast',
      }),
    ).toEqual({ league: 'Dawn of the Hunt', challengeLeague: 'Dawn of the Hunt' });
    expect(
      resolveLeagueRefresh({
        leagues: NEXT_LEAGUE,
        currentLeague: 'Conquerors of Wraeclast',
        fallbackLeague: 'Conquerors of Wraeclast',
      }).league,
    ).toBe('Dawn of the Hunt');
  });

  it('falls back to the default or first entry when no challenge league is returned', () => {
    const permanent = [
      { id: 'Standard', text: 'Standard' },
      { id: 'Hardcore', text: 'Hardcore' },
    ];
    expect(
      resolveLeagueRefresh({
        leagues: permanent,
        currentLeague: 'Covens',
        knownChallenge: 'Covens',
        fallbackLeague: 'Standard',
      }),
    ).toEqual({ league: 'Standard' });
    expect(
      resolveLeagueRefresh({
        leagues: [{ id: 'Hardcore', text: 'Hardcore' }],
        currentLeague: 'Covens',
        knownChallenge: 'Covens',
        fallbackLeague: 'Standard',
      }),
    ).toEqual({ league: 'Hardcore' });
    expect(resolveLeagueRefresh({ leagues: [], currentLeague: 'Covens', fallbackLeague: 'Standard' })).toEqual({});
  });
});
