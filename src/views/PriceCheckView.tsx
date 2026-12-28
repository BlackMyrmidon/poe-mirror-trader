import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Info,
  PencilLine,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { EmptyState, RateLimitBadge, Spinner } from '../components/Feedback';
import { ItemTooltip, tooltipFromParsed } from '../components/ItemTooltip';
import { ListingCard } from '../components/ListingCard';
import { Sparkline } from '../components/Sparkline';
import { GAMES, KIND_LABEL, LISTING_TYPES, PROFILES } from '../core/constants';
import {
  adaptivePrice,
  cx,
  currencyTitle,
  formatAmount,
  formatSignedPercent,
  normalizeCurrencyId,
  priceInCurrency,
  primaryToCurrency,
  shortCurrency,
} from '../core/format';
import { formatDerivedValue } from '../core/equipmentFilters';
import { buildLookupLinks } from '../core/lookup';
import type { ModImpact } from '../core/pricing';
import { SAMPLE_ITEMS } from '../core/sampleItems';
import type { ExchangeOverview, ParsedItem, ProfileId, StatFilter } from '../core/types';
import { copyText, readClipboardText, sendToGame } from '../lib/clipboard';
import { copyItemForCraftOfExile, looksLikeAdvancedItemText } from '../lib/craft';
import { addTrackedStashItem } from '../lib/stash';
import { offerFromListing, addOffer } from '../lib/tracker';
import { useApp } from '../state/AppContext';
import { usePriceCheck, type ListingType } from '../state/PriceCheckContext';

