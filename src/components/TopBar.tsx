import { MonitorUp, RefreshCw } from 'lucide-react';
import { GAMES, slugify } from '../core/constants';
import { cx, formatAmount, shortCurrency } from '../core/format';
import type { GameId } from '../core/types';
import { desktop } from '../lib/desktop';
import { useApp, type ViewId } from '../state/AppContext';

const PAGE_META: Record<ViewId, { title: string; subtitle: string }> = {
  'price-check': {
    title: 'Price Check',
    subtitle: 'Paste a clipboard item, review the estimate and modifiers, then compare live listings.',
  },
  market: {
    title: 'Market',
    subtitle: 'Search the official trade market, save searches and watch for fresh listings.',
  },
  exchange: {
    title: 'Currency Exchange',
    subtitle: 'Live rates, 7-day trends and bulk offers for both games.',
  },
  tracker: {
    title: 'Trade Tracker',
    subtitle: 'Turn whispers into a simple pipeline and keep a running profit ledger.',
  },
  stash: {
    title: 'Stash Tracker',
    subtitle: 'Track holdings and see what your tabs are worth in league currency.',
  },
  campaign: {
    title: 'Campaign Guide',
    subtitle: 'Checkable act routes, bosses and permanent rewards for PoE 1 and PoE 2.',
  },
  'map-check': {
    title: 'Map & Waystone Check',
    subtitle: 'Spot rippy modifiers at a glance and copy a stash regex in one click.',
  },
  toolbox: {
    title: 'Toolbox',
    subtitle: 'Chat macros, stash regex presets, a notepad and a stopwatch.',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Leagues, display currency, hotkeys, privacy and local data.',
  },
};

function rateChips(game: GameId, overview: ReturnType<typeof useApp>['overview']) {
  if (!overview || overview.game !== game || !overview.rates) return [];
  const primary = overview.primary;
  const keys = game === 'poe2' ? ['chaos', 'exalted', 'divine'] : ['divine', 'exalted', 'chaos'];
  const chips: Array<{ label: string; title: string }> = [];
  for (const key of keys) {
    if (key === primary) continue;
    const rate = overview.rates[key];
    if (typeof rate !== 'number' || rate <= 0) continue;
    const label =
      rate >= 1
        ? `1 ${shortCurrency(primary)} = ${formatAmount(rate)} ${shortCurrency(key)}`
        : `1 ${shortCurrency(key)} = ${formatAmount(1 / rate)} ${shortCurrency(primary)}`;
    const item = overview.items.find((i) => i.id === key || slugify(i.id) === key);
    const change =
      item && Number.isFinite(item.changePercent)
        ? ` · 7d ${item.changePercent > 0 ? '+' : ''}${item.changePercent.toFixed(1)}%`
        : '';
    chips.push({ label, title: `${label}${change}` });
    if (chips.length >= 2) break;
  }
  return chips;
}

export function TopBar() {
  const app = useApp();
  const meta = PAGE_META[app.view];
  const chips = rateChips(app.game, app.overview);
  const bridge = desktop();

  const openOverlay = () => {
    if (bridge) bridge.openOverlay();
    else app.setOverlayPreview(true);
  };

  return (
    <header className="topbar">
      <div className="topbar__heading">
        <h1>{meta.title}</h1>
        <p>{meta.subtitle}</p>
      </div>

      <div className="topbar__controls">
        <div className="game-switch" role="tablist" aria-label="Game">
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

        <label className="league-select" title="Trade league">
          <span className="league-select__label">League</span>
          <select
            value={app.league}
            onChange={(e) => app.setLeague(e.target.value)}
            disabled={app.leaguesLoading && app.leagues.length === 0}
          >
            {!app.leagues.some((l) => l.id === app.league) && <option value={app.league}>{app.league}</option>}
            {app.leagues.map((l) => (
              <option key={l.id} value={l.id}>
                {l.text}
              </option>
            ))}
          </select>
          {app.leaguesError && (
            <span className="league-select__warn" title={app.leaguesError}>
              fallback list
            </span>
          )}
        </label>

        {chips.length > 0 && (
          <div className="rate-chips" aria-label="Exchange rates">
            {chips.map((chip) => (
              <span className="rate-chip" key={chip.label} title={chip.title}>
                {chip.label}
              </span>
            ))}
          </div>
        )}

        {app.overviewError && (
          <button
            type="button"
            className="icon-btn icon-btn--sm"
            onClick={app.refreshOverview}
            title={app.overviewError}
          >
            <RefreshCw size={14} />
          </button>
        )}

        <button
          type="button"
          className="btn btn--outline btn--overlay"
          onClick={openOverlay}
          title="Open the in-game overlay (or preview it in the browser)"
        >
          <MonitorUp size={15} />
          <span>{bridge ? 'Open overlay' : 'Preview overlay'}</span>
        </button>
      </div>
    </header>
  );
}
