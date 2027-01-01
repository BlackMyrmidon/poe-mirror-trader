import { useEffect, useMemo, useState } from 'react';
import { History as HistoryIcon, RefreshCw, Search, Star, Trash2 } from 'lucide-react';
import { Sparkline } from '../../components/Sparkline';
import { GAMES, PROFILES, tradePriceCurrencyLabel } from '../../core/constants';
import { adaptivePrice, cx, formatAmount, relativeTime, shortCurrency } from '../../core/format';
import type { ExchangeOverview } from '../../core/types';
import {
  clearPriceHistory,
  togglePriceHistoryStar,
  usePriceHistory,
  type PriceCheckHistoryEntry,
} from '../../lib/history';
import { useApp } from '../../state/AppContext';
import { usePriceCheck } from '../../state/PriceCheckContext';

const PAGE_SIZE = 20;

function estimateLabel(entry: PriceCheckHistoryEntry, overview?: ExchangeOverview | null): string {
  if (overview && entry.estimatePrimary != null) {
    const adaptive = adaptivePrice(entry.estimatePrimary, entry.displayCurrency, overview);
    if (adaptive) return adaptive.text;
  }
  if (entry.estimateDisplay != null && entry.displayCurrency) {
    return `${formatAmount(entry.estimateDisplay)} ${shortCurrency(entry.displayCurrency)}`;
  }
  if (entry.estimatePrimary != null && entry.primaryCurrency) {
    return `${formatAmount(entry.estimatePrimary)} ${shortCurrency(entry.primaryCurrency)}`;
  }
  return 'No estimate';
}

function profileLabel(entry: PriceCheckHistoryEntry): string {
  return PROFILES.find((profile) => profile.id === entry.profile)?.label ?? entry.profile;
}

function priceRangeLabel(entry: PriceCheckHistoryEntry): string {
  if (entry.priceMin == null && entry.priceMax == null) return '';
  const currency = tradePriceCurrencyLabel(entry.game, entry.priceCurrency, true).toUpperCase();
  return `${entry.priceMin ?? '0'}-${entry.priceMax ?? 'inf'} ${currency}`;
}

/**
 * Local price-check history: every completed check/re-check is recorded with
 * its estimate and context. Entries can be reopened, re-checked (adding a new
 * snapshot) and starred to pin the item at the top.
 */
