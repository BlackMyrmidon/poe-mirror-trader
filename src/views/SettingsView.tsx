import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  EyeOff,
  Gamepad2,
  Info,
  Keyboard,
  LogIn,
  LogOut,
  MessageSquareText,
  MonitorUp,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Wrench,
} from 'lucide-react';
import { HotkeyInput } from '../components/HotkeyInput';
import {
  DEFAULT_SETTINGS,
  DEFAULT_RULES,
  DEFAULT_TRADE_MESSAGE_TEMPLATES,
  GAMES,
  PROFILES,
  RELEASES_URL,
} from '../core/constants';
import { cx, displayOptionsFor, displayCurrencyLabel, shortCurrency } from '../core/format';
import { hotkeyParts, normalizeHotkey, validateHotkeys, type HotkeyBinding } from '../core/hotkeys';
import type { AppSettings, GameId, MacroItem, ProfileId, TradeMessageTemplateKey } from '../core/types';
import { defaultMacros } from '../core/whisper';
import { api } from '../lib/api';
import { desktop } from '../lib/desktop';
import { readStored } from '../lib/storage';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';
import { useTradeAuth } from '../state/TradeAuthContext';

const TRADE_MESSAGE_FIELDS: Array<{ key: TradeMessageTemplateKey; label: string; ariaLabel: string }> = [
  { key: 'invite', label: 'Invite buyer', ariaLabel: 'Invite message template' },
  { key: 'myHideout', label: 'My Hideout (own hideout)', ariaLabel: 'My Hideout message template' },
  { key: 'sellerHideout', label: 'Seller Hideout (outgoing)', ariaLabel: 'Seller Hideout message template' },
  { key: 'trade', label: 'Trade with player', ariaLabel: 'Trade message template' },
  {
    key: 'stillInterested',
    label: 'Still interested? (incoming buyer)',
    ariaLabel: 'Still interested message template',
  },
  { key: 'stillAvailable', label: 'Still available? (outgoing seller)', ariaLabel: 'Still available message template' },
  { key: 'thankBuyer', label: 'Thank buyer (after sale)', ariaLabel: 'Thank buyer message template' },
  { key: 'thankSeller', label: 'Thank seller (after purchase)', ariaLabel: 'Thank seller message template' },
  { key: 'whisperAgain', label: 'Whisper again (outgoing)', ariaLabel: 'Whisper again message template' },
  { key: 'alreadySold', label: 'Already sold (auto-reply)', ariaLabel: 'Already sold auto-reply template' },
];

