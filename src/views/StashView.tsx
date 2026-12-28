import { useEffect, useMemo, useState } from 'react';
import { Boxes, Coins, Info, Layers, LockKeyhole, Plus, ShieldCheck, Sparkles, Trash2, Upload } from 'lucide-react';
import { EmptyState, Spinner } from '../components/Feedback';
import { slugify } from '../core/constants';
import {
  convertToPrimary,
  cx,
  displayOptionsFor,
  formatAmount,
  primaryToCurrency,
  shortCurrency,
} from '../core/format';
import type { GameId, TrackedStashItem } from '../core/types';
import type { EconomyOverview } from '../../server/ninja';
import { api } from '../lib/api';
import { usePersistentState } from '../lib/storage';
import {
  addTrackedStashItem,
  clearTrackedItems,
  loadTrackedItems,
  removeTrackedItem,
  replaceStashForTab,
} from '../lib/stash';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';

const POE1_EXCHANGE_CATEGORIES = [
  'Fragment',
  'Scarab',
  'Essence',
  'DivinationCard',
  'Oil',
  'Fossil',
  'Omen',
  'DeliriumOrb',
];
const POE1_UNIQUE_CATEGORIES = ['UniqueWeapon', 'UniqueArmour', 'UniqueAccessory', 'UniqueFlask', 'UniqueJewel'];

const SAMPLE_STASH: Record<
  GameId,
  Array<{ name: string; baseType?: string; rarity: string; quantity: number; unit: number }>
> = {
  poe1: [
    { name: 'Divine Orb', rarity: 'Currency', quantity: 35, unit: 196.5 },
    { name: 'Chaos Orb', rarity: 'Currency', quantity: 2400, unit: 1 },
    { name: 'Headhunter', baseType: 'Leather Belt', rarity: 'Unique', quantity: 1, unit: 35370 },
    { name: 'Mageblood', baseType: 'Heavy Belt', rarity: 'Unique', quantity: 1, unit: 32422 },
    { name: 'The Apothecary', rarity: 'Divination Card', quantity: 2, unit: 18667 },
    { name: 'Sacred Orb', rarity: 'Currency', quantity: 8, unit: 2947 },
  ],
  poe2: [
    { name: 'Divine Orb', rarity: 'Currency', quantity: 120, unit: 1 },
    { name: 'Exalted Orb', rarity: 'Currency', quantity: 45000, unit: 0.00289 },
    { name: 'Chaos Orb', rarity: 'Currency', quantity: 800, unit: 0.0472 },
    { name: 'Headhunter', baseType: 'Heavy Belt', rarity: 'Unique', quantity: 1, unit: 280 },
    { name: 'Mageblood', baseType: 'Utility Belt', rarity: 'Unique', quantity: 1, unit: 500 },
    { name: "Perfect Jeweller's Orb", rarity: 'Currency', quantity: 12, unit: 8.5 },
  ],
};

interface ValuationLookup {
  exchangeByName: Map<string, number>;
  uniqueByKey: Map<string, number>;
  uniqueByName: Map<string, number>;
}

function addExchangeLookup(map: Map<string, number>, overview: EconomyOverview) {
  if (overview.kind !== 'exchange') return;
  for (const item of overview.items) {
    if (item.primaryValue <= 0) continue;
    map.set(slugify(item.name), item.primaryValue);
    if (item.detailsId) map.set(slugify(item.detailsId), item.primaryValue);
    map.set(slugify(item.id), item.primaryValue);
  }
}