export function PriceHistoryPanel() {
  const app = useApp();
  const pc = usePriceCheck();
  const entries = usePriceHistory();
  const [query, setQuery] = useState('');
  const [starredOnly, setStarredOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, starredOnly]);

  const seriesBySignature = useMemo(() => {
    const bySignature = new Map<string, { values: number[]; count: number }>();
    for (const entry of [...entries].sort((a, b) => a.at - b.at)) {
      const current = bySignature.get(entry.signature) ?? { values: [], count: 0 };
      current.count += 1;
      if (entry.estimatePrimary != null && Number.isFinite(entry.estimatePrimary)) {
        current.values.push(entry.estimatePrimary);
      }
      bySignature.set(entry.signature, current);
    }
    return bySignature;
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((entry) => {
        if (starredOnly && !entry.starred) return false;
        if (!q) return true;
        return `${entry.name} ${entry.baseType} ${entry.league}`.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(Boolean(b.starred)) - Number(Boolean(a.starred)) || b.at - a.at);
  }, [entries, query, starredOnly]);

  const visible = filtered.slice(0, visibleCount);
  const starredCount = entries.filter((entry) => entry.starred).length;
  const remaining = filtered.length - visible.length;

  return (
    <section className="panel history-panel" aria-label="Price check history">
      <div className="panel__head panel__head--tight">
        <div>
          <span className="eyebrow">Saved locally</span>
          <h2>Price history</h2>
        </div>
        <div className="history-panel__head-actions">
          <button
            type="button"
            className={cx('icon-btn icon-btn--sm', starredOnly && 'is-active')}
            onClick={() => setStarredOnly((value) => !value)}
            title={starredOnly ? 'Show all history' : `Show starred items only (${starredCount})`}
            aria-label="Show starred history only"
            aria-pressed={starredOnly}
            disabled={starredCount === 0 && !starredOnly}
          >
            <Star size={14} fill={starredOnly ? 'currentColor' : 'none'} />
          </button>
          {entries.length > 0 &&
            (confirmClear ? (
              <>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={() => {
                    clearPriceHistory();
                    setConfirmClear(false);
                  }}
                >
                  Clear all
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmClear(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => setConfirmClear(true)}
                title="Clear price history"
                aria-label="Clear price history"
              >
                <Trash2 size={14} />
              </button>
            ))}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="history-empty">
          <HistoryIcon size={18} />
          <span>
            No checks yet. Price-checked items are recorded here on this PC — star one to pin it, or re-check it later
            to save a new snapshot.
          </span>
        </div>
      ) : (
        <>
          <label className="history-search">
            <Search size={13} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter by item or league…"
              aria-label="Filter price history"
              spellCheck={false}
            />
          </label>

          {filtered.length === 0 ? (
            <div className="history-empty">
              <span>{starredOnly ? 'No starred items yet.' : 'No history entries match that filter.'}</span>
            </div>
          ) : (
            <>
              <div className="history-list">
                {visible.map((entry) => {
                  const series = seriesBySignature.get(entry.signature);
                  const snapshotCount = series?.count ?? 1;
                  const values = series?.values.slice(-30) ?? [];
                  const showSparkline = values.length >= 2 && snapshotCount >= 2;
                  const priceRange = priceRangeLabel(entry);
                  const entryOverview =
                    app.overview && app.overview.game === entry.game && app.overview.league === entry.league
                      ? app.overview
                      : null;
                  const meta = `${entry.baseType} · ${entry.league} · ${profileLabel(entry)}${priceRange ? ` · ${priceRange}` : ''}`;
                  return (
                    <div className={cx('history-item', entry.starred && 'is-starred')} key={entry.id}>
                      <button
                        type="button"
                        className="history-item__main"
                        onClick={() => void pc.openHistoryEntry(entry, false)}
                        title={`Open ${entry.name} in Price Check (${meta})`}
                      >
                        <span className="history-item__top">
                          <span className={cx('history-item__name', `rarity-text-${entry.rarity}`)}>{entry.name}</span>
                          {showSparkline && (
                            <Sparkline
                              data={values}
                              width={46}
                              height={16}
                              strokeWidth={1.4}
                              area={false}
                              title={`${snapshotCount} saved price snapshots for ${entry.name}`}
                            />
                          )}
                          <span className="history-item__price">{estimateLabel(entry, entryOverview)}</span>
                        </span>
                        <span className="history-item__meta" title={meta}>
                          <span className={cx('history-game-dot', entry.game)} />
                          {GAMES[entry.game].short} · {entry.league} · {relativeTime(new Date(entry.at).toISOString())}
                          {snapshotCount > 1 ? ` · ${snapshotCount} checks` : ''}
                        </span>
                      </button>
                      <div className="history-item__actions">
                        <button
                          type="button"
                          className={cx('icon-btn icon-btn--sm', entry.starred && 'is-active')}
                          onClick={() => togglePriceHistoryStar(entry.id)}
                          title={entry.starred ? 'Unstar item' : 'Star item (pin its snapshots)'}
                          aria-label={`${entry.starred ? 'Unstar' : 'Star'} ${entry.name}`}
                          aria-pressed={Boolean(entry.starred)}
                        >
                          <Star size={13} fill={entry.starred ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn--sm"
                          onClick={() => void pc.openHistoryEntry(entry, true)}
                          title="Re-check and save a new snapshot"
                          aria-label={`Re-check ${entry.name}`}
                          disabled={pc.stage === 'parsing' || pc.stage === 'searching' || pc.stage === 'fetching'}
                        >
                          <RefreshCw size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {remaining > 0 && (
                <button
                  type="button"
                  className="history-more text-btn"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                >
                  Show {Math.min(PAGE_SIZE, remaining)} more
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