export function PriceCheckView() {
  const app = useApp();
  const pc = usePriceCheck();
  const [showInput, setShowInput] = useState(false);
  const [draft, setDraft] = useState('');
  const [justAdded, setJustAdded] = useState(false);

  const parsed = pc.parsed;
  const activeOverview =
    parsed && app.overview && app.overview.game === parsed.game ? app.overview : null;
  const displayCurrency = parsed ? app.displayCurrencyFor(parsed.game) : app.displayCurrency;
  const busy = pc.stage === 'parsing' || pc.stage === 'searching' || pc.stage === 'fetching';
  const mismatch = Boolean(parsed && parsed.game !== app.game && !activeOverview);

  useEffect(() => {
    if (showInput) setDraft(pc.rawText);
  }, [showInput, pc.rawText]);

  useEffect(() => {
    setJustAdded(false);
  }, [parsed?.rawText]);

  const pasteFromClipboard = async () => {
    const text = await readClipboardText();
    if (!text.trim()) {
      app.pushToast('Clipboard is empty. Copy an item in-game first (Ctrl + C).', 'warning', 'Nothing to paste');
      return;
    }
    await pc.checkItem(text);
  };

  const submitDraft = async () => {
    await pc.checkItem(draft);
    setShowInput(false);
  };

  const handleWhisper = async (listing: Parameters<typeof offerFromListing>[0]) => {
    if (!parsed) return;
    if (!listing.whisper && !listing.price) {
      app.pushToast('This listing has no whisper or price attached.', 'warning');
      return;
    }
    const league = app.leagueFor(parsed.game);
    const offer = offerFromListing(listing, parsed.game, league);
    const result = await sendToGame(offer.message);
    if (result === 'sent') {
      addOffer(offer);
      app.pushToast(`Whispered ${listing.account.ign || listing.account.name}.`, 'success', 'Whisper sent');
    } else if (result === 'copied') {
      addOffer(offer);
      app.pushToast(
        'Whisper copied to clipboard. The desktop app pastes and sends it for you.',
        'info',
        'Whisper copied',
      );
    } else {
      app.pushToast('Could not copy the whisper. Check clipboard permissions.', 'error');
    }
  };

  const addToStash = () => {
    if (!parsed || !pc.estimate) return;
    const qty = parsed.stackSize?.current ?? 1;
    const unit = pc.estimate.amountPrimary / Math.max(1, qty);
    addTrackedStashItem({
      game: parsed.game,
      league: app.leagueFor(parsed.game),
      name: parsed.name || parsed.baseType,
      baseType: parsed.baseType,
      icon: pc.exchangeItem?.icon,
      rarity: parsed.rarity,
      quantity: qty,
      unitValuePrimary: unit,
      source: 'price-check',
    });
    setJustAdded(true);
    app.pushToast(
      `Added ${qty > 1 ? `${qty} × ` : ''}${parsed.name || parsed.baseType} to Stash Tracker.`,
      'success',
      'Added to stash',
    );
  };

  const copyForCraft = async () => {
    if (!parsed) return;
    const { copied, url } = await copyItemForCraftOfExile(parsed.rawText, parsed.game);
    if (!copied) {
      app.pushToast('Could not copy the item text to the clipboard.', 'error', 'Craft of Exile');
      return;
    }
    if (looksLikeAdvancedItemText(parsed.rawText) || parsed.mods.length === 0) {
      app.pushToast(
        `Copied advanced item text — paste it into Craft of Exile → Import an item at ${url.replace(/^https?:\/\//, '').split('?')[0]}.`,
        'success',
        'Craft of Exile',
      );
    } else {
      app.pushToast(
        'Copied item text, but it looks like a plain Ctrl+C copy. Hover the item in-game and press Ctrl+D (now uses Ctrl+Alt+C) for a Craft of Exile-compatible copy.',
        'warning',
        'Craft of Exile',
      );
    }
  };

  const activeOverviewForCurrency = activeOverview;

  return (
    <div className="price-check-view">
      <div className="pc-grid">
        <section className="pc-col pc-col--item">
          <ItemPanel
            parsed={parsed}
            parseError={pc.parseError}
            exchangeIcon={pc.exchangeItem?.icon}
            showInput={showInput}
            draft={draft}
            busy={busy}
            mismatch={mismatch}
            justAdded={justAdded}
            canAddToStash={Boolean(parsed && pc.estimate)}
            onToggleInput={() => setShowInput((v) => !v)}
            onDraftChange={setDraft}
            onSubmitDraft={submitDraft}
            onPaste={pasteFromClipboard}
            onSample={(text) => pc.checkItem(text)}
            onClear={pc.clear}
            onAddToStash={addToStash}
            onCopyForCraft={() => void copyForCraft()}
            currentGame={app.game}
            onSwitchGame={() => parsed && app.setGame(parsed.game)}
          />
        </section>

        <section className="pc-col pc-col--main">
          {parsed && !pc.checkingCurrency && (
            <ProfileBar
              profile={pc.profile}
              listingType={pc.listingType}
              busy={busy}
              isDirty={pc.isDirty}
              onProfile={(p) => void pc.selectProfile(p)}
              onListingType={(t) => void pc.selectListingType(t)}
              onRefresh={() => void pc.runSearch()}
            />
          )}

          <EstimatePanel
            parsed={parsed}
            mismatch={mismatch}
            busy={busy}
            stage={pc.stage}
            error={pc.error}
            estimate={pc.estimate}
            overview={activeOverviewForCurrency}
            overviewLoading={app.overviewLoading}
            overviewError={app.overviewError}
            exchangeItem={pc.exchangeItem}
            checkingCurrency={pc.checkingCurrency}
            total={pc.total}
            filteredCount={pc.filters.filter((f) => f.enabled).length}
            onRetry={pc.retry}
            onRefreshOverview={app.refreshOverview}
            onSwitchGame={() => parsed && app.setGame(parsed.game)}
            onOpenExchange={() => app.openExchangeFor(pc.exchangeItem?.id ?? null)}
            onSelectProfile={(p) => void pc.selectProfile(p)}
            onRefresh={() => void pc.runSearch()}
          />

          <div className="pc-main-columns">
            {!pc.checkingCurrency && (
              <FiltersPanel
                filters={pc.filters}
                unmatched={pc.unmatched}
                profile={pc.profile}
                stage={pc.stage}
                isDirty={pc.isDirty}
                busy={busy}
                onUpdate={pc.updateFilter}
                onSearch={() => void pc.runSearch()}
                onResetProfile={() => void pc.selectProfile(pc.profile)}
              />
            )}

            <ResultsPanel
              parsed={parsed}
              listings={pc.priced}
              total={pc.total}
              queryId={pc.queryId}
              tradeUrl={pc.tradeUrl}
              displayCurrency={displayCurrency}
              overview={activeOverviewForCurrency}
              busy={busy}
              stage={pc.stage}
              error={pc.error}
              rateLimit={pc.rateLimit}
              isDirty={pc.isDirty}
              hasMore={pc.hasMore}
              checkingCurrency={pc.checkingCurrency}
              exchangeItem={pc.exchangeItem}
              estimate={pc.estimate}
              compact={app.settings.compactListings}
              onWhisper={handleWhisper}
              onLoadMore={() => void pc.loadMore()}
              onOpenExchange={() => app.openExchangeFor(pc.exchangeItem?.id ?? null)}
              onBroad={() => void pc.selectProfile('broad')}
              onRetry={pc.retry}
              onCopyLink={async (url) => {
                const ok = await copyText(url);
                app.pushToast(ok ? 'Trade link copied.' : 'Could not copy link.', ok ? 'success' : 'error');
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

// ───────────────────────────── Item panel ─────────────────────────────

function ItemPanel({
  parsed,
  parseError,
  exchangeIcon,
  showInput,
  draft,
  busy,
  mismatch,
  justAdded,
  canAddToStash,
  currentGame,
  onToggleInput,
  onDraftChange,
  onSubmitDraft,
  onPaste,
  onSample,
  onClear,
  onAddToStash,
  onCopyForCraft,
  onSwitchGame,
}: {
  parsed: ParsedItem | null;
  parseError: string | null;
  exchangeIcon?: string;
  showInput: boolean;
  draft: string;
  busy: boolean;
  mismatch: boolean;
  justAdded: boolean;
  canAddToStash: boolean;
  currentGame: 'poe1' | 'poe2';
  onToggleInput: () => void;
  onDraftChange: (v: string) => void;
  onSubmitDraft: () => void;
  onPaste: () => void;
  onSample: (text: string) => void;
  onClear: () => void;
  onAddToStash: () => void;
  onCopyForCraft: () => void;
  onSwitchGame: () => void;
}) {
  const samples = SAMPLE_ITEMS[currentGame];
  const tooltip = parsed
    ? {
        ...tooltipFromParsed(parsed),
        icon: exchangeIcon ?? undefined,
      }
    : null;

  return (
    <div className="panel item-panel">
      <div className="panel__head">
        <div>
          <span className="eyebrow">Clipboard item</span>
          <h2>{parsed ? parsed.name || parsed.baseType : 'Nothing checked yet'}</h2>
        </div>
        {parsed && (
          <span className={cx('pill', 'game-pill', parsed.game)}>
            <span className={cx('game-switch__pip', parsed.game)} />
            {GAMES[parsed.game].short}
          </span>
        )}
      </div>

      <div className="item-panel__actions">
        <button type="button" className="btn btn--gold" onClick={onPaste} title="Read the clipboard and check the item">
          <ClipboardPaste size={15} /> Paste clipboard
        </button>
        <button type="button" className="btn btn--ghost" onClick={onToggleInput}>
          <PencilLine size={14} /> {showInput ? 'Close text' : 'Edit text'}
        </button>
        {parsed && (
          <button type="button" className="icon-btn" onClick={onClear} title="Clear current item">
            <X size={15} />
          </button>
        )}
      </div>

      {showInput && (
        <div className="paste-box">
          <textarea
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder="Paste an item copied from Path of Exile 1 or 2, then press Check item."
            spellCheck={false}
            rows={8}
            autoFocus
          />
          <div className="paste-box__actions">
            <button
              type="button"
              className="btn btn--gold btn--sm"
              onClick={onSubmitDraft}
              disabled={!draft.trim() || busy}
            >
              <Check size={14} /> Check item
            </button>
            <span className="paste-box__hint">Ctrl + C in-game copies the item text.</span>
          </div>
        </div>
      )}

      {parseError && (
        <div className="notice notice--error">
          <AlertTriangle size={16} />
          <div>
            <strong>Could not read that item</strong>
            <p>{parseError}</p>
          </div>
        </div>
      )}

      {mismatch && parsed && (
        <div className="notice notice--warn">
          <Info size={16} />
          <div>
            <p>
              This is a <strong>{GAMES[parsed.game].short}</strong> item. Switch the workspace to {GAMES[parsed.game].short} for
              its league and exchange rates.
            </p>
            <button type="button" className="btn btn--sm btn--outline" onClick={onSwitchGame}>
              Switch to {GAMES[parsed.game].short}
            </button>
          </div>
        </div>
      )}

      {tooltip ? (
        <div className="item-panel__tooltip">
          <ItemTooltip data={tooltip} />
        </div>
      ) : (
        !parseError && (
          <EmptyState
            icon={<ClipboardPaste size={26} />}
            title="Check an item in under a second"
            description={
              <>
                Hover an item in-game and press <kbd>Ctrl + C</kbd>, then hit <strong>Paste clipboard</strong>. You can also
                press <kbd>Ctrl + D</kbd> in the desktop overlay or paste text manually.
              </>
            }
          />
        )
      )}

      <div className="sample-row">
        <span className="sample-row__label">Try a sample</span>
        <div className="sample-row__buttons">
          {samples.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="chip-btn"
              title={sample.hint}
              onClick={() => onSample(sample.text)}
              disabled={busy}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {parsed && (
        <div className="item-panel__footer">
          <div className="item-panel__footer-actions">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={onAddToStash}
              disabled={!canAddToStash}
              title={canAddToStash ? 'Save this item and its estimated value to your Stash Tracker' : 'Wait for an estimate first'}
            >
              <Boxes size={14} /> {justAdded ? 'Added to stash' : 'Add to stash'}
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={onCopyForCraft}
              title="Copy advanced item text (Ctrl+Alt+C) and open Craft of Exile — paste it into Import an item"
            >
              <Copy size={14} /> Craft of Exile
            </button>
          </div>
          <div className="item-panel__links">
            {buildLookupLinks(parsed).map((link) => (
              <a
                key={link.id}
                className="text-link"
                href={link.url}
                target="_blank"
                rel="noreferrer noopener"
                title={link.detail}
              >
                {link.kind === 'wiki'
                  ? parsed.game === 'poe2'
                    ? 'PoE2 Wiki'
                    : 'PoE Wiki'
                  : link.shortLabel}{' '}
                <ExternalLink size={11} />
              </a>
            ))}
          </div>
        </div>
      )}

      {parsed?.warning && !parseError && (
        <div className="item-panel__warning">
          <Info size={13} /> {parsed.warning}
        </div>
      )}
    </div>
  );
}

// ───────────────────────────── Profile bar ─────────────────────────────

function ProfileBar({
  profile,
  listingType,
  busy,
  isDirty,
  onProfile,
  onListingType,
  onRefresh,
}: {
  profile: ProfileId;
  listingType: ListingType;
  busy: boolean;
  isDirty: boolean;
  onProfile: (profile: ProfileId) => void;
  onListingType: (type: ListingType) => void;
  onRefresh: () => void;
}) {
  const activeProfile = PROFILES.find((p) => p.id === profile);
  return (
    <div className="profile-bar">
      <div className="profile-tabs" role="tablist" aria-label="Pricing profile">
        {PROFILES.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={profile === p.id}
            className={cx('profile-tab', profile === p.id && 'is-active')}
            onClick={() => onProfile(p.id)}
            disabled={busy}
            title={p.hint}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="profile-bar__right">
        {isDirty && <span className="unsaved-dot">unsaved edits</span>}
        <div className="segmented" role="group" aria-label="Seller listing type">
          {LISTING_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={cx('segmented__btn', listingType === t.id && 'is-active')}
              onClick={() => onListingType(t.id)}
              disabled={busy}
              title={t.hint}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="icon-btn" onClick={onRefresh} disabled={busy} title={`Re-run search (${activeProfile?.hint ?? ''})`}>
          <RefreshCw size={15} className={cx(busy && 'spin')} />
        </button>
      </div>
    </div>
  );
}

// ───────────────────────────── Estimate panel ─────────────────────────────

function ReliabilityPill({ reliability, confidence }: { reliability: string; confidence: number }) {
  const label = reliability === 'high' ? 'High confidence' : reliability === 'medium' ? 'Medium confidence' : 'Low confidence';
  return (
    <span className={cx('reliability', `reliability--${reliability}`)} title={`Model-free confidence score: ${confidence}/100`}>
      <span className="reliability__dot" />
      {label} · {confidence}%
    </span>
  );
}

function EstimatePanel({
  parsed,
  mismatch,
  busy,
  stage,
  error,
  estimate,
  overview,
  overviewLoading,
  overviewError,
  exchangeItem,
  checkingCurrency,
  total,
  filteredCount,
  onRetry,
  onRefreshOverview,
  onSwitchGame,
  onOpenExchange,
  onSelectProfile,
  onRefresh,
}: {
  parsed: ParsedItem | null;
  mismatch: boolean;
  busy: boolean;
  stage: string;
  error: string | null;
  estimate: ReturnType<typeof usePriceCheck>['estimate'];
  overview: ExchangeOverview | null;
  overviewLoading: boolean;
  overviewError: string | null;
  exchangeItem: ReturnType<typeof usePriceCheck>['exchangeItem'];
  checkingCurrency: boolean;
  total: number | null;
  filteredCount: number;
  onRetry: () => void;
  onRefreshOverview: () => void;
  onSwitchGame: () => void;
  onOpenExchange: () => void;
  onSelectProfile: (profile: ProfileId) => void;
  onRefresh: () => void;
}) {
  if (!parsed) {
    return (
      <div className="panel estimate-panel estimate-panel--empty">
        <EmptyState
          icon={<Activity size={26} />}
          title="Your live estimate appears here"
          description="Check a rare, unique, gem or currency item. Exile Trader builds the trade query, reads live listings, trims outliers and shows which modifiers move the price."
        />
      </div>
    );
  }

  if (mismatch) {
    return (
      <div className="panel estimate-panel">
        <div className="notice notice--warn notice--wide">
          <Info size={18} />
          <div>
            <strong>This item belongs to {GAMES[parsed.game].short}</strong>
            <p>Switch the workspace to load the right league and exchange rates.</p>
          </div>
          <button type="button" className="btn btn--gold btn--sm" onClick={onSwitchGame}>
            Switch to {GAMES[parsed.game].short}
          </button>
        </div>
      </div>
    );
  }

  if (!checkingCurrency && overviewError && !overview) {
    return (
      <div className="panel estimate-panel">
        <div className="notice notice--error notice--wide">
          <AlertTriangle size={18} />
          <div>
            <strong>Exchange rates are unavailable</strong>
            <p>{overviewError}</p>
          </div>
          <button type="button" className="btn btn--outline btn--sm" onClick={onRefreshOverview}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const stageText =
    stage === 'parsing'
      ? 'Reading the item and matching modifiers to trade stats…'
      : stage === 'searching'
        ? 'Searching the official trade market…'
        : stage === 'fetching'
          ? 'Fetching and pricing live listings…'
          : 'Loading live exchange rates…';

  if (busy && parsed.game === overview?.game) {
    return (
      <div className="panel estimate-panel estimate-panel--loading">
        <div className="estimate-loading">
          <Spinner size={22} />
          <div>
            <div className="estimate-loading__title">{stageText}</div>
            <div className="estimate-loading__sub">
              {stage === 'parsing'
                ? 'The trade stat table is downloaded once per game and cached for the session.'
                : 'One request to search, one to fetch prices. Rate limits are tracked for you.'}
            </div>
          </div>
        </div>
        <div className="skeleton skeleton--hero" />
        <div className="skeleton-row">
          <div className="skeleton skeleton--pill" />
          <div className="skeleton skeleton--pill" />
          <div className="skeleton skeleton--pill" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel estimate-panel">
        <div className="notice notice--error notice--wide">
          <AlertTriangle size={18} />
          <div>
            <strong>Could not finish the price check</strong>
            <p>{error}</p>
            <p className="notice__hint">
              Trade limits reset automatically — usually within a minute, or a few minutes after a burst of checks. If the trade
              site shows a bot check, open pathofexile.com/trade in your browser, complete it, then retry.
            </p>
          </div>
          <button type="button" className="btn btn--gold btn--sm" onClick={onRetry}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (checkingCurrency) {
    if (!estimate || !exchangeItem || !overview) {
      if (overviewLoading) {
        return (
          <div className="panel estimate-panel estimate-panel--loading">
            <div className="estimate-loading">
              <Spinner size={22} />
              <div>
                <div className="estimate-loading__title">Loading live Currency Exchange rates…</div>
                <div className="estimate-loading__sub">Currency items are priced from the exchange instead of trade listings.</div>
              </div>
            </div>
            <div className="skeleton skeleton--hero" />
          </div>
        );
      }
      return (
        <div className="panel estimate-panel">
          <EmptyState
            icon={<SearchX size={24} />}
            title="Not on the Currency Exchange"
            description={
              <>
                <strong>{parsed.baseType}</strong> is a currency item, but no live exchange rate was found for it in{' '}
                {overviewError ? 'the loaded league' : 'this league'}. Use Market to search listings for it.
              </>
            }
          >
            <button type="button" className="btn btn--outline btn--sm" onClick={onRefreshOverview} disabled={overviewLoading}>
              <RefreshCw size={14} /> Refresh rates
            </button>
          </EmptyState>
        </div>
      );
    }

    const qty = parsed.stackSize?.current ?? 1;
    const cur = estimate.displayCurrency;
    const amount = estimate.amountDisplay ?? 0;
    const unit = estimate.unitPrimary ?? 0;
    const change = estimate.changePercent ?? 0;
    const primary = overview.primary;
    const unitInDisplay =
      qty > 1 ? null : amount;
    const unitLabel = shortCurrency(exchangeItem.id);
    const ownId = normalizeCurrencyId(exchangeItem.id);
    const conversions: string[] = [];
    for (const key of [primary, overview.secondary, 'chaos', 'exalted', 'divine'].filter(
      (v, i, arr) => v && arr.indexOf(v) === i,
    )) {
      if (normalizeCurrencyId(key) === ownId) continue;
      const perUnit = primaryToCurrency(exchangeItem.primaryValue, key, overview);
      if (perUnit != null && perUnit > 0) {
        conversions.push(`1 ${unitLabel} = ${formatAmount(perUnit)} ${shortCurrency(key)}`);
      }
    }
    return (
      <div className="panel estimate-panel estimate-panel--exchange">
        <div className="estimate-top">
          <div>
            <span className="eyebrow">
              <Sparkles size={12} /> Currency Exchange rate
            </span>
            <div className="estimate-main">
              <span className="estimate-main__value">{formatAmount(amount)}</span>
              <span className="estimate-main__cur">{shortCurrency(cur)}</span>
            </div>
            <div className="estimate-sub">
              {qty > 1 ? `${qty} × ${currencyTitle(parsed.baseType)} · ` : ''}
              ≈ {formatAmount(estimate.amountPrimary)} {shortCurrency(primary)}
              {unitInDisplay != null && cur !== primary ? ` · 1 ${shortCurrency(exchangeItem.id)} = ${formatAmount(unitInDisplay)} ${shortCurrency(cur)}` : ''}
            </div>
          </div>
          <div className="estimate-side">
            <ReliabilityPill reliability={estimate.reliability} confidence={estimate.confidence} />
            <div className="estimate-change">
              <span className={cx('trend', change >= 0 ? 'trend--up' : 'trend--down')}>
                {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {formatSignedPercent(change)} · 7d
              </span>
            </div>
          </div>
        </div>

        <div className="exchange-estimate-grid">
          <div className="exchange-chart">
            <div className="exchange-chart__head">
              <span>7-day trend</span>
              <span className="muted">{exchangeItem.category ?? 'Currency'}</span>
            </div>
            <Sparkline data={estimate.sparkline ?? []} width={220} height={52} />
          </div>
          <div className="exchange-conversions">
            {conversions.slice(0, 4).map((line) => (
              <span key={line}>{line}</span>
            ))}
          </div>
          <div className="estimate-actions">
            <button type="button" className="btn btn--gold" onClick={onOpenExchange}>
              Open in Exchange <ArrowUpRight size={14} />
            </button>
            <button type="button" className="btn btn--outline" onClick={onRefresh}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>
        <p className="estimate-note">{estimate.note}</p>
      </div>
    );
  }

  if (!estimate) {
    if (stage === 'done' && total === 0) {
      return (
        <div className="panel estimate-panel">
          <EmptyState
            icon={<SearchX size={26} />}
            title="No listings matched this search"
            description={
              <>
                {filteredCount > 0
                  ? 'The enabled modifiers are too strict for the current league. Try the Broad profile or uncheck a few modifiers.'
                  : 'Try a broader base type or switch the profile to Quick Price.'}
              </>
            }
          >
            <button type="button" className="btn btn--gold btn--sm" onClick={() => onSelectProfile('broad')}>
              Try Broad profile
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => onSelectProfile('quick')}>
              Reset to Quick Price
            </button>
          </EmptyState>
        </div>
      );
    }
    return (
      <div className="panel estimate-panel">
        <EmptyState
          icon={<Activity size={26} />}
          title="Waiting for live listings"
          description="Results will appear here as soon as the trade search returns."
        />
      </div>
    );
  }

  const cur = estimate.displayCurrency;
  const primary = overview?.primary ?? cur;
  // Step down to a readable currency for small amounts (div -> chaos -> exalted -> regal).
  const adaptive = adaptivePrice(estimate.amountPrimary, cur, overview);
  const shownCurrency = adaptive?.currency ?? cur;
  const amount = adaptive?.amount ?? (estimate.amountDisplay ?? 0);
  const low = (overview ? priceInCurrency(estimate.lowPrimary, shownCurrency, overview)?.amount : null) ?? estimate.lowDisplay ?? 0;
  const high = (overview ? priceInCurrency(estimate.highPrimary, shownCurrency, overview)?.amount : null) ?? estimate.highDisplay ?? 0;
  const markerPos =
    high > low ? Math.min(100, Math.max(0, ((amount - low) / (high - low)) * 100)) : 50;
  const showConverted = normalizeCurrencyId(shownCurrency) !== normalizeCurrencyId(primary);
  const impacts = estimate.modImpacts ?? [];

  return (
    <div className="panel estimate-panel">
      <div className="estimate-top">
        <div>
          <span className="eyebrow">
            <Activity size={12} /> Live market estimate
          </span>
          <div className="estimate-main">
            <span className="estimate-main__value">{formatAmount(amount)}</span>
            <span className="estimate-main__cur">{shortCurrency(shownCurrency)}</span>
          </div>
          <div className="estimate-sub">
            {showConverted && (
              <>
                ≈ {formatAmount(estimate.amountPrimary)} {shortCurrency(primary)} ·{' '}
              </>
            )}
            median of {estimate.usedSampleSize} of {estimate.sampleSize} live listings
          </div>
        </div>
        <div className="estimate-side">
          <ReliabilityPill reliability={estimate.reliability} confidence={estimate.confidence} />
          <div className="estimate-updated">
            <span className={cx('status-dot', 'online')} /> Live listing data
          </div>
        </div>
      </div>

      <div className="estimate-range">
        <div className="estimate-range__labels">
          <span>
            <em>Low</em> {formatAmount(low)} {shortCurrency(shownCurrency)}
          </span>
          <span className="estimate-range__tip">Typical range (20th–80th percentile)</span>
          <span>
            <em>High</em> {formatAmount(high)} {shortCurrency(shownCurrency)}
          </span>
        </div>
        <div className="range-track" aria-hidden="true">
          <div className="range-track__fill" />
          <div className="range-track__marker" style={{ left: `${markerPos}%` }} />
        </div>
      </div>

      {impacts.length > 0 ? (
        <div className="impact-block">
          <div className="impact-block__head">
            <span className="impact-block__title">What moves the price</span>
            <span className="hint">Observed across current listings · factor vs. listings without the mod</span>
          </div>
          <div className="impact-grid">
            {impacts.map((impact) => (
              <ImpactRow key={impact.text} impact={impact} />
            ))}
          </div>
        </div>
      ) : (
        <div className="impact-empty">
          <Info size={13} /> Not enough listings with and without the selected modifiers to isolate modifier impact yet.
        </div>
      )}
      <p className="estimate-note">{estimate.note}</p>
    </div>
  );
}

function ImpactRow({ impact }: { impact: ModImpact }) {
  const up = impact.factor >= 1;
  const magnitude = Math.min(50, Math.abs(Math.log2(impact.factor)) * 26);
  const label = `${impact.text} — ×${impact.factor.toFixed(2)} (${impact.withCount} with, ${impact.withoutCount} without, ${impact.confidence} confidence)`;
  return (
    <div className="impact-row" title={label}>
      <div className="impact-row__label">{impact.text}</div>
      <div className="impact-row__bar">
        <span className="impact-row__baseline" />
        <span
          className={cx('impact-row__fill', up ? 'is-up' : 'is-down')}
          style={up ? { left: '50%', width: `${magnitude}%` } : { right: '50%', width: `${magnitude}%` }}
        />
      </div>
      <div className={cx('impact-row__factor', up ? 'is-up' : 'is-down')}>
        ×{impact.factor >= 10 ? impact.factor.toFixed(0) : impact.factor.toFixed(2)}
      </div>
    </div>
  );
}

// ───────────────────────────── Filters panel ─────────────────────────────

function FiltersPanel({
  filters,
  unmatched,
  profile,
  stage,
  isDirty,
  busy,
  onUpdate,
  onSearch,
  onResetProfile,
}: {
  filters: StatFilter[];
  unmatched: ReturnType<typeof usePriceCheck>['unmatched'];
  profile: ProfileId;
  stage: string;
  isDirty: boolean;
  busy: boolean;
  onUpdate: (key: string, patch: Partial<StatFilter>) => void;
  onSearch: () => void;
  onResetProfile: () => void;
}) {
  const enabledCount = filters.filter((f) => f.enabled).length;
  const profileMeta = PROFILES.find((p) => p.id === profile);

  return (
    <aside className="panel filters-panel">
      <div className="panel__head panel__head--tight">
        <div>
          <span className="eyebrow">Trade query</span>
          <h2>Modifiers</h2>
        </div>
        <span className="count-badge" title={`${enabledCount} of ${filters.length} modifiers enabled`}>
          {enabledCount}/{filters.length} on
        </span>
      </div>

      {isDirty && (
        <button type="button" className="btn btn--gold btn--block apply-btn" onClick={onSearch} disabled={busy}>
          {busy ? <Spinner size={14} /> : <Check size={15} />}
          {busy ? 'Searching…' : 'Apply changes & search'}
        </button>
      )}

      <div className="filters-toolbar">
        <button type="button" className="text-btn" onClick={onResetProfile} disabled={busy} title={profileMeta?.hint}>
          <RotateCcw size={12} /> Reset to {profileMeta?.label ?? profile}
        </button>
        {isDirty && <span className="unsaved-dot">unsaved</span>}
      </div>

      {profile === 'crafting' ? (
        <EmptyState
          className="empty-state--compact"
          icon={<Search size={20} />}
          title="Crafting base search"
          description="Modifiers are ignored in this profile. Exile Trader searches the base type only — non-unique bases in PoE 1, and the current rarity in PoE 2."
        />
      ) : filters.length === 0 ? (
        <EmptyState
          className="empty-state--compact"
          icon={<Search size={20} />}
          title="No modifier filters"
          description="No modifier could be matched to the official trade stat table. The search still uses the item name, base type, rarity and item level."
        />
      ) : (
        <div className="filter-list">
          {filters.map((filter) => (
            <FilterRow key={filter.key} filter={filter} onUpdate={onUpdate} />
          ))}
        </div>
      )}

      {unmatched.length > 0 && profile !== 'crafting' && (
        <details className="unmatched">
          <summary>
            {unmatched.length} mod{unmatched.length === 1 ? '' : 's'} not available as a trade stat
          </summary>
          <ul>
            {unmatched.map((m, i) => (
              <li key={`${m.text}-${i}`}>
                <span className="tag">{KIND_LABEL[m.kind] ?? m.kind}</span>
                <span>{m.text}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="filters-footnote">
        <Info size={12} /> Pseudo filters sum similar modifiers (for example, all elemental resistances). Untick one to search
        for a specific modifier instead. Physical DPS / Elemental DPS and Armour / Evasion Rating / Energy Shield / Chance to
        Block options at the bottom are off by default — ticking one searches immediately with that calculated threshold and
        updates the trade-site link. Values start at ~85% of the roll; edit min/max freely then press Apply.
      </div>
    </aside>
  );
}

function FilterRow({
  filter,
  onUpdate,
}: {
  filter: StatFilter;
  onUpdate: (key: string, patch: Partial<StatFilter>) => void;
}) {
  const hasValue = filter.value != null;
  const setNumber = (field: 'min' | 'max', raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      onUpdate(filter.key, { [field]: undefined });
      return;
    }
    const n = Number(trimmed);
    if (Number.isFinite(n)) onUpdate(filter.key, { [field]: n });
  };
  return (
    <div
      className={cx(
        'filter-row',
        filter.enabled && 'is-on',
        filter.pseudo && 'is-pseudo',
        filter.derived && 'is-derived',
      )}
    >
      <div className="filter-row__top">
        <input
          type="checkbox"
          className="checkbox"
          checked={filter.enabled}
          onChange={(e) => onUpdate(filter.key, { enabled: e.target.checked })}
          aria-label={`Enable ${filter.text}`}
          title={
            filter.derived
              ? filter.enabled
                ? 'Exclude this threshold and search again'
                : 'Include this threshold and search immediately'
              : undefined
          }
        />
        <div className="filter-row__textwrap">
          <div
            className="filter-row__text"
            title={filter.derived ? `${filter.text} — ${filter.contributors?.join(' ') ?? 'calculated from item'}` : filter.text}
          >
            {filter.pseudo && <span className="tag tag--pseudo">PSEUDO</span>}
            {filter.tier && <span className="tag tag--tier">{filter.tier}</span>}
            {!filter.pseudo && filter.kind !== 'explicit' && (
              <span className="tag">{KIND_LABEL[filter.kind] ?? filter.kind}</span>
            )}
            <span>{filter.pseudo ? filter.text.split(':')[0] : filter.text}</span>
            {filter.derived && filter.value != null && (
              <span
                className="tag tag--calc"
                title="Calculated from the item's shown damage (quality and local modifiers already included) × attacks per second, before tolerance scaling. The min box starts at the profile percentage of this value."
              >
                = {formatDerivedValue(filter.value)}
              </span>
            )}
          </div>
          {filter.pseudo && filter.contributors && (
            <div className="filter-row__contrib" title={filter.contributors.join(' + ')}>
              {filter.contributors.join(' + ')}
            </div>
          )}
        </div>
      </div>
      {hasValue && (
        <div className="filter-row__inputs">
          <label>
            <span>min</span>
            <input
              type="number"
              inputMode="decimal"
              value={filter.min ?? ''}
              placeholder="—"
              onChange={(e) => setNumber('min', e.target.value)}
              onFocus={(e) => e.target.select()}
              onContextMenu={(e) => {
                e.preventDefault();
                setNumber('min', '');
              }}
              title="Minimum value (right-click to clear)"
            />
          </label>
          <label>
            <span>max</span>
            <input
              type="number"
              inputMode="decimal"
              value={filter.max ?? ''}
              placeholder="—"
              onChange={(e) => setNumber('max', e.target.value)}
              onFocus={(e) => e.target.select()}
              onContextMenu={(e) => {
                e.preventDefault();
                setNumber('max', '');
              }}
              title="Maximum value (right-click to clear)"
            />
          </label>
          {!filter.derived && (
            <span className="filter-row__weight" title={`Priority weight: ${Math.round(filter.weight)} (used to pick the default filters)`}>
              w{Math.round(filter.weight)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ───────────────────────────── Results panel ─────────────────────────────

function ResultsPanel({
  parsed,
  listings,
  total,
  queryId,
  tradeUrl,
  displayCurrency,
  overview,
  busy,
  stage,
  error,
  rateLimit,
  isDirty,
  hasMore,
  checkingCurrency,
  exchangeItem,
  estimate,
  compact,
  onWhisper,
  onLoadMore,
  onOpenExchange,
  onBroad,
  onRetry,
  onCopyLink,
}: {
  parsed: ParsedItem | null;
  listings: ReturnType<typeof usePriceCheck>['priced'];
  total: number | null;
  queryId: string | null;
  tradeUrl: string | null;
  displayCurrency: string;
  overview: ExchangeOverview | null;
  busy: boolean;
  stage: string;
  error: string | null;
  rateLimit: ReturnType<typeof usePriceCheck>['rateLimit'];
  isDirty: boolean;
  hasMore: boolean;
  checkingCurrency: boolean;
  exchangeItem: ReturnType<typeof usePriceCheck>['exchangeItem'];
  estimate: ReturnType<typeof usePriceCheck>['estimate'];
  compact: boolean;
  onWhisper: (listing: Parameters<typeof ListingCard>[0]['listing']) => void;
  onLoadMore: () => void;
  onOpenExchange: () => void;
  onBroad: () => void;
  onRetry: () => void;
  onCopyLink: (url: string) => void;
}) {
  if (checkingCurrency) {
    const change = estimate?.changePercent ?? 0;
    return (
      <section className="panel results-panel">
        <div className="panel__head">
          <div>
            <span className="eyebrow">Currency Exchange</span>
            <h2>{exchangeItem ? currencyTitle(exchangeItem.name) : 'Currency item'}</h2>
          </div>
          {exchangeItem && (
            <span className={cx('trend', change >= 0 ? 'trend--up' : 'trend--down')}>
              {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {formatSignedPercent(change)} · 7d
            </span>
          )}
        </div>
        <div className="currency-quick">
          <p>
            Currency items are priced from the live Currency Exchange. Open the Exchange view to compare bulk offers, convert
            amounts and browse 7-day trends for every currency in the league.
          </p>
          {overview && exchangeItem && (
            <div className="currency-quick__rows">
              <div>
                <span>Price in {shortCurrency(overview.primary)}</span>
                <strong>
                  {formatAmount(exchangeItem.primaryValue)} {shortCurrency(overview.primary)}
                </strong>
              </div>
              <div>
                <span>Traded volume (24h, {shortCurrency(overview.primary)})</span>
                <strong>{formatAmount(exchangeItem.volumePrimaryValue)}</strong>
              </div>
              <div>
                <span>Most traded pair</span>
                <strong>
                  {exchangeItem.maxVolumeCurrency
                    ? `${shortCurrency(exchangeItem.maxVolumeCurrency)}${exchangeItem.maxVolumeRate != null ? ` · ${formatAmount(exchangeItem.maxVolumeRate)}` : ''}`
                    : '—'}
                </strong>
              </div>
            </div>
          )}
          <div className="currency-quick__actions">
            <button type="button" className="btn btn--gold" onClick={onOpenExchange}>
              Open in Exchange <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel results-panel">
      <div className="panel__head results-head">
        <div>
          <span className="eyebrow">Live listings</span>
          <h2>
            {total != null ? `${formatAmount(total)} match${total === 1 ? '' : 'es'}` : 'Market results'}
            {listings.length > 0 && total != null && listings.length < total && (
              <span className="results-head__shown"> · showing {listings.length}</span>
            )}
          </h2>
        </div>
        <div className="results-head__right">
          <RateLimitBadge info={rateLimit} />
          {tradeUrl && (
            <>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onCopyLink(tradeUrl!)}
                title="Copy trade site link"
              >
                <Copy size={13} /> Copy link
              </button>
              <a
                className="btn btn--outline btn--sm trade-link-btn"
                href={tradeUrl}
                target="_blank"
                rel="noreferrer noopener"
                title={`Open this exact search on the ${parsed?.game === 'poe2' ? 'PoE 2' : 'PoE 1'} trade site`}
              >
                <ExternalLink size={14} /> Open on {parsed?.game === 'poe2' ? 'PoE 2' : 'PoE 1'} trade site
              </a>
            </>
          )}
        </div>
      </div>

      {busy && listings.length === 0 && (
        <div className="listing-skeletons" aria-label="Loading listings">
          {[0, 1, 2, 3].map((i) => (
            <div className="skeleton skeleton--listing" key={i} />
          ))}
        </div>
      )}

      {!busy && listings.length === 0 && stage === 'error' && (
        <EmptyState
          icon={<AlertTriangle size={24} />}
          title="Results unavailable"
          description={error ?? 'The trade search failed.'}
        >
          <button type="button" className="btn btn--gold btn--sm" onClick={onRetry}>
            <RefreshCw size={14} /> Retry
          </button>
        </EmptyState>
      )}

      {!busy && listings.length === 0 && stage === 'done' && !error && (
        <EmptyState
          icon={<SearchX size={24} />}
          title={total === 0 ? 'No listings matched' : 'No priced listings returned'}
          description={
            total === 0
              ? 'Loosen the filters or switch to the Broad profile to see comparable items.'
              : 'Listings came back without usable prices. Refresh or open the search on the trade site.'
          }
        >
          {tradeUrl ? (
            <a
              className="btn btn--outline btn--sm trade-link-btn"
              href={tradeUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              <ExternalLink size={14} /> Open on {parsed?.game === 'poe2' ? 'PoE 2' : 'PoE 1'} trade site
            </a>
          ) : (
            <button type="button" className="btn btn--outline btn--sm" onClick={onBroad}>
              Try Broad profile
            </button>
          )}
        </EmptyState>
      )}

      {listings.length > 0 && (
        <>
          <div className="listing-summary">
            <span>Lowest price first</span>
            {isDirty && <span className="unsaved-dot">filters changed — search again to update</span>}
            {parsed?.category === 'gem' && <span className="mini-badge">gem level {parsed.gemLevel ?? '?'}</span>}
          </div>
          <div className={cx('listing-list', compact && 'listing-list--compact')}>
            {listings.map((listing, index) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                displayCurrency={displayCurrency}
                overview={overview}
                onWhisper={onWhisper}
                compact={compact}
                rank={index + 1}
              />
            ))}
          </div>
          {hasMore && (
            <div className="listing-more">
              <button type="button" className="btn btn--outline btn--sm" onClick={onLoadMore}>
                Load more listings
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