export function SettingsView() {
  const app = useApp();
  const { settings, updateSettings, game, settingsSection, setSettingsSection } = app;
  const { pushToast } = useToast();
  const { tradeAuth, loginTradeSite, logoutTradeSite, refreshTradeAuth } = useTradeAuth();
  const bridge = desktop();
  const [overlayKey, setOverlayKey] = useState(settings.overlayKey);
  const [priceCheckKey, setPriceCheckKey] = useState(settings.priceCheckKey);
  const [lookupKey, setLookupKey] = useState(settings.lookupKey);
  const [hideoutKey, setHideoutKey] = useState(settings.hideoutKey);
  const [logPath, setLogPath] = useState(settings.clientLogPath);
  const [health, setHealth] = useState<Awaited<ReturnType<typeof api.health>> | null>(null);
  const [desktopInfo, setDesktopInfo] = useState<Awaited<ReturnType<NonNullable<typeof bridge>['getAppInfo']>> | null>(
    null,
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [hotkeysFlash, setHotkeysFlash] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'data'>('general');
  const savedMacros = useMemo(() => readStored<MacroItem[]>('toolbox.macros', defaultMacros()), []);

  useEffect(() => {
    const onOpenSettings = (event: Event) => {
      const section = (event as CustomEvent<string>).detail;
      if (section === 'trading' || section === 'overlay' || section === 'controls') setSettingsSection(section);
      setSettingsTab('general');
    };
    window.addEventListener('poe-mirror-trader:open-settings', onOpenSettings);
    return () => window.removeEventListener('poe-mirror-trader:open-settings', onOpenSettings);
  }, [setSettingsSection]);

  useEffect(() => {
    setOverlayKey(settings.overlayKey);
    setPriceCheckKey(settings.priceCheckKey);
    setLookupKey(settings.lookupKey);
    setHideoutKey(settings.hideoutKey);
    setLogPath(settings.clientLogPath);
  }, [settings.overlayKey, settings.priceCheckKey, settings.lookupKey, settings.hideoutKey, settings.clientLogPath]);

  const refreshInfo = () => {
    api
      .health()
      .then(setHealth)
      .catch(() => undefined);
    bridge
      ?.getAppInfo()
      .then(setDesktopInfo)
      .catch(() => undefined);
  };

  useEffect(() => {
    refreshInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patch = (update: Partial<AppSettings>) => updateSettings(update);

  function updateTradeMessage(key: TradeMessageTemplateKey, value: string) {
    patch({ tradeMessageTemplates: { ...settings.tradeMessageTemplates, [key]: value } });
  }

  const hotkeyBindings: HotkeyBinding[] = [
    { id: 'overlayKey', label: 'Overlay toggle', value: overlayKey },
    { id: 'priceCheckKey', label: 'Price check', value: priceCheckKey },
    { id: 'lookupKey', label: 'Item lookup', value: lookupKey },
    { id: 'hideoutKey', label: 'Hideout teleport', value: hideoutKey },
  ];
  const hotkeyError = validateHotkeys(hotkeyBindings);

  const currentOverlayKey = overlayKey.trim() || DEFAULT_SETTINGS.overlayKey;
  const currentPriceCheckKey = priceCheckKey.trim() || DEFAULT_SETTINGS.priceCheckKey;
  const currentLookupKey = lookupKey.trim() || DEFAULT_SETTINGS.lookupKey;
  const currentHideoutKey = hideoutKey.trim() || DEFAULT_SETTINGS.hideoutKey;
  const builtInHotkeys = [
    { label: 'Overlay toggle', value: currentOverlayKey },
    { label: 'Price check', value: currentPriceCheckKey },
    { label: 'Item lookup', value: currentLookupKey },
    { label: 'Hideout teleport', value: currentHideoutKey },
  ];

  const macroHotkeyRows: HotkeyTableRow[] = savedMacros
    .filter((macro): macro is MacroItem & { hotkey: string } =>
      Boolean(macro.hotkey && macro.hotkey.trim() && macro.text),
    )
    .map((macro) => {
      const hotkey = macro.hotkey.trim();
      const normalized = normalizeHotkey(hotkey);
      const overlap = builtInHotkeys.find((item) => normalizeHotkey(item.value) === normalized)?.label;
      return {
        id: `macro-${macro.id}`,
        combos: [hotkey],
        action: macro.label || macro.text,
        detail: `Sends “${macro.text}” to game chat.${
          overlap ? ` The built-in ${overlap} hotkey takes precedence while both share these keys.` : ''
        }`,
        scope: 'Toolbox macro',
      };
    });

  const allHotkeys: HotkeyTableRow[] = [
    {
      id: 'overlay',
      combos: [currentOverlayKey],
      action: 'Show / hide the overlay HUD',
      detail: 'Registered while Path of Exile or the overlay has focus.',
      scope: 'Desktop',
    },
    {
      id: 'price-check',
      combos: [currentPriceCheckKey],
      action: 'Price check the hovered item',
      detail: 'Copies the item with Ctrl+Alt+C, then opens the overlay with results.',
      scope: 'Desktop',
    },
    {
      id: 'lookup',
      combos: [currentLookupKey],
      action: 'Look up the hovered item',
      detail: 'Opens the Wiki / PoE2DB chooser without starting a price check.',
      scope: 'Desktop',
    },
    {
      id: 'hideout',
      combos: [currentHideoutKey],
      action: 'Travel to your hideout',
      detail: 'Sends /hideout in game chat.',
      scope: 'Desktop',
    },
    {
      id: 'escape',
      combos: ['Esc'],
      action: 'Close the overlay or lookup chooser',
      detail: 'Closes the lookup chooser first; otherwise hides the desktop overlay or closes the preview.',
      scope: 'Overlay',
    },
    {
      id: 'lookup-options',
      combos: ['1', '2', '3'],
      action: 'Open a lookup option',
      detail: 'Wiki page, PoE2DB / PoEDB item page, or class modifiers page.',
      scope: 'Lookup chooser',
    },
    {
      id: 'affix-enter',
      combos: ['Enter'],
      action: 'Apply edited affix ranges in the overlay',
      detail: 'Runs the search when a min / max box has unsaved changes.',
      scope: 'Overlay',
    },
    {
      id: 'preview-close',
      combos: ['Shift+Space'],
      action: 'Close the overlay preview',
      detail: 'Browser preview only; the desktop app toggles the HUD with your overlay hotkey.',
      scope: 'Browser preview',
    },
    {
      id: 'advanced-copy',
      combos: ['Ctrl+Alt+C'],
      action: 'Copy Item (Advanced Descriptions)',
      detail:
        'Path of Exile’s shortcut, sent automatically by the price-check and lookup hotkeys and the Craft of Exile button.',
      scope: 'In game',
    },
    {
      id: 'plain-copy',
      combos: ['Ctrl+C'],
      action: 'Copy item text',
      detail:
        'Paste into Price Check or Map Check. Plain copies lack the tier and roll metadata Craft of Exile requires.',
      scope: 'In game',
    },
    ...macroHotkeyRows,
  ];

  function resetHotkeyDefaults() {
    setOverlayKey(DEFAULT_SETTINGS.overlayKey);
    setPriceCheckKey(DEFAULT_SETTINGS.priceCheckKey);
    setLookupKey(DEFAULT_SETTINGS.lookupKey);
    setHideoutKey(DEFAULT_SETTINGS.hideoutKey);
  }

  async function applyHotkeys() {
    if (hotkeyError) {
      pushToast(hotkeyError, 'error', 'Check your hotkeys');
      return;
    }
    const next = {
      overlayKey: overlayKey.trim(),
      priceCheckKey: priceCheckKey.trim(),
      lookupKey: lookupKey.trim(),
      hideoutKey: hideoutKey.trim(),
    };
    patch(next);
    if (!bridge) {
      pushToast(
        'Hotkeys saved for the desktop app. Run PoE Mirror Trader as a desktop app to use them.',
        'info',
        'Saved for browser preview',
      );
      return;
    }
    try {
      await bridge.configure(next);
      setHotkeysFlash(true);
      window.setTimeout(() => setHotkeysFlash(false), 2200);
      pushToast('Desktop hotkeys updated.', 'success', 'Hotkeys applied');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not apply hotkeys.', 'error');
    }
  }

  async function applyDesktop() {
    patch({ clientLogPath: logPath.trim() });
    if (!bridge) {
      pushToast('Saved. Client.txt watching is active in the desktop app.', 'info', 'Saved for browser preview');
      return;
    }
    try {
      const res = await bridge.configure({
        clientLogPath: logPath.trim(),
        autoDetectLog: settings.autoDetectLog,
        closeOverlayOnBlur: settings.closeOverlayOnBlur,
      });
      const info = await bridge.getAppInfo();
      setDesktopInfo(info);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 2200);
      pushToast(
        res.logFound
          ? `Settings applied. Watching ${res.logPath}.`
          : 'Settings applied. Client.txt was not found automatically — set the log path manually if you want trade tracking.',
        res.logFound ? 'success' : 'warning',
        'Desktop settings applied',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not apply desktop settings.', 'error');
    }
  }

  async function setDisplayCurrency(target: GameId, currency: string) {
    updateSettings({ displayCurrency: { ...settings.displayCurrency, [target]: currency } });
  }

  return (
    <div className="settings-view">
      <div className="settings-tabs" role="tablist" aria-label="Settings sections">
        <button
          type="button"
          role="tab"
          aria-selected={settingsTab === 'general'}
          className={cx('settings-tab', settingsTab === 'general' && 'is-active')}
          onClick={() => setSettingsTab('general')}
        >
          <SlidersHorizontal size={14} /> General
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={settingsTab === 'data'}
          className={cx('settings-tab', settingsTab === 'data' && 'is-active')}
          onClick={() => setSettingsTab('data')}
        >
          <Database size={14} /> Data &amp; about
        </button>
      </div>

      {settingsTab === 'general' ? (
        <>
          <div className="settings-sections" role="tablist" aria-label="General settings sections">
            <button
              type="button"
              role="tab"
              aria-selected={settingsSection === 'trading'}
              className={cx('settings-section-tab', settingsSection === 'trading' && 'is-active')}
              onClick={() => setSettingsSection('trading')}
            >
              <Gamepad2 size={14} /> Pricing &amp; account
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={settingsSection === 'overlay'}
              className={cx('settings-section-tab', settingsSection === 'overlay' && 'is-active')}
              onClick={() => setSettingsSection('overlay')}
            >
              <MonitorUp size={14} /> Overlay &amp; messages
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={settingsSection === 'controls'}
              className={cx('settings-section-tab', settingsSection === 'controls' && 'is-active')}
              onClick={() => setSettingsSection('controls')}
            >
              <Keyboard size={14} /> Hotkeys
            </button>
          </div>
          <div className="settings-grid settings-grid--general" data-section={settingsSection}>
            <div className="settings-col">
              <section className="panel settings-panel settings-panel--pricing">
                <div className="panel__head panel__head--tight">
                  <div>
                    <span className="eyebrow">Trade experience</span>
                    <h2>Pricing &amp; display</h2>
                  </div>
                  <Gamepad2 size={18} className="muted" />
                </div>

                <div className="settings-row">
                  <div className="settings-row__text">
                    <strong>Display currency</strong>
                    <span>
                      Estimates and listings are converted into this currency. Prices below 1 unit step down
                      automatically (PoE 2: divine → chaos → exalted → regal → transmute; PoE 1: chaos → exalted →
                      alch). The league’s primary currency stays visible as a secondary reference.
                    </span>
                  </div>
                  <div className="settings-row__control settings-row__control--pair">
                    {(['poe1', 'poe2'] as GameId[]).map((g) => (
                      <label key={g} className="inline-select">
                        <span>{GAMES[g].short}</span>
                        <select
                          value={settings.displayCurrency[g]}
                          onChange={(e) => void setDisplayCurrency(g, e.target.value)}
                          title={displayCurrencyLabel(g, settings.displayCurrency[g])}
                        >
                          {displayOptionsFor(g).map((c) => (
                            <option key={c} value={c}>
                              {shortCurrency(c)}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="settings-row">
                  <div className="settings-row__text">
                    <strong>Default pricing profile</strong>
                    <span>Used when a new item is checked. You can still switch profiles per item at any time.</span>
                  </div>
                  <div className="settings-row__control">
                    <select
                      value={settings.defaultProfile}
                      onChange={(e) => patch({ defaultProfile: e.target.value as ProfileId })}
                    >
                      {PROFILES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <ToggleRow
                  label="Compact listings"
                  hint="Hide modifier previews under each listing. Item tooltips remain available by expanding a listing."
                  checked={settings.compactListings}
                  onChange={(v) => patch({ compactListings: v })}
                />
                <ToggleRow
                  label="Live watch chime"
                  hint="Play a soft tone when a live watch finds a new listing."
                  checked={settings.soundAlerts}
                  onChange={(v) => patch({ soundAlerts: v })}
                />
                <ToggleRow
                  label="Reduce motion"
                  hint="Disable smooth scrolling and non-essential animations."
                  checked={settings.reduceMotion}
                  onChange={(v) => patch({ reduceMotion: v })}
                />
              </section>

              <section className="panel settings-panel settings-panel--account">
                <div className="panel__head panel__head--tight">
                  <div>
                    <span className="eyebrow">Instant Buyout</span>
                    <h2>Path of Exile account</h2>
                  </div>
                  <LogIn size={18} className="muted" />
                </div>
                <p className="offers-intro">
                  Sign in to pathofexile.com to use the trade site’s <strong>Travel to Hideout</strong> directly on
                  Instant Buyout listings. PoE Mirror Trader never sees your password: the official session stays in
                  this app’s own profile, is used only to fetch hideout tokens and send a travel request when you click{' '}
                  <strong>Travel</strong>, and is cleared when you sign out.
                </p>
                <div className="desktop-status">
                  <div className={cx('desktop-status__dot', tradeAuth.loggedIn ? 'is-on' : 'is-off')} />
                  <div className="desktop-status__text">
                    <strong>
                      {tradeAuth.loggedIn
                        ? `Signed in as ${tradeAuth.accountName ?? 'your Path of Exile account'}`
                        : bridge
                          ? 'Not signed in'
                          : 'Sign-in requires the desktop app'}
                    </strong>
                    <span>
                      {tradeAuth.loggedIn
                        ? 'New Instant Buyout searches show a gold Travel button. The Seller link stays available as a fallback. Search again or press Refresh on existing results to fetch travel tokens.'
                        : (tradeAuth.error ??
                          (bridge
                            ? 'Without sign-in, Instant Buyout listings use the Seller link to open the official trade site, where you can press Travel to Hideout yourself.'
                            : 'Run the desktop app to connect a pathofexile.com session for direct hideout travel.'))}
                    </span>
                  </div>
                  <div className="settings-account-actions">
                    {tradeAuth.loggedIn ? (
                      <>
                        <button
                          type="button"
                          className="btn btn--outline btn--sm"
                          onClick={() => void refreshTradeAuth()}
                          title="Re-check the signed-in session"
                        >
                          <RefreshCw size={13} /> Refresh
                        </button>
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => void logoutTradeSite()}>
                          <LogOut size={13} /> Sign out
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--gold btn--sm"
                        onClick={() => void loginTradeSite()}
                        disabled={!bridge}
                      >
                        <LogIn size={13} /> Sign in
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </div>

            <div className="settings-col">
              <section className="panel settings-panel hotkeys-panel settings-panel--hotkeys">
                <div className="panel__head panel__head--tight">
                  <div>
                    <span className="eyebrow">Controls</span>
                    <h2>Hotkeys &amp; shortcuts</h2>
                  </div>
                  <Keyboard size={18} className="muted" />
                </div>
                <p className="offers-intro">
                  {bridge
                    ? 'Click a hotkey field and press the keys you want. The four desktop hotkeys are registered system-wide and only fire while Path of Exile (or the overlay) has focus.'
                    : 'Click a hotkey field and press the keys you want. They are saved now and registered once you run PoE Mirror Trader as the desktop app.'}
                </p>
                <div className="hotkey-editor">
                  <HotkeyRow
                    label="Overlay toggle"
                    description="Show or hide the in-game overlay HUD."
                    value={overlayKey}
                    placeholder={DEFAULT_SETTINGS.overlayKey}
                    ariaLabel="Overlay toggle hotkey"
                    onChange={setOverlayKey}
                  />
                  <HotkeyRow
                    label="Price check"
                    description="Copies the hovered item with Ctrl+Alt+C and opens it in the overlay."
                    value={priceCheckKey}
                    placeholder={DEFAULT_SETTINGS.priceCheckKey}
                    ariaLabel="Price check hotkey"
                    onChange={setPriceCheckKey}
                  />
                  <HotkeyRow
                    label="Item lookup"
                    description="Copies the hovered item and opens the Wiki / PoE2DB chooser."
                    value={lookupKey}
                    placeholder={DEFAULT_SETTINGS.lookupKey}
                    ariaLabel="Item lookup hotkey"
                    onChange={setLookupKey}
                  />
                  <HotkeyRow
                    label="Hideout teleport"
                    description="Sends /hideout in game chat while Path of Exile is focused."
                    value={hideoutKey}
                    placeholder={DEFAULT_SETTINGS.hideoutKey}
                    ariaLabel="Hideout teleport hotkey"
                    onChange={setHideoutKey}
                  />
                </div>
                {hotkeyError && (
                  <div className="hotkey-error" role="alert">
                    <AlertTriangle size={14} /> {hotkeyError}
                  </div>
                )}
                <div className="hotkey-editor__actions">
                  <button type="button" className="btn btn--outline btn--sm" onClick={resetHotkeyDefaults}>
                    <RotateCcw size={13} /> Reset defaults
                  </button>
                  <button
                    type="button"
                    className="btn btn--gold btn--sm"
                    onClick={() => void applyHotkeys()}
                    disabled={Boolean(hotkeyError)}
                  >
                    {hotkeysFlash ? <CheckCircle2 size={14} /> : <Save size={14} />}
                    {hotkeysFlash ? 'Applied' : 'Apply hotkeys'}
                  </button>
                </div>
                <details className="hotkey-reference settings-disclosure">
                  <summary className="hotkey-reference__summary">
                    <span>
                      <strong>All hotkeys ({allHotkeys.length})</strong>
                      <em>Every shortcut PoE Mirror Trader uses, including fixed in-game, overlay and macro keys.</em>
                    </span>
                    <span className="settings-disclosure__hint" aria-hidden="true">
                      Show
                    </span>
                  </summary>
                  <div className="hotkey-reference__body">
                    <div className="hotkey-reference__head">
                      <span className="hotkey-reference__head-hint">
                        Fixed shortcuts (Esc, Enter, Ctrl+Alt+C and lookup numbers) cannot be changed. Macro hotkeys are
                        edited in Toolbox; if a macro reuses a built-in desktop hotkey, the built-in action wins.
                      </span>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => app.setView('toolbox')}>
                        <Wrench size={13} /> Edit macros in Toolbox
                      </button>
                    </div>
                    <div className="hotkey-table" role="table" aria-label="All hotkeys">
                      <div className="hotkey-table__row hotkey-table__row--head" role="row">
                        <span role="columnheader">Shortcut</span>
                        <span role="columnheader">What it does</span>
                        <span role="columnheader">Where</span>
                      </div>
                      {allHotkeys.map((row) => (
                        <div className="hotkey-table__row" role="row" key={row.id}>
                          <span className="hotkey-table__keys" role="cell">
                            {row.combos.map((combo, index) => (
                              <span key={`${combo}-${index}`} className="hotkey-combo">
                                {index > 0 && <span className="hotkey-combo__or">/</span>}
                                {hotkeyParts(combo).map((part, partIndex) => (
                                  <span key={`${part}-${partIndex}`} className="hotkey-combo__part">
                                    {partIndex > 0 && <span className="hotkey-combo__plus">+</span>}
                                    <kbd>{part}</kbd>
                                  </span>
                                ))}
                              </span>
                            ))}
                          </span>
                          <span className="hotkey-table__action" role="cell">
                            <strong>{row.action}</strong>
                            {row.detail && <em>{row.detail}</em>}
                          </span>
                          <span className="hotkey-table__scope" role="cell">
                            {row.scope}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="hotkey-reference__foot">
                      <Info size={12} /> Fixed shortcuts cannot be changed; edit macro hotkeys in Toolbox.
                    </div>
                  </div>
                </details>
              </section>

              <section className="panel settings-panel settings-panel--overlay">
                <div className="panel__head panel__head--tight">
                  <div>
                    <span className="eyebrow">Overlay &amp; input</span>
                    <h2>Overlay and Client.txt log</h2>
                  </div>
                  <MonitorUp size={18} className="muted" />
                </div>
                <p className="offers-intro">
                  Client.txt tailing captures buyer whispers automatically in Trade Tracker. Hotkeys live in the Hotkeys
                  &amp; shortcuts section above; overlay behaviour and the optional manual log path are set here.
                </p>
                <div className="form-grid form-grid--settings">
                  <label className="field field--span2">
                    <span>Client.txt path (optional)</span>
                    <input
                      value={logPath}
                      onChange={(e) => setLogPath(e.target.value)}
                      placeholder={
                        desktopInfo?.logPath ||
                        (bridge
                          ? 'Auto-detect failed — paste the full path to Client.txt'
                          : 'Detected automatically by the desktop app')
                      }
                      spellCheck={false}
                    />
                  </label>
                </div>
                <ToggleRow
                  label="Auto-detect Client.txt"
                  hint="Look in the default PoE 1 and PoE 2 install folders (and Steam libraries) when no custom path is set."
                  checked={settings.autoDetectLog}
                  onChange={(v) => patch({ autoDetectLog: v })}
                />
                <ToggleRow
                  label="Hide overlay when the game loses focus"
                  hint="The overlay window hides on blur when enabled. Turn off to keep it pinned on another monitor."
                  checked={settings.closeOverlayOnBlur}
                  onChange={(v) => patch({ closeOverlayOnBlur: v })}
                />
                <div className="settings-row">
                  <div className="settings-row__text">
                    <strong>Overlay opacity</strong>
                    <span>
                      Let the game show through the overlay background. Applies to the open overlay immediately; 100% is
                      fully opaque.
                    </span>
                  </div>
                  <div className="settings-row__control settings-row__control--range">
                    <input
                      type="range"
                      min={60}
                      max={100}
                      step={5}
                      value={Math.round((settings.overlayOpacity ?? 1) * 100)}
                      onChange={(e) => patch({ overlayOpacity: Number(e.target.value) / 100 })}
                      aria-label="Overlay opacity"
                    />
                    <span>{Math.round((settings.overlayOpacity ?? 1) * 100)}%</span>
                  </div>
                </div>
                <div className="settings-row">
                  <div className="settings-row__text">
                    <strong>Trade overlay opacity</strong>
                    <span>
                      Let the game show through the separate in-person trade requests overlay. This transparency is
                      managed independently from the price-check overlay above.
                    </span>
                  </div>
                  <div className="settings-row__control settings-row__control--range">
                    <input
                      type="range"
                      min={40}
                      max={100}
                      step={5}
                      value={Math.round((settings.tradeOverlayOpacity ?? 1) * 100)}
                      onChange={(e) => patch({ tradeOverlayOpacity: Number(e.target.value) / 100 })}
                      aria-label="Trade overlay opacity"
                    />
                    <span>{Math.round((settings.tradeOverlayOpacity ?? 1) * 100)}%</span>
                  </div>
                </div>
                <div className="settings-row">
                  <div className="settings-row__text">
                    <strong>Trade overlay display</strong>
                    <span>
                      Active incoming or outgoing requests always expand the full overlay; once inactive or cleared it
                      returns to this toggle state. Auto and Dot show a small transparent green dot with a yellow center
                      when idle; Full stays expanded.
                    </span>
                  </div>
                  <div className="settings-row__control">
                    <select
                      aria-label="Trade overlay display"
                      value={settings.tradeOverlayDisplay ?? 'auto'}
                      onChange={(e) =>
                        patch({ tradeOverlayDisplay: e.target.value as AppSettings['tradeOverlayDisplay'] })
                      }
                    >
                      <option value="auto">Auto (dot when empty)</option>
                      <option value="dot">Dot</option>
                      <option value="full">Full overlay</option>
                    </select>
                  </div>
                </div>
                <ToggleRow
                  label="Lock trade overlay position"
                  hint="Prevent the separate trade requests overlay from being dragged. You can also toggle this lock from the overlay header."
                  checked={Boolean(settings.tradeOverlayLocked)}
                  onChange={(v) => patch({ tradeOverlayLocked: v })}
                />
                <div className="settings-row">
                  <div className="settings-row__text">
                    <strong>Overlay scale</strong>
                    <span>Make the overlay HUD smaller or larger. Applies to the open overlay immediately.</span>
                  </div>
                  <div className="settings-row__control settings-row__control--range">
                    <input
                      type="range"
                      min={85}
                      max={115}
                      step={5}
                      value={Math.round((settings.overlayScale ?? 1) * 100)}
                      onChange={(e) => patch({ overlayScale: Number(e.target.value) / 100 })}
                      aria-label="Overlay scale"
                    />
                    <span>{Math.round((settings.overlayScale ?? 1) * 100)}%</span>
                  </div>
                </div>
                <ToggleRow
                  label="Start overlay collapsed"
                  hint="Open the overlay as a compact header strip. Click the expand button in the header to show tabs and listings."
                  checked={Boolean(settings.overlayStartCollapsed)}
                  onChange={(v) => patch({ overlayStartCollapsed: v })}
                />

                <div className="desktop-status">
                  <div className={cx('desktop-status__dot', bridge ? 'is-on' : 'is-off')} />
                  <div className="desktop-status__text">
                    <strong>
                      {bridge
                        ? `Desktop shell connected · v${desktopInfo?.version ?? health?.version ?? '0.1.0'}`
                        : 'Browser preview mode'}
                    </strong>
                    <span>
                      {bridge
                        ? desktopInfo?.logFound
                          ? (() => {
                              const paths =
                                desktopInfo.logPaths && desktopInfo.logPaths.length
                                  ? desktopInfo.logPaths
                                  : desktopInfo.logPath
                                    ? [desktopInfo.logPath]
                                    : [];
                              return `Watching ${paths.length} Client.txt log${paths.length === 1 ? '' : 's'}: ${paths.join(' · ')}`;
                            })()
                          : 'Client.txt not found yet — whispers can still be pasted manually in Trade Tracker.'
                        : 'All trade features work here. Run “npm run electron:dev” or install the desktop build for the in-game overlay, hotkeys and automatic whisper tracking.'}
                    </span>
                  </div>
                  <button type="button" className="btn btn--gold btn--sm" onClick={() => void applyDesktop()}>
                    {savedFlash ? <CheckCircle2 size={14} /> : <Save size={14} />}
                    {savedFlash ? 'Applied' : 'Apply'}
                  </button>
                </div>
              </section>

              <section className="panel settings-panel settings-panel--messages">
                <div className="panel__head panel__head--tight">
                  <div>
                    <span className="eyebrow">Trade overlay</span>
                    <h2>Trade message templates</h2>
                  </div>
                  <MessageSquareText size={18} className="muted" />
                </div>
                <p className="offers-intro">
                  Customize the chat line sent by each message button in the trade-requests overlay. Placeholders:{' '}
                  <code>{'{player}'}</code>, <code>{'{item}'}</code>, <code>{'{price}'}</code>,{' '}
                  <code>{'{league}'}</code> and <code>{'{original}'}</code> (the original outgoing whisper). Empty
                  fields fall back to defaults; an empty <strong>Whisper again</strong> resends the original whisper.
                </p>
                <div className="trade-message-grid">
                  {TRADE_MESSAGE_FIELDS.map((field) => (
                    <label className="field trade-message-field" key={field.key}>
                      <span>{field.label}</span>
                      <input
                        value={settings.tradeMessageTemplates[field.key] ?? ''}
                        onChange={(e) => updateTradeMessage(field.key, e.target.value)}
                        placeholder={
                          field.key === 'whisperAgain'
                            ? 'Resend original whisper'
                            : DEFAULT_TRADE_MESSAGE_TEMPLATES[field.key]
                        }
                        aria-label={field.ariaLabel}
                        spellCheck={false}
                      />
                    </label>
                  ))}
                </div>
                <div className="hotkey-editor__actions">
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => patch({ tradeMessageTemplates: { ...DEFAULT_TRADE_MESSAGE_TEMPLATES } })}
                  >
                    <RotateCcw size={13} /> Reset messages
                  </button>
                </div>
              </section>
            </div>
          </div>
        </>
      ) : (
        <div className="settings-grid">
          <div className="settings-col">
            <section className="panel settings-panel">
              <div className="panel__head panel__head--tight">
                <div>
                  <span className="eyebrow">Local service</span>
                  <h2>Data, cache &amp; privacy</h2>
                </div>
                <Database size={18} className="muted" />
              </div>

              <div className="info-grid">
                <div className="info-tile">
                  <span>Service</span>
                  <strong className={health?.ok ? 'is-ok' : ''}>{health?.ok ? 'Connected' : 'Checking…'}</strong>
                  <em>127.0.0.1 · local only</em>
                </div>
                <div className="info-tile">
                  <span>Version</span>
                  <strong>v{health?.version ?? desktopInfo?.version ?? '0.1.0'}</strong>
                  <em>{health?.desktop ? 'Desktop app' : 'Browser preview'}</em>
                </div>
                <div className="info-tile">
                  <span>In-memory cache</span>
                  <strong>{health?.cache.keys ?? 0} entries</strong>
                  <em>poe.ninja 5 min · stats 24 h</em>
                </div>
                <div className="info-tile">
                  <span>Upstreams</span>
                  <strong>GGG + poe.ninja</strong>
                  <em>no ads · no telemetry</em>
                </div>
              </div>
              <div className="settings-refresh-row">
                <button type="button" className="btn btn--outline btn--sm" onClick={refreshInfo}>
                  <RefreshCw size={13} /> Refresh status
                </button>
                <button type="button" className="btn btn--outline btn--sm" onClick={app.refreshOverview}>
                  <RefreshCw size={13} /> Refresh exchange rates
                </button>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => {
                    if (bridge) bridge.openOverlay();
                    else app.setOverlayPreview(true);
                  }}
                >
                  <MonitorUp size={14} /> {bridge ? 'Open overlay' : 'Preview overlay'}
                </button>
              </div>

              <div className="privacy-list">
                {DEFAULT_RULES.map((rule) => (
                  <div className="privacy-row" key={rule}>
                    <ShieldCheck size={15} />
                    <span>{rule}</span>
                  </div>
                ))}
              </div>

              <div className="settings-danger">
                <div>
                  <strong>Reset local data</strong>
                  <span>
                    Removes settings, saved searches, tracked stash items, trade history, notepad and campaign progress
                    on this PC.
                  </span>
                </div>
                {!confirmClear ? (
                  <button
                    type="button"
                    className="btn btn--outline btn--sm btn--danger-text"
                    onClick={() => setConfirmClear(true)}
                  >
                    <Trash2 size={14} /> Clear data…
                  </button>
                ) : (
                  <div className="confirm-row">
                    <button type="button" className="btn btn--danger btn--sm" onClick={app.resetAllData}>
                      Yes, clear everything
                    </button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmClear(false)}>
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>

          <div className="settings-col">
            <section className="panel settings-panel">
              <div className="panel__head panel__head--tight">
                <div>
                  <span className="eyebrow">About</span>
                  <h2>PoE Mirror Trader</h2>
                </div>
                <EyeOff size={18} className="muted" />
              </div>
              <p className="offers-intro">
                A fast, local-first Path of Exile 1 &amp; 2 trade companion. PoE Mirror Trader combines clipboard price
                checks, market live watches, currency exchange, trade tracking, stash valuation, campaign routes and map
                checks in one overlay - without ads, popups or telemetry.
              </p>
              <div className="about-releases">
                <a className="btn btn--outline btn--sm" href={RELEASES_URL} target="_blank" rel="noreferrer">
                  <ExternalLink size={13} /> View releases on GitHub
                </a>
                <span>Updates are manual only - no automatic downloads or background update checks.</span>
              </div>
              <ul className="tip-list">
                <li>
                  <strong>Data sources:</strong> official Path of Exile trade API (search, fetch, bulk exchange,
                  leagues, stats) and the documented poe.ninja economy API (exchange and stash overviews).
                </li>
                <li>
                  <strong>Independent project:</strong> PoE Mirror Trader is an original implementation and is not
                  affiliated with or endorsed by Grinding Gear Games.
                </li>
                <li>
                  <strong>Price estimates are guidance, not guarantees.</strong> They are computed from live listings
                  and observed modifier associations. Always compare listings before a trade.
                </li>
                <li>
                  <strong>Current league:</strong> {GAMES[game].name} · {app.league}. Leagues and rates refresh
                  automatically.
                </li>
              </ul>
              <div className="about-footer">
                <span className="pill pill--soft">
                  <Info size={12} /> MIT licensed
                </span>
                <span className="pill pill--soft">v{health?.version ?? '0.1.0'}</span>
                <span className="pill pill--soft">No account required</span>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="settings-row settings-row--toggle">
      <span className="settings-row__text">
        <strong>{label}</strong>
        <span>{hint}</span>
      </span>
      <span className="settings-row__control">
        <input
          type="checkbox"
          className="switch"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-label={label}
        />
      </span>
    </label>
  );
}

interface HotkeyTableRow {
  id: string;
  combos: string[];
  action: string;
  detail?: string;
  scope: string;
}

function HotkeyRow({
  label,
  description,
  value,
  placeholder,
  ariaLabel,
  onChange,
}: {
  label: string;
  description: string;
  value: string;
  placeholder: string;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="hotkey-row">
      <span className="hotkey-row__text">
        <strong>{label}</strong>
        <span>{description}</span>
      </span>
      <HotkeyInput value={value} onChange={onChange} placeholder={placeholder} ariaLabel={ariaLabel} />
    </label>
  );
}
