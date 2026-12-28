import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Copy,
  Info,
  RefreshCw,
  Repeat2,
  Search,
  Send,
} from 'lucide-react';
import { EmptyState, Spinner } from '../components/Feedback';
import { Sparkline } from '../components/Sparkline';
import { NINJA_CATEGORIES, type NinjaCategory } from '../core/constants';
import {
  convertCurrency,
  cx,
  formatAmount,
  formatSignedPercent,
  primaryToCurrency,
  shortCurrency,
} from '../core/format';
import type { BulkOffer, ExchangeItem, ExchangeOverview, GameId, NormalizedUnique } from '../core/types';
import type { EconomyOverview } from '../../server/ninja';
import { fillBulkWhisper } from '../core/whisper';
import { api } from '../lib/api';
import { copyText, sendToGame } from '../lib/clipboard';
import { usePersistentState } from '../lib/storage';
import { addOffer } from '../lib/tracker';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';

interface EconomyRow {
  id: string;
  name: string;
  icon?: string;
  subtitle: string;
  primaryValue: number;
  volume: number;
  changePercent: number;
  sparkline: number[];
  raw: ExchangeItem | NormalizedUnique;
}

type SortKey = 'name' | 'price' | 'volume' | 'change';

const EXCHANGE_CATEGORIES: Record<GameId, NinjaCategory[]> = {
  poe1: NINJA_CATEGORIES.poe1.filter((c) => c.group === 'Exchange'),
  poe2: NINJA_CATEGORIES.poe2.filter((c) => c.group === 'Exchange'),
};

const ITEM_CATEGORIES: Record<GameId, NinjaCategory[]> = {
  poe1: NINJA_CATEGORIES.poe1.filter((c) => c.group !== 'Exchange'),
  poe2: NINJA_CATEGORIES.poe2.filter((c) => c.group !== 'Exchange'),
};

