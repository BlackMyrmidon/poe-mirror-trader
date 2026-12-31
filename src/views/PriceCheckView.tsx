import { useEffect, useState } from 'react';
import { copyText, readClipboardText, sendToGame } from '../lib/clipboard';
import { copyItemForCraftOfExile, looksLikeAdvancedItemText } from '../lib/craft';
import { addTrackedStashItem } from '../lib/stash';
import { offerFromListing, addOffer } from '../lib/tracker';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';
import { usePriceCheck } from '../state/PriceCheckContext';
import { ComparePanel } from './price-check/ComparePanel';
import { EstimatePanel } from './price-check/EstimatePanel';
import { FiltersPanel } from './price-check/FiltersPanel';
import { ItemPanel } from './price-check/ItemPanel';
import { PriceHistoryPanel } from './price-check/PriceHistoryPanel';
import { ProfileBar } from './price-check/ProfileBar';
import { ResultsPanel } from './price-check/ResultsPanel';

export function PriceCheckView() {
  const app = useApp();
  const { pushToast } = useToast();
  const pc = usePriceCheck();
  const [showInput, setShowInput] = useState(false);
  const [draft, setDraft] = useState('');
  const [justAdded, setJustAdded] = useState(false);

  const parsed = pc.parsed;
  const activeOverview = parsed && app.overview && app.overview.game === parsed.game ? app.overview : null;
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
      pushToast('Clipboard is empty. Copy an item in-game first (Ctrl + C).', 'warning', 'Nothing to paste');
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
      pushToast('This listing has no whisper or price attached.', 'warning');
      return;
    }
    const league = app.leagueFor(parsed.game);
    const offer = offerFromListing(listing, parsed.game, league);
    const result = await sendToGame(offer.message);
    if (result === 'sent') {
      addOffer(offer);
      pushToast(`Whispered ${listing.account.ign || listing.account.name}.`, 'success', 'Whisper sent');
    } else if (result === 'copied') {
      addOffer(offer);
      pushToast('Whisper copied to clipboard. The desktop app pastes and sends it for you.', 'info', 'Whisper copied');
    } else {
      pushToast('Could not copy the whisper. Check clipboard permissions.', 'error');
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
    pushToast(
      `Added ${qty > 1 ? `${qty} × ` : ''}${parsed.name || parsed.baseType} to Stash Tracker.`,
      'success',
      'Added to stash',
    );
  };

  const copyForCraft = async () => {
    if (!parsed) return;
    const { copied, url } = await copyItemForCraftOfExile(parsed.rawText, parsed.game);
    if (!copied) {
      pushToast('Could not copy the item text to the clipboard.', 'error', 'Craft of Exile');
      return;
    }
    if (looksLikeAdvancedItemText(parsed.rawText) || parsed.mods.length === 0) {
      pushToast(
        `Copied advanced item text — paste it into Craft of Exile → Import an item at ${url.replace(/^https?:\/\//, '').split('?')[0]}.`,
        'success',
        'Craft of Exile',
      );
    } else {
      pushToast(
        'Copied item text, but it looks like a plain Ctrl+C copy. Hover the item in-game and press Ctrl+D (now uses Ctrl+Alt+C) for a Craft of Exile-compatible copy.',
        'warning',
        'Craft of Exile',
      );
    }
  };

  const activeOverviewForCurrency = pc.currencyOverview ?? activeOverview;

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
            onSample={(text) => pc.checkItem(text, { recordHistory: false })}
            onClear={pc.clear}
            onAddToStash={addToStash}
            onCopyForCraft={() => void copyForCraft()}
            currentGame={app.game}
            onSwitchGame={() => parsed && app.setGame(parsed.game)}
          />
          <PriceHistoryPanel />
        </section>

        <section className="pc-col pc-col--main">
          {parsed && !pc.checkingCurrency && (
            <ProfileBar
              game={parsed.game}
              profile={pc.profile}
              listingType={pc.listingType}
              listingAge={pc.listingAge}
              priceMin={pc.priceMin}
              priceMax={pc.priceMax}
              priceCurrency={pc.priceCurrency}
              busy={busy}
              isDirty={pc.isDirty}
              onProfile={(p) => void pc.selectProfile(p)}
              onListingType={(t) => void pc.selectListingType(t)}
              onListingAge={(age) => void pc.selectListingAge(age)}
              onPriceRange={(min, max, currency) => void pc.selectPriceRange(min, max, currency)}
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
            overviewLoading={app.overviewLoading || pc.currencyLookupLoading}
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

          <ComparePanel />

          <div className="pc-main-columns">
            {!pc.checkingCurrency && (
              <FiltersPanel
                filters={pc.filters}
                unmatched={pc.unmatched}
                profile={pc.profile}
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
                pushToast(ok ? 'Trade link copied.' : 'Could not copy link.', ok ? 'success' : 'error');
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