async function buildValuation(
  currencyOverview: EconomyOverview & { kind: 'exchange' },
  league: string,
): Promise<ValuationLookup> {
  const exchangeByName = new Map<string, number>();
  const uniqueByKey = new Map<string, number>();
  const uniqueByName = new Map<string, number>();
  addExchangeLookup(exchangeByName, currencyOverview);

  const tasks: Array<Promise<EconomyOverview>> = [
    ...POE1_EXCHANGE_CATEGORIES.map((c) => api.economy('poe1', league, c)),
    ...POE1_UNIQUE_CATEGORIES.map((c) => api.economy('poe1', league, c)),
  ];
  const results = await Promise.allSettled(tasks);
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    const data = result.value;
    if (data.kind === 'exchange') {
      addExchangeLookup(exchangeByName, data);
    } else {
      for (const item of data.items) {
        const base = slugify(item.baseType ?? '');
        const nameKey = slugify(item.name);
        const key = `${nameKey}|${base}`;
        const prevKey = uniqueByKey.get(key);
        if (prevKey == null || item.primaryValue < prevKey) uniqueByKey.set(key, item.primaryValue);
        const prevName = uniqueByName.get(nameKey);
        if (prevName == null || item.primaryValue < prevName) uniqueByName.set(nameKey, item.primaryValue);
      }
    }
  }
  return { exchangeByName, uniqueByKey, uniqueByName };
}