export function ExchangeView() {
  const app = useApp();
  const { game, league } = app;
  const { pushToast } = useToast();
  const [category, setCategory] = useState('Currency');
  const [data, setData] = useState<EconomyOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'volume', dir: 'desc' });
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightTimer = useRef<number | undefined>(undefined);

  // Reset category when the game changes.
  const prevGame = useRef(game);
  useEffect(() => {
    if (prevGame.current === game) return;
    prevGame.current = game;
    setCategory('Currency');
    setSearch('');
    setSort({ key: 'volume', dir: 'desc' });
    setData(null);
  }, [game]);

  useEffect(() => {
    const controller = new AbortController();
    // While a game switch is settling, fall back to Currency if the previous
    // game's category does not exist in this game.
    const effectiveCategory = NINJA_CATEGORIES[game].some((c) => c.id === category) ? category : 'Currency';
    setLoading(true);
    setError(null);
    setData((prev) =>
      prev && prev.game === game && prev.league === league && prev.category === effectiveCategory ? prev : null,
    );
    api
      .economy(game, league, effectiveCategory, { force: nonce > 0, signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Could not load economy data.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [game, league, category, nonce]);

  // Follow "Open in Exchange" requests from Price Check.
  useEffect(() => {
    if (!app.exchangeFocus) return;
    if (category !== 'Currency') {
      setCategory('Currency');
      setSearch('');
      setSort({ key: 'volume', dir: 'desc' });
    }
  }, [app.exchangeFocus, category]);

  useEffect(() => {
    if (!app.exchangeFocus || !data || data.kind !== 'exchange') return;
    const item = data.items.find((i) => i.id === app.exchangeFocus);
    if (!item) return;
    setSearch('');
    setHighlightId(item.id);
    window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), 6000);
    window.setTimeout(() => {
      const el = document.getElementById(`eco-row-${cssId(item.id)}`);
      el?.scrollIntoView({ block: 'center', behavior: app.settings.reduceMotion ? 'auto' : 'smooth' });
    }, 180);
  }, [data, app.exchangeFocus, app.settings.reduceMotion]);

  useEffect(() => () => window.clearTimeout(highlightTimer.current), []);

  const isExchangeCategory = EXCHANGE_CATEGORIES[game].some((c) => c.id === category);

  const conversionOverview: ExchangeOverview | null = data?.kind === 'exchange' ? data : app.overview;
  const primary =
    data?.kind === 'exchange' ? data.primary : (app.overview?.primary ?? (game === 'poe1' ? 'chaos' : 'divine'));
  const displayCurrency = app.displayCurrencyFor(game);

  const rows = useMemo<EconomyRow[]>(() => {
    if (!data) return [];
    if (data.kind === 'exchange') {
      return data.items.map((item) => ({
        id: item.id,
        name: item.name,
        icon: item.icon,
        subtitle: item.detailsId?.replace(/-/g, ' ') ?? '',
        primaryValue: item.primaryValue,
        volume: item.volumePrimaryValue,
        changePercent: item.changePercent,
        sparkline: item.sparkline,
        raw: item,
      }));
    }
    return data.items.map((item) => ({
      id: item.id,
      name: item.name,
      icon: item.icon,
      subtitle: [item.baseType, item.variant, item.corrupted ? 'corrupted' : ''].filter(Boolean).join(' · '),
      primaryValue: item.primaryValue,
      volume: 0,
      changePercent: item.changePercent ?? 0,
      sparkline: item.sparkline,
      raw: item,
    }));
  }, [data]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? rows.filter((r) => `${r.name} ${r.subtitle}`.toLowerCase().includes(q)) : rows;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sort.key) {
        case 'name':
          return a.name.localeCompare(b.name) * dir;
        case 'price':
          return (a.primaryValue - b.primaryValue) * dir;
        case 'volume':
          return (a.volume - b.volume) * dir || b.primaryValue - a.primaryValue;
        case 'change':
          return (a.changePercent - b.changePercent) * dir;
        default:
          return 0;
      }
    });
  }, [rows, search, sort]);

  function selectCategory(next: string) {
    if (next === category) return;
    setCategory(next);
    setSearch('');
    setError(null);
    const isEx = EXCHANGE_CATEGORIES[game].some((c) => c.id === next);
    setSort({ key: isEx ? 'volume' : 'price', dir: 'desc' });
  }

  function toggleSort(key: SortKey) {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));
  }

  async function copyName(name: string) {
    const ok = await copyText(name);
    pushToast(ok ? `Copied “${name}”.` : 'Could not copy.', ok ? 'success' : 'error');
  }

  const sortIcon = (key: SortKey) => {
    if (sort.key !== key) return null;
    return sort.dir === 'desc' ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />;
  };

  return (
    <div className="exchange-view">
      <div className="exchange-top">
        <ConverterPanel />
        <PulsePanel data={data} conversionOverview={conversionOverview} displayCurrency={displayCurrency} />
      </div>

      <div className="exchange-category-bar panel">
        <div className="category-scroll">
          <span className="category-group-label">Exchange</span>
          {EXCHANGE_CATEGORIES[game].map((c) => (
            <button
              key={c.id}
              type="button"
              className={cx('cat-pill', category === c.id && 'is-active')}
              onClick={() => selectCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
          <span className="category-divider" />
          <span className="category-group-label">Unique &amp; item prices</span>
          {ITEM_CATEGORIES[game].map((c) => (
            <button
              key={c.id}
              type="button"
              className={cx('cat-pill', category === c.id && 'is-active')}
              onClick={() => selectCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className={cx('exchange-main', (!isExchangeCategory || category !== 'Currency') && 'exchange-main--wide')}>
        <section className="panel economy-panel">
          <div className="panel__head">
            <div>
              <span className="eyebrow">
                {isExchangeCategory ? 'Currency Exchange' : 'Stash-based pricing'} · {league}
              </span>
              <h2>
                {data?.kind === 'exchange'
                  ? (EXCHANGE_CATEGORIES[game].find((c) => c.id === category)?.label ?? category)
                  : (ITEM_CATEGORIES[game].find((c) => c.id === category)?.label ?? category)}
                {data?.stale && <span className="pill pill--soft stale-pill">cached</span>}
              </h2>
            </div>
            <div className="economy-tools">
              <div className="search-field">
                <Search size={14} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter items…"
                  aria-label="Filter economy items"
                />
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setNonce((n) => n + 1)}
                disabled={loading}
                title="Refresh from poe.ninja (cached for 5 minutes)"
              >
                <RefreshCw size={15} className={cx(loading && 'spin')} />
              </button>
            </div>
          </div>

          {error && !data && (
            <EmptyState icon={<Info size={24} />} title="Economy data unavailable" description={error}>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setNonce((n) => n + 1)}>
                <RefreshCw size={14} /> Retry
              </button>
            </EmptyState>
          )}

          {loading && !data && (
            <div className="eco-skeletons">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div className="skeleton skeleton--row" key={i} />
              ))}
            </div>
          )}

          {data && filteredRows.length === 0 && (
            <EmptyState
              icon={<Search size={24} />}
              title={search ? 'No items match that filter' : 'No data in this category'}
              description={
                search
                  ? `Nothing in ${category} matches “${search}”. Try a shorter name.`
                  : 'poe.ninja has no priced items for this category in the selected league yet.'
              }
            />
          )}

          {data && filteredRows.length > 0 && (
            <div className="eco-table-wrap">
              <table className="eco-table">
                <thead>
                  <tr>
                    <th className="eco-col-item">
                      <button type="button" className="th-btn" onClick={() => toggleSort('name')}>
                        Item {sortIcon('name')}
                      </button>
                    </th>
                    <th className="eco-col-price">
                      <button type="button" className="th-btn" onClick={() => toggleSort('price')}>
                        Price {sortIcon('price')}
                      </button>
                    </th>
                    {data.kind === 'exchange' && (
                      <th className="eco-col-volume">
                        <button type="button" className="th-btn" onClick={() => toggleSort('volume')}>
                          24h volume {sortIcon('volume')}
                        </button>
                      </th>
                    )}
                    <th className="eco-col-trend">7-day trend</th>
                    <th className="eco-col-change">
                      <button type="button" className="th-btn" onClick={() => toggleSort('change')}>
                        7d {sortIcon('change')}
                      </button>
                    </th>
                    <th className="eco-col-actions" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => {
                    const display =
                      conversionOverview != null
                        ? primaryToCurrency(row.primaryValue, displayCurrency, conversionOverview)
                        : null;
                    const showConverted = displayCurrency !== primary && display != null;
                    return (
                      <tr
                        key={row.id}
                        id={`eco-row-${cssId(row.id)}`}
                        className={cx(highlightId === row.id && 'is-highlighted')}
                      >
                        <td className="eco-col-item">
                          <div className="eco-item">
                            <div className={cx('eco-item__icon', isExchangeCategory ? 'is-exchange' : 'is-item')}>
                              {row.icon ? <img src={row.icon} alt="" loading="lazy" /> : null}
                            </div>
                            <div className="eco-item__text">
                              <div className="eco-item__name">{row.name}</div>
                              {row.subtitle && <div className="eco-item__sub">{row.subtitle}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="eco-col-price">
                          <div className="eco-price">
                            <strong>
                              {display != null
                                ? `${formatAmount(display)} ${shortCurrency(displayCurrency)}`
                                : `${formatAmount(row.primaryValue)} ${shortCurrency(primary)}`}
                            </strong>
                            {showConverted && (
                              <span>
                                {formatAmount(row.primaryValue)} {shortCurrency(primary)}
                              </span>
                            )}
                          </div>
                        </td>
                        {data.kind === 'exchange' && (
                          <td className="eco-col-volume">
                            {row.volume > 0 ? `${formatAmount(row.volume)} ${shortCurrency(primary)}` : '—'}
                          </td>
                        )}
                        <td className="eco-col-trend">
                          <Sparkline data={row.sparkline} width={94} height={28} />
                        </td>
                        <td className="eco-col-change">
                          <span className={cx('trend', row.changePercent >= 0 ? 'trend--up' : 'trend--down')}>
                            {row.changePercent >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                            {formatSignedPercent(row.changePercent)}
                          </span>
                        </td>
                        <td className="eco-col-actions">
                          <button
                            type="button"
                            className="icon-btn icon-btn--sm"
                            onClick={() => void copyName(row.name)}
                            title={`Copy “${row.name}”`}
                          >
                            <Copy size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="panel-footnote">
            <Info size={12} />
            {data?.kind === 'items'
              ? `Stash-based prices for ${category} in ${primary}. Converted values use the live ${shortCurrency(primary)} exchange rate. Cached for 5 minutes; poe.ninja refreshes data roughly every 15–60 minutes.`
              : `Values are quoted in ${shortCurrency(primary)} (poe.ninja primary reference for ${league}). Trend is the 7-day change of the highest-volume pair. Cached for 5 minutes.`}
          </div>
        </section>

        {isExchangeCategory && data?.kind === 'exchange' && data.category === 'Currency' && <OffersPanel data={data} />}
      </div>
    </div>
  );
}

function cssId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_');
}

// ───────────────────────────── Converter ─────────────────────────────

function ConverterPanel() {
  const app = useApp();
  const { overview, game } = app;
  const { pushToast } = useToast();
  const defaults = game === 'poe1' ? { from: 'divine', to: 'chaos' } : { from: 'divine', to: 'exalted' };
  const [from, setFrom] = usePersistentState<string>(`exchange.converter.${game}.from`, defaults.from);
  const [to, setTo] = usePersistentState<string>(`exchange.converter.${game}.to`, defaults.to);
  const [amountText, setAmountText] = useState('1');

  const options = useMemo(() => {
    if (!overview) return [];
    return overview.items.filter((i) => i.primaryValue > 0);
  }, [overview]);

  const availableIds = useMemo(() => new Set(options.map((i) => i.id)), [options]);
  const fallbackFrom = overview?.primary ?? defaults.from;
  const fallbackTo = overview?.secondary ?? defaults.to;
  const activeFrom = availableIds.has(from)
    ? from
    : availableIds.has(fallbackFrom)
      ? fallbackFrom
      : (options[0]?.id ?? '');
  const activeTo =
    availableIds.has(to) && to !== activeFrom
      ? to
      : availableIds.has(fallbackTo) && fallbackTo !== activeFrom
        ? fallbackTo
        : (options.find((i) => i.id !== activeFrom)?.id ?? '');

  const amount = Number(amountText);
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const result =
    overview && activeFrom && activeTo ? convertCurrency(safeAmount, activeFrom, activeTo, overview) : null;
  const unitFromTo = overview && activeFrom && activeTo ? convertCurrency(1, activeFrom, activeTo, overview) : null;
  const unitToFrom = overview && activeFrom && activeTo ? convertCurrency(1, activeTo, activeFrom, overview) : null;

  const swap = () => {
    setFrom(activeTo);
    setTo(activeFrom);
  };

  const copyResult = async () => {
    if (result == null) return;
    const line = `${formatAmount(safeAmount)} ${shortCurrency(activeFrom)} = ${formatAmount(result)} ${shortCurrency(activeTo)}`;
    const ok = await copyText(line);
    pushToast(ok ? line : 'Could not copy result.', ok ? 'success' : 'error');
  };

  return (
    <section className="panel converter-panel">
      <div className="panel__head panel__head--tight">
        <div>
          <span className="eyebrow">Currency Exchange</span>
          <h2>Convert any currency</h2>
        </div>
        <span className="pill pill--soft">{game === 'poe1' ? 'PoE 1' : 'PoE 2'}</span>
      </div>

      {!overview && app.overviewLoading && (
        <div className="converter-loading">
          <Spinner size={18} /> Loading live exchange rates…
        </div>
      )}
      {!overview && app.overviewError && (
        <div className="notice notice--error">
          <Info size={16} />
          <div>
            <p>{app.overviewError}</p>
            <button type="button" className="btn btn--outline btn--sm" onClick={app.refreshOverview}>
              Retry
            </button>
          </div>
        </div>
      )}

      {overview && (
        <>
          <div className="converter-grid">
            <div className="converter-side">
              <label className="field">
                <span>You give</span>
                <div className="converter-input-row">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={amountText}
                    onChange={(e) => setAmountText(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    aria-label="Amount to convert"
                  />
                  <select value={activeFrom} onChange={(e) => setFrom(e.target.value)} aria-label="From currency">
                    {options.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
              <div className="quick-amounts">
                {[1, 10, 100, 1000].map((n) => (
                  <button key={n} type="button" className="chip-btn" onClick={() => setAmountText(String(n))}>
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="swap-btn"
              onClick={swap}
              title="Swap currencies"
              aria-label="Swap currencies"
            >
              <Repeat2 size={16} />
            </button>

            <div className="converter-side">
              <label className="field">
                <span>You receive</span>
                <div className="converter-input-row converter-input-row--out">
                  <div
                    className="converter-result"
                    title={result != null ? `${formatAmount(result)} ${activeTo}` : undefined}
                  >
                    {result != null ? formatAmount(result) : '—'}
                  </div>
                  <select value={activeTo} onChange={(e) => setTo(e.target.value)} aria-label="To currency">
                    {options
                      .filter((i) => i.id !== activeFrom)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                  </select>
                </div>
              </label>
              <div className="converter-rate">
                {unitFromTo != null && unitToFrom != null && activeFrom && activeTo && (
                  <>
                    <span>
                      1 {shortCurrency(activeFrom)} = {formatAmount(unitFromTo)} {shortCurrency(activeTo)}
                    </span>
                    <span className="muted">
                      1 {shortCurrency(activeTo)} = {formatAmount(unitToFrom)} {shortCurrency(activeFrom)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="converter-footer">
            <span className="panel-footnote panel-footnote--inline">
              <Info size={12} /> Rates from the live Currency Exchange, cached for 5 minutes. Actual fills vary with
              stock and liquidity.
            </span>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => void copyResult()}
              disabled={result == null}
            >
              <Copy size={13} /> Copy result
            </button>
          </div>
        </>
      )}
    </section>
  );
}

// ───────────────────────────── Market pulse ─────────────────────────────

function PulsePanel({
  data,
  conversionOverview,
  displayCurrency,
}: {
  data: EconomyOverview | null;
  conversionOverview: ExchangeOverview | null;
  displayCurrency: string;
}) {
  const movers = useMemo(() => {
    if (!data) return { gainers: [] as EconomyRow[], losers: [] as EconomyRow[] };
    const rows: EconomyRow[] = data.items.map((item) => {
      if (data.kind === 'exchange') {
        const it = item as ExchangeItem;
        return {
          id: it.id,
          name: it.name,
          icon: it.icon,
          subtitle: '',
          primaryValue: it.primaryValue,
          volume: it.volumePrimaryValue,
          changePercent: it.changePercent,
          sparkline: it.sparkline,
          raw: it,
        };
      }
      const it = item as NormalizedUnique;
      return {
        id: it.id,
        name: it.name,
        icon: it.icon,
        subtitle: it.baseType ?? '',
        primaryValue: it.primaryValue,
        volume: it.listingCount ?? 0,
        changePercent: it.changePercent ?? 0,
        sparkline: it.sparkline,
        raw: it,
      };
    });
    const liquid = rows.filter((r) =>
      data.kind === 'exchange' ? r.volume >= 20 : (r as EconomyRow).sparkline.length > 1,
    );
    const sorted = [...liquid].sort((a, b) => b.changePercent - a.changePercent);
    const gainers = sorted.filter((r) => r.changePercent > 0.2).slice(0, 3);
    const losers = sorted
      .filter((r) => r.changePercent < -0.2)
      .reverse()
      .slice(0, 3);
    return { gainers, losers };
  }, [data]);

  const primary = data?.kind === 'exchange' ? data.primary : (conversionOverview?.primary ?? 'chaos');

  return (
    <section className="panel pulse-panel">
      <div className="panel__head panel__head--tight">
        <div>
          <span className="eyebrow">7-day movement</span>
          <h2>Market pulse</h2>
        </div>
        {data?.stale && <span className="pill pill--soft">cached</span>}
      </div>
      {!data && (
        <div className="pulse-skeletons">
          {[0, 1, 2, 3].map((i) => (
            <div className="skeleton skeleton--row" key={i} />
          ))}
        </div>
      )}
      {data && movers.gainers.length === 0 && movers.losers.length === 0 && (
        <EmptyState
          className="empty-state--compact"
          icon={<ArrowLeftRight size={20} />}
          title="Quiet market"
          description="No liquid item in this category moved more than 0.2% over the last 7 days."
        />
      )}
      {data && (movers.gainers.length > 0 || movers.losers.length > 0) && (
        <div className="pulse-columns">
          <div className="pulse-col">
            <div className="pulse-col__title pulse-col__title--up">
              <ArrowUpRight size={13} /> Gainers
            </div>
            {movers.gainers.length === 0 && <div className="pulse-empty">No gainers</div>}
            {movers.gainers.map((row) => (
              <PulseRow
                key={row.id}
                row={row}
                primary={primary}
                conversionOverview={conversionOverview}
                displayCurrency={displayCurrency}
              />
            ))}
          </div>
          <div className="pulse-col">
            <div className="pulse-col__title pulse-col__title--down">
              <ArrowDownRight size={13} /> Losers
            </div>
            {movers.losers.length === 0 && <div className="pulse-empty">No losers</div>}
            {movers.losers.map((row) => (
              <PulseRow
                key={row.id}
                row={row}
                primary={primary}
                conversionOverview={conversionOverview}
                displayCurrency={displayCurrency}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function PulseRow({
  row,
  primary,
  conversionOverview,
  displayCurrency,
}: {
  row: EconomyRow;
  primary: string;
  conversionOverview: ExchangeOverview | null;
  displayCurrency: string;
}) {
  const display =
    conversionOverview != null ? primaryToCurrency(row.primaryValue, displayCurrency, conversionOverview) : null;
  return (
    <div className="pulse-row">
      <div className="pulse-row__icon">{row.icon ? <img src={row.icon} alt="" loading="lazy" /> : null}</div>
      <div className="pulse-row__body">
        <div className="pulse-row__name" title={row.name}>
          {row.name}
        </div>
        <div className="pulse-row__price">
          {display != null
            ? `${formatAmount(display)} ${shortCurrency(displayCurrency)}`
            : `${formatAmount(row.primaryValue)} ${shortCurrency(primary)}`}
        </div>
      </div>
      <Sparkline data={row.sparkline} width={46} height={24} area={false} />
      <span className={cx('trend', row.changePercent >= 0 ? 'trend--up' : 'trend--down')}>
        {formatSignedPercent(row.changePercent)}
      </span>
    </div>
  );
}

// ───────────────────────────── Bulk offers ─────────────────────────────

function OffersPanel({ data }: { data: Extract<EconomyOverview, { kind: 'exchange' }> }) {
  const app = useApp();
  const { game, league } = app;
  const { pushToast } = useToast();
  const currencyOptions = useMemo(
    () =>
      data.items
        .filter((i) => i.primaryValue > 0)
        .map((i) => ({ id: i.id, name: i.name, short: shortCurrency(i.id), primaryValue: i.primaryValue }))
        .sort((a, b) => {
          const core = ['divine', 'chaos', 'exalted', 'mirror'];
          const ai = core.indexOf(a.id);
          const bi = core.indexOf(b.id);
          if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
          return b.primaryValue - a.primaryValue;
        }),
    [data.items],
  );

  const defaultHave = currencyOptions.find((c) => c.id === data.primary)?.id ?? currencyOptions[0]?.id ?? 'divine';
  const defaultWant =
    currencyOptions.find((c) => c.id === (game === 'poe1' ? 'divine' : 'chaos') && c.id !== defaultHave)?.id ??
    currencyOptions.find((c) => c.id !== defaultHave)?.id ??
    'chaos';
  const [have, setHave] = useState(defaultHave);
  const [want, setWant] = useState(defaultWant);
  const [amountText, setAmountText] = useState('10');
  const [offers, setOffers] = useState<BulkOffer[]>([]);
  const [query, setQuery] = useState<{ have: string; want: string; amount: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestToken = useRef(0);

  // Reset pair when the category/game changes.
  const pairKey = `${game}|${league}|${data.category}`;
  const prevPairKey = useRef(pairKey);
  useEffect(() => {
    if (prevPairKey.current === pairKey) return;
    prevPairKey.current = pairKey;
    requestToken.current++;
    setHave(defaultHave);
    setWant(defaultWant);
    setOffers([]);
    setQuery(null);
    setError(null);
    setLoading(false);
  }, [pairKey, defaultHave, defaultWant]);

  const amount = Number(amountText);
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;

  async function findOffers() {
    if (!have || !want || have === want) {
      pushToast('Pick two different currencies.', 'warning');
      return;
    }
    const token = ++requestToken.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.exchange({ game, league, have: [have], want: [want] });
      if (token !== requestToken.current) return;
      setOffers(res.offers);
      setQuery({ have, want, amount: safeAmount });
    } catch (err) {
      if (token !== requestToken.current) return;
      setError(err instanceof Error ? err.message : 'Bulk exchange search failed.');
      setOffers([]);
      setQuery(null);
    } finally {
      if (token === requestToken.current) setLoading(false);
    }
  }

  function swapPair() {
    requestToken.current++;
    setHave(want);
    setWant(have);
    setOffers([]);
    setQuery(null);
    setError(null);
  }

  async function whisperOffer(offer: BulkOffer) {
    // By default the whisper asks for the seller's listed amounts. When the
    // user changed the amount we re-fill the official whisper template with the
    // amount actually shown in the row (respecting stock limits).
    let text = offer.whisper;
    let payAmount = offer.pay.amount;
    let getAmount = offer.get.amount;
    const samePair = query && query.have === offer.pay.currency && query.want === offer.get.currency;
    if (samePair && offer.template && offer.getWhisper && offer.payWhisper) {
      const idealGet = query.amount * offer.rate;
      const limited = offer.stock > 0 && idealGet > offer.stock;
      const rawGet = limited ? offer.stock : idealGet;
      const rawPay = limited ? rawGet / offer.rate : query.amount;
      getAmount = Math.max(0.01, Math.floor(rawGet * 100) / 100);
      payAmount = Math.max(0.01, Math.ceil(rawPay * 100) / 100);
      text = fillBulkWhisper(offer.template, getAmount, offer.getWhisper, payAmount, offer.payWhisper);
    }
    const sent = await sendToGame(text);
    const record = {
      game,
      league,
      direction: 'out' as const,
      buyer: offer.account.ign || offer.account.name,
      item: `${formatAmount(payAmount)} ${shortCurrency(offer.pay.currency)} → ${formatAmount(getAmount)} ${shortCurrency(offer.get.currency)}`,
      priceAmount: payAmount,
      priceCurrency: offer.pay.currency,
      message: text,
      receivedAt: Date.now(),
      status: 'invited' as const,
      source: 'listing' as const,
    };
    if (sent === 'sent') {
      addOffer(record);
      pushToast(`Whispered ${offer.account.ign || offer.account.name}.`, 'success', 'Bulk whisper sent');
    } else if (sent === 'copied') {
      addOffer(record);
      pushToast('Bulk whisper copied to clipboard. The desktop app sends it for you.', 'info', 'Whisper copied');
    } else {
      pushToast('Could not copy the bulk whisper.', 'error');
    }
  }

  const topOffers = offers.slice(0, 12);

  return (
    <section className="panel offers-panel">
      <div className="panel__head panel__head--tight">
        <div>
          <span className="eyebrow">Official bulk exchange</span>
          <h2>Find bulk offers</h2>
        </div>
        <span className="pill pill--soft">
          <span className="status-dot online" /> online
        </span>
      </div>
      <p className="offers-intro">
        Compare live sellers for a currency pair. Enter how much you want to give, then whisper a seller — the whisper
        asks for your amount at their rate (up to their stock). One request per search.
      </p>

      <div className="offers-form">
        <label className="field">
          <span>You give</span>
          <select
            value={have}
            onChange={(e) => {
              requestToken.current++;
              setHave(e.target.value);
              setOffers([]);
              setQuery(null);
              setError(null);
            }}
          >
            {currencyOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="swap-btn swap-btn--sm"
          onClick={swapPair}
          title="Swap currencies"
          aria-label="Swap pair"
        >
          <ArrowLeftRight size={14} />
        </button>
        <label className="field">
          <span>You receive</span>
          <select
            value={want}
            onChange={(e) => {
              requestToken.current++;
              setWant(e.target.value);
              setOffers([]);
              setQuery(null);
              setError(null);
            }}
          >
            {currencyOptions
              .filter((c) => c.id !== have)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>Amount to give</span>
          <input
            type="number"
            min={0}
            step="any"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <button
          type="button"
          className="btn btn--gold btn--block"
          onClick={() => void findOffers()}
          disabled={loading || have === want}
        >
          {loading ? <Spinner size={14} /> : <Search size={14} />}
          {loading ? 'Finding sellers…' : 'Find bulk offers'}
        </button>
      </div>

      {error && (
        <div className="notice notice--error">
          <Info size={15} />
          <div>
            <p>{error}</p>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => void findOffers()}>
              Retry
            </button>
          </div>
        </div>
      )}

      {query && offers.length === 0 && !loading && !error && (
        <EmptyState
          className="empty-state--compact"
          icon={<Search size={20} />}
          title="No online sellers for that pair"
          description="Try swapping the pair or searching the reverse direction. Bulk exchange only lists players who are online right now."
        />
      )}

      {topOffers.length > 0 && query && (
        <div className="offers-results">
          <div className="offers-results__head">
            <span>
              {offers.length} offer{offers.length === 1 ? '' : 's'} · best rate for {shortCurrency(query.have)} →{' '}
              {shortCurrency(query.want)}
            </span>
            <span className="muted">
              {formatAmount(query.amount)} {shortCurrency(query.have)} in
            </span>
          </div>
          <div className="offer-list">
            {topOffers.map((offer, index) => {
              const idealGet = query.amount * offer.rate;
              const limited = offer.stock > 0 && idealGet > offer.stock;
              const actualGet = limited ? offer.stock : idealGet;
              const actualPay = limited ? offer.stock / offer.rate : query.amount;
              const hidden = query.have !== offer.pay.currency || query.want !== offer.get.currency;
              return (
                <div className="offer-row" key={`${offer.id}-${index}`}>
                  <div className="offer-row__rank">{index + 1}</div>
                  <div className="offer-row__main">
                    <div className="offer-row__rate">
                      1 {shortCurrency(offer.pay.currency)} = <strong>{formatAmount(offer.rate)}</strong>{' '}
                      {shortCurrency(offer.get.currency)}
                    </div>
                    <div className="offer-row__calc">
                      {hidden
                        ? `${formatAmount(offer.pay.amount)} ${shortCurrency(offer.pay.currency)} → ${formatAmount(offer.get.amount)} ${shortCurrency(offer.get.currency)}`
                        : `${formatAmount(actualPay)} ${shortCurrency(query.have)} → ${formatAmount(actualGet)} ${shortCurrency(query.want)}`}
                      {limited && !hidden && <span className="mini-badge mini-badge--warn">stock limited</span>}
                    </div>
                    <div className="offer-row__meta">
                      <span
                        className={cx(
                          'status-dot',
                          offer.account.status === 'online'
                            ? 'online'
                            : offer.account.status === 'afk'
                              ? 'afk'
                              : 'offline',
                        )}
                      />
                      {offer.account.ign || offer.account.name}
                      {offer.stock > 0 && (
                        <>
                          {' '}
                          · stock {formatAmount(offer.stock)} {shortCurrency(offer.get.currency)}
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn--gold btn--sm"
                    onClick={() => void whisperOffer(offer)}
                    title={offer.whisper}
                  >
                    <Send size={13} /> Whisper
                  </button>
                </div>
              );
            })}
          </div>
          {offers.length > topOffers.length && (
            <p className="panel-note">Showing the 12 best of {offers.length} online offers.</p>
          )}
        </div>
      )}

      {!query && !loading && !error && (
        <div className="offers-idle">
          <ArrowRight size={16} /> Pick a pair above and find online sellers — the official bulk exchange returns their
          stock and whisper automatically.
        </div>
      )}
    </section>
  );
}
