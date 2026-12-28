import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  EyeOff,
  Gamepad2,
  Info,
  Keyboard,
  LogIn,
  LogOut,
  MonitorUp,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { GAMES, PROFILES, DEFAULT_RULES } from '../core/constants';
import { cx, displayOptionsFor, displayCurrencyLabel, shortCurrency } from '../core/format';
import type { AppSettings, GameId, ProfileId } from '../core/types';
import { api } from '../lib/api';
import { desktop } from '../lib/desktop';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';
import { useTradeAuth } from '../state/TradeAuthContext';

export function SettingsView() {
  const app = useApp();
  const { settings, updateSettings, game } = app;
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

  async function applyDesktop() {
    patch({
      overlayKey: overlayKey.trim() || 'Shift+Space',
      priceCheckKey: priceCheckKey.trim() || 'Ctrl+D',
      lookupKey: lookupKey.trim() || 'Ctrl+Q',
      hideoutKey: hideoutKey.trim() || 'F5',
      clientLogPath: logPath.trim(),
    });
    if (!bridge) {
      pushToast(
        'Saved. Global hotkeys and Client.txt watching are active in the desktop app.',
        'info',
        'Saved for browser preview',
      );
      return;
    }
    try {
      const res = await bridge.configure({
        overlayKey: overlayKey.trim() || 'Shift+Space',
        priceCheckKey: priceCheckKey.trim() || 'Ctrl+D',
        lookupKey: lookupKey.trim() || 'Ctrl+Q',
        hideoutKey: hideoutKey.trim() || 'F5',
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
          ? `Hotkeys applied. Watching ${res.logPath}.`
          : 'Hotkeys applied. Client.txt was not found automatically — set the log path manually if you want trade tracking.',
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
      <div className="settings-grid">
        <div className="settings-col">
          <section className="panel settings-panel">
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
                  Estimates and listings are converted into this currency. Prices below 1 unit step down automatically
                  (PoE 2: divine → chaos → exalted → regal; PoE 1: chaos → exalted → alch). The league’s primary
                  currency stays visible as a secondary reference.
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

          <section className="panel settings-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Overlay &amp; input</span>
                <h2>Hotkeys and game log</h2>
              </div>
              <Keyboard size={18} className="muted" />
            </div>
            <p className="offers-intro">
              {bridge
                ? 'These hotkeys are registered system-wide by the desktop app and only fire while Path of Exile (or the overlay) has focus. Use formats like Shift+Space, Ctrl+D, Ctrl+Q or F5.'
                : 'Global hotkeys, overlay window and Client.txt tailing require the desktop app. They can be configured here and will apply once you run Exile Trader as the desktop app.'}
            </p>
            <div className="form-grid form-grid--settings">
              <label className="field">
                <span>Overlay toggle</span>
                <input
                  value={overlayKey}
                  onChange={(e) => setOverlayKey(e.target.value)}
                  placeholder="Shift+Space"
                  spellCheck={false}
                />
              </label>
              <label className="field">
                <span>Price check (copy hovered item)</span>
                <input
                  value={priceCheckKey}
                  onChange={(e) => setPriceCheckKey(e.target.value)}
                  placeholder="Ctrl+D"
                  spellCheck={false}
                />
              </label>
              <label className="field">
                <span>Item lookup (Wiki / PoE2DB)</span>
                <input
                  value={lookupKey}
                  onChange={(e) => setLookupKey(e.target.value)}
                  placeholder="Ctrl+Q"
                  spellCheck={false}
                />
              </label>
              <label className="field">
                <span>Hideout teleport (/hideout)</span>
                <input
                  value={hideoutKey}
                  onChange={(e) => setHideoutKey(e.target.value)}
                  placeholder="F5"
                  spellCheck={false}
                />
              </label>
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

          <section className="panel settings-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Instant Buyout</span>
                <h2>Path of Exile account</h2>
              </div>
              <LogIn size={18} className="muted" />
            </div>
            <p className="offers-intro">
              Sign in to pathofexile.com to use the trade site’s <strong>Travel to Hideout</strong> directly on Instant
              Buyout listings. Exile Trader never sees your password: the official session stays in this app’s own
              profile, is used only to fetch hideout tokens and send a travel request when you click{' '}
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
                  Removes settings, saved searches, tracked stash items, trade history, notepad and campaign progress on
                  this PC.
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

          <section className="panel settings-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">About</span>
                <h2>Exile Trader</h2>
              </div>
              <EyeOff size={18} className="muted" />
            </div>
            <p className="offers-intro">
              A fast, local-first Path of Exile 1 &amp; 2 trade companion. Exile Trader combines clipboard price checks,
              market live watches, currency exchange, trade tracking, stash valuation, campaign routes and map checks in
              one overlay — without ads, popups or telemetry.
            </p>
            <ul className="tip-list">
              <li>
                <strong>Data sources:</strong> official Path of Exile trade API (search, fetch, bulk exchange, leagues,
                stats) and the documented poe.ninja economy API (exchange and stash overviews).
              </li>
              <li>
                <strong>Independent project:</strong> Exile Trader is an original implementation and is not affiliated
                with or endorsed by Grinding Gear Games.
              </li>
              <li>
                <strong>Price estimates are guidance, not guarantees.</strong> They are computed from live listings and
                observed modifier associations. Always compare listings before a trade.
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