export function StashView() {
  const app = useApp();
  const { game, league, overview } = app;
  const { pushToast } = useToast();
  const [items, setItems] = useState<TrackedStashItem[]>(() => loadTrackedItems());
  const [showManual, setShowManual] = useState(false);

  // Manual add form
  const [manualName, setManualName] = useState('');
  const [manualQty, setManualQty] = useState('1');
  const [manualValue, setManualValue] = useState('');
  const [manualCurrency, setManualCurrency] = useState(game === 'poe1' ? 'chaos' : 'divine');

  // PoE1 official import form
  const [accountName, setAccountName] = usePersistentState('stash.poe1.account', '');
  const [poesessid, setPoesessid] = useState('');
  const [tabs, setTabs] = useState<Array<{ index: number; name: string }>>([]);
  const [tabIndex, setTabIndex] = useState('0');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [importStage, setImportStage] = useState('');

  const displayCurrency = app.displayCurrencyFor(game);
  const activeOverview = overview && overview.game === game ? overview : null;
  const currencyOptions = displayOptionsFor(game);

  useEffect(() => {
    if (currencyOptions.includes(manualCurrency)) return;
    setManualCurrency(currencyOptions[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  const refresh = () => setItems(loadTrackedItems());

  useEffect(() => {
    refresh();
    const onChange = () => refresh();
    window.addEventListener('poe-mirror-trader:stash-changed', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('poe-mirror-trader:stash-changed', onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  const currentItems = useMemo(
    () =>
      items
        .filter((i) => i.game === game && i.league === league)
        .sort((a, b) => b.quantity * b.unitValuePrimary - a.quantity * a.unitValuePrimary),
    [items, game, league],
  );
  const totalPrimary = currentItems.reduce((sum, i) => sum + i.quantity * i.unitValuePrimary, 0);
  const totalDisplay = activeOverview ? primaryToCurrency(totalPrimary, displayCurrency, activeOverview) : null;
  const totalUnits = currentItems.reduce((sum, i) => sum + i.quantity, 0);
  const topItem = currentItems[0];
  const hiddenCount = items.length - items.filter((i) => i.game === game && i.league === league).length;

  const fmtDisplay = (primary: number): string => {
    if (activeOverview) {
      const disp = primaryToCurrency(primary, displayCurrency, activeOverview);
      if (disp != null) return `${formatAmount(disp)} ${shortCurrency(displayCurrency)}`;
    }
    return `${formatAmount(primary)} ${shortCurrency(activeOverview?.primary ?? (game === 'poe1' ? 'chaos' : 'divine'))}`;
  };

  function addManual() {
    if (!manualName.trim()) {
      pushToast('Enter an item name.', 'warning');
      return;
    }
    const amount = Number(manualValue);
    if (!Number.isFinite(amount) || amount < 0) {
      pushToast('Enter a valid unit value.', 'warning');
      return;
    }
    const qty = Math.max(1, Math.floor(Number(manualQty) || 1));
    let unitPrimary = amount;
    if (manualCurrency !== (activeOverview?.primary ?? '')) {
      const converted = activeOverview ? convertToPrimary(amount, manualCurrency, activeOverview) : null;
      if (converted == null) {
        pushToast('Exchange rates are still loading. Try again in a moment.', 'warning');
        return;
      }
      unitPrimary = converted;
    } else if (!activeOverview && manualCurrency !== (game === 'poe1' ? 'chaos' : 'divine')) {
      pushToast('Exchange rates are still loading. Try again in a moment.', 'warning');
      return;
    }
    addTrackedStashItem({
      game,
      league,
      name: manualName.trim(),
      rarity: 'Other',
      quantity: qty,
      unitValuePrimary: unitPrimary,
      source: 'manual',
    });
    refresh();
    setManualName('');
    setManualQty('1');
    setManualValue('');
    setShowManual(false);
    pushToast(`Added ${qty} × ${manualName.trim()} to your stash.`, 'success');
  }

  function loadSampleStash() {
    const sample = SAMPLE_STASH[game];
    for (const entry of sample) {
      let unit = entry.unit;
      if (activeOverview) {
        const match = activeOverview.items.find((i) => slugify(i.name) === slugify(entry.name));
        if (match && match.primaryValue > 0) unit = match.primaryValue;
      }
      addTrackedStashItem({
        game,
        league,
        name: entry.name,
        baseType: entry.baseType,
        icon: activeOverview?.items.find((i) => slugify(i.name) === slugify(entry.name))?.icon,
        rarity: entry.rarity,
        quantity: entry.quantity,
        unitValuePrimary: unit,
        source: 'sample',
      });
    }
    refresh();
    pushToast(`Loaded a sample ${game === 'poe1' ? 'PoE 1' : 'PoE 2'} stash for ${league}.`, 'success');
  }

  function clearAll() {
    clearTrackedItems();
    refresh();
    setImportSummary(null);
    setImportError(null);
  }

  async function importPoe1Tab() {
    setImportError(null);
    setImportSummary(null);
    if (!accountName.trim()) {
      setImportError('Enter your Path of Exile account name.');
      return;
    }
    if (!poesessid.trim()) {
      setImportError('Paste your POESESSID cookie value. It is only sent to pathofexile.com for this import.');
      return;
    }
    setImporting(true);
    setImportStage('Fetching the stash tab from pathofexile.com…');
    try {
      const result = await api.stashPoe1({
        accountName: accountName.trim(),
        league,
        tabIndex: Number(tabIndex) || 0,
        poesessid: poesessid.trim(),
      });
      setTabs(result.tabs);
      setImportStage('Valuing currency, cards and uniques (poe.ninja categories)…');
      const fetchedCurrency = activeOverview
        ? ({ ...activeOverview, kind: 'exchange' } as EconomyOverview & { kind: 'exchange' })
        : ((await api.economy('poe1', league, 'Currency')) as EconomyOverview & { kind: 'exchange' });
      const lookup = await buildValuation(fetchedCurrency, league);

      const valued = new Map<
        string,
        { name: string; baseType?: string; icon?: string; rarity: string; quantity: number; unitValuePrimary: number }
      >();
      let skipped = 0;
      for (const item of result.items) {
        const rarity = item.rarity.toLowerCase();
        let unit: number | undefined;
        if (rarity === 'unique') {
          const key = `${slugify(item.name)}|${slugify(item.baseType)}`;
          unit = lookup.uniqueByKey.get(key) ?? lookup.uniqueByName.get(slugify(item.name));
        } else if (rarity === 'currency' || rarity === 'divination card') {
          unit = lookup.exchangeByName.get(slugify(item.name)) ?? lookup.exchangeByName.get(slugify(item.baseType));
        } else if (rarity === 'gem') {
          unit = undefined;
        } else {
          unit = lookup.exchangeByName.get(slugify(item.name));
        }
        if (unit == null || unit <= 0) {
          skipped++;
          continue;
        }
        const qty = rarity === 'currency' || rarity === 'divination card' ? Math.max(1, item.stackSize) : 1;
        const groupKey = `${slugify(item.name)}|${slugify(item.baseType)}|${unit.toFixed(4)}`;
        const prev = valued.get(groupKey);
        if (prev) prev.quantity += qty;
        else
          valued.set(groupKey, {
            name: item.name,
            baseType: item.baseType,
            icon: item.icon,
            rarity: item.rarity,
            quantity: qty,
            unitValuePrimary: unit,
          });
      }
      const tabName = result.tabName ?? `Tab ${Number(tabIndex) || 0}`;
      replaceStashForTab(
        'poe1',
        league,
        tabName,
        [...valued.values()].map((v) => ({ ...v, stackSize: undefined, source: 'poe1-api' as const })),
      );
      refresh();
      setImportSummary(
        `Imported “${tabName}”: ${result.items.length} items, valued ${result.items.length - skipped}, skipped ${skipped} (rare rolls, gems or unpriced items).`,
      );
      pushToast(`Stash tab “${tabName}” imported and valued.`, 'success');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Stash import failed.');
    } finally {
      setImporting(false);
      setImportStage('');
    }
  }

  return (
    <div className="stash-view">
      <div className="stat-grid stat-grid--stash">
        <div className="stat-card stat-card--hero">
          <div className="stat-card__label">
            <Coins size={14} /> Estimated stash value
          </div>
          <div className="stat-card__value">
            {totalDisplay != null
              ? `${formatAmount(totalDisplay)} ${shortCurrency(displayCurrency)}`
              : `${formatAmount(totalPrimary)} ${shortCurrency(activeOverview?.primary ?? '')}`}
          </div>
          <div className="stat-card__hint">
            {activeOverview && displayCurrency !== activeOverview.primary
              ? `≈ ${formatAmount(totalPrimary)} ${shortCurrency(activeOverview.primary)} · ${league}`
              : `in ${league} · ${currentItems.length} tracked stack${currentItems.length === 1 ? '' : 's'}`}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">
            <Layers size={14} /> Total items
          </div>
          <div className="stat-card__value">{formatAmount(totalUnits)}</div>
          <div className="stat-card__hint">{currentItems.length} distinct tracked entries</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">
            <Sparkles size={14} /> Top holding
          </div>
          <div className="stat-card__value stat-card__value--name" title={topItem?.name}>
            {topItem ? topItem.name : '—'}
          </div>
          <div className="stat-card__hint">
            {topItem
              ? `${fmtDisplay(topItem.quantity * topItem.unitValuePrimary)} · ${totalPrimary > 0 ? ((topItem.quantity * topItem.unitValuePrimary * 100) / totalPrimary).toFixed(0) : 0}% of stash`
              : 'Add or import items to get started'}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">
            <ShieldCheck size={14} /> Local &amp; private
          </div>
          <div className="stat-card__value stat-card__value--name">Stored on this PC</div>
          <div className="stat-card__hint">Tracked items live in localStorage; no account needed for PoE 2</div>
        </div>
      </div>

      <div className="stash-grid">
        <section className="panel stash-holdings">
          <div className="panel__head">
            <div>
              <span className="eyebrow">
                {game === 'poe1' ? 'Path of Exile' : 'Path of Exile 2'} · {league}
              </span>
              <h2>Tracked holdings</h2>
            </div>
            <div className="pipeline-tools">
              <button type="button" className="btn btn--outline btn--sm" onClick={loadSampleStash}>
                <Sparkles size={14} /> Load sample stash
              </button>
              {currentItems.length > 0 && (
                <button type="button" className="btn btn--ghost btn--sm btn--danger-text" onClick={clearAll}>
                  <Trash2 size={14} /> Clear all
                </button>
              )}
            </div>
          </div>

          {currentItems.length === 0 ? (
            <EmptyState
              icon={<Boxes size={28} />}
              title={`No ${game === 'poe1' ? 'PoE 1' : 'PoE 2'} items tracked for ${league} yet`}
              description={
                game === 'poe1'
                  ? 'Import a stash tab with your account name and POESESSID, add items from Price Check, or load a sample stash to explore.'
                  : 'PoE 2 does not have a public stash API yet. Add items from Price Check, enter them manually, or load a sample stash to see how valuation works.'
              }
            >
              <button type="button" className="btn btn--gold btn--sm" onClick={loadSampleStash}>
                <Sparkles size={14} /> Load sample stash
              </button>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setShowManual(true)}>
                <Plus size={14} /> Add item manually
              </button>
            </EmptyState>
          ) : (
            <div className="stash-list">
              {currentItems.map((item) => {
                const total = item.quantity * item.unitValuePrimary;
                const share = totalPrimary > 0 ? (total * 100) / totalPrimary : 0;
                const rarityClass = item.rarity.toLowerCase().replace(/\s+/g, '-');
                return (
                  <div className="stash-row" key={item.id}>
                    <div className={cx('stash-row__icon', `rarity-bg-${rarityClass}`)}>
                      {item.icon ? <img src={item.icon} alt="" loading="lazy" /> : null}
                    </div>
                    <div className="stash-row__main">
                      <div className={cx('stash-row__name', `rarity-text-${rarityClass}`)}>
                        {item.name}
                        {item.baseType && item.baseType !== item.name && <span>{item.baseType}</span>}
                      </div>
                      <div className="stash-row__meta">
                        <span
                          className={cx('mini-badge', `mini-badge--${item.source === 'poe1-api' ? 'info' : 'plain'}`)}
                        >
                          {item.source === 'poe1-api'
                            ? `Tab: ${item.tab ?? 'stash'}`
                            : item.source === 'price-check'
                              ? 'Price Check'
                              : item.source === 'sample'
                                ? 'Sample'
                                : 'Manual'}
                        </span>
                        <span>
                          {formatAmount(item.unitValuePrimary)} {shortCurrency(activeOverview?.primary ?? '')} each
                        </span>
                      </div>
                    </div>
                    <div className="stash-row__qty">×{formatAmount(item.quantity)}</div>
                    <div className="stash-row__value">
                      <strong>{fmtDisplay(total)}</strong>
                      <div className="stash-row__share" title={`${share.toFixed(1)}% of tracked value`}>
                        <span style={{ width: `${Math.min(100, share)}%` }} />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm"
                      onClick={() => {
                        removeTrackedItem(item.id);
                        refresh();
                      }}
                      title={`Remove ${item.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {hiddenCount > 0 && (
            <p className="panel-footnote">
              {hiddenCount} tracked item{hiddenCount === 1 ? '' : 's'} belong to other leagues or games. Switch league
              or game to view them.
            </p>
          )}
          <div className="panel-footnote">
            <Info size={12} /> Stash value is an estimate. Rare items imported from the official API are skipped because
            the API does not expose their modifiers; price-check a rare to value it individually.
          </div>
        </section>

        <aside className="stash-side">
          {game === 'poe1' && (
            <section className="panel stash-import-panel">
              <div className="panel__head panel__head--tight">
                <div>
                  <span className="eyebrow">Official API · PoE 1</span>
                  <h2>Import a stash tab</h2>
                </div>
                <LockKeyhole size={17} className="muted" />
              </div>
              <p className="offers-intro">
                Uses the official character-window API. Your <code>POESESSID</code> is sent only to pathofexile.com
                through the local backend, never stored or logged.
              </p>
              <div className="stash-import-form">
                <label className="field">
                  <span>Account name</span>
                  <input
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Your PoE account name"
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>POESESSID cookie</span>
                  <input
                    type="password"
                    value={poesessid}
                    onChange={(e) => setPoesessid(e.target.value)}
                    placeholder="Paste the cookie value"
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>Stash tab</span>
                  {tabs.length > 0 ? (
                    <select value={tabIndex} onChange={(e) => setTabIndex(e.target.value)}>
                      {tabs.map((t) => (
                        <option key={t.index} value={String(t.index)}>
                          {t.index + 1}. {t.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      min={0}
                      value={tabIndex}
                      onChange={(e) => setTabIndex(e.target.value)}
                      placeholder="0 = first tab"
                    />
                  )}
                </label>
                <button
                  type="button"
                  className="btn btn--gold btn--block"
                  onClick={() => void importPoe1Tab()}
                  disabled={importing}
                >
                  {importing ? <Spinner size={14} /> : <Upload size={14} />}
                  {importing ? 'Importing…' : 'Import & value tab'}
                </button>
              </div>
              {importing && importStage && <div className="import-progress">{importStage}</div>}
              {importError && (
                <div className="notice notice--error">
                  <Info size={15} />
                  <div>
                    <p>{importError}</p>
                  </div>
                </div>
              )}
              {importSummary && (
                <div className="notice notice--success">
                  <ShieldCheck size={15} />
                  <div>
                    <p>{importSummary}</p>
                  </div>
                </div>
              )}
              <p className="panel-note">
                Find POESESSID in your browser’s cookies for pathofexile.com after signing in. Importing the same tab
                again replaces its previous snapshot.
              </p>
            </section>
          )}

          <section className="panel stash-manual-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Works for both games</span>
                <h2>Add an item</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowManual((v) => !v)}
                title="Toggle manual add form"
              >
                <Plus size={15} className={cx('chevron', showManual && 'is-open')} />
              </button>
            </div>
            {!showManual ? (
              <p className="offers-intro">
                Track any item by name, quantity and unit value. Use it for PoE 2 currency, bulk materials, mirror
                services or items you price-checked earlier.
              </p>
            ) : (
              <div className="manual-form">
                <label className="field">
                  <span>Item name</span>
                  <input
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="e.g. Divine Orb, Headhunter"
                  />
                </label>
                <div className="form-grid form-grid--manual">
                  <label className="field">
                    <span>Quantity</span>
                    <input type="number" min={1} value={manualQty} onChange={(e) => setManualQty(e.target.value)} />
                  </label>
                  <label className="field">
                    <span>Unit value</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={manualValue}
                      onChange={(e) => setManualValue(e.target.value)}
                      placeholder="0"
                    />
                  </label>
                  <label className="field">
                    <span>Currency</span>
                    <select value={manualCurrency} onChange={(e) => setManualCurrency(e.target.value)}>
                      {currencyOptions.map((c) => (
                        <option key={c} value={c}>
                          {shortCurrency(c)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="sale-form__actions">
                  <button type="button" className="btn btn--gold btn--sm" onClick={addManual}>
                    <Plus size={14} /> Add to stash
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowManual(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>

          {game === 'poe2' && (
            <section className="panel stash-info-panel">
              <div className="panel__head panel__head--tight">
                <div>
                  <span className="eyebrow">Why no API import?</span>
                  <h2>PoE 2 stash tracking</h2>
                </div>
                <Info size={17} className="muted" />
              </div>
              <p className="offers-intro">
                Path of Exile 2 does not expose a public stash API. PoE Mirror Trader values what can be valued
                reliably:
              </p>
              <ul className="tip-list">
                <li>
                  <strong>Price Check → Add to stash</strong> saves any currency, unique or rare with its live estimate.
                </li>
                <li>
                  <strong>Manual entries</strong> handle bulk stock, crafting materials and anything else you want to
                  count.
                </li>
                <li>
                  <strong>Currency Exchange prices</strong> refresh automatically through the league’s live rates.
                </li>
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
