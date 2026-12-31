import { useEffect, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { defaultMacros } from './core/whisper';
import { ToastHost } from './components/Feedback';
import { MobileNav, Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { CampaignView } from './views/CampaignView';
import { ExchangeView } from './views/ExchangeView';
import { MapCheckView } from './views/MapCheckView';
import { MarketView } from './views/MarketView';
import { OverlayView } from './views/OverlayView';
import { PriceCheckView } from './views/PriceCheckView';
import { SettingsView } from './views/SettingsView';
import { StashView } from './views/StashView';
import { ToolboxView } from './views/ToolboxView';
import { TrackerView } from './views/TrackerView';
import { TradeOverlayView } from './views/TradeOverlayView';
import { desktop } from './lib/desktop';
import { readStored } from './lib/storage';
import { AppProvider, useApp, type ViewId } from './state/AppContext';
import { PriceCheckProvider } from './state/PriceCheckContext';
import { ToastProvider } from './state/ToastContext';
import { TradeAuthProvider } from './state/TradeAuthContext';

function ViewErrorFallback({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="panel view-error">
      <AlertTriangle size={26} />
      <h2>Something went wrong in this view</h2>
      <p>{message}</p>
      <button type="button" className="btn btn--gold" onClick={onRetry}>
        <RefreshCw size={15} /> Reload view
      </button>
    </div>
  );
}

function renderView(view: ViewId, onRetry: () => void) {
  try {
    switch (view) {
      case 'price-check':
        return <PriceCheckView />;
      case 'market':
        return <MarketView />;
      case 'exchange':
        return <ExchangeView />;
      case 'tracker':
        return <TrackerView />;
      case 'stash':
        return <StashView />;
      case 'campaign':
        return <CampaignView />;
      case 'map-check':
        return <MapCheckView />;
      case 'toolbox':
        return <ToolboxView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <PriceCheckView />;
    }
  } catch (error) {
    return <ViewErrorFallback message={error instanceof Error ? error.message : 'Unknown error'} onRetry={onRetry} />;
  }
}

function Shell() {
  const app = useApp();
  const { settings, setView, setSettingsSection } = app;

  useEffect(() => {
    const bridge = desktop();
    if (!bridge?.onOpenView) return;
    const validViews: ViewId[] = [
      'price-check',
      'market',
      'exchange',
      'tracker',
      'stash',
      'campaign',
      'map-check',
      'toolbox',
      'settings',
    ];
    return bridge.onOpenView((payload) => {
      const view = validViews.includes(payload.view as ViewId) ? (payload.view as ViewId) : null;
      if (payload.view === 'settings') {
        const section =
          payload.section === 'trading' || payload.section === 'overlay' || payload.section === 'controls'
            ? payload.section
            : 'overlay';
        setSettingsSection(section);
        // If Settings is already mounted on the Data tab, switch it back to
        // the General tab and apply the requested section immediately.
        window.dispatchEvent(new CustomEvent('poe-mirror-trader:open-settings', { detail: section }));
      }
      if (view) setView(view);
    });
  }, [setSettingsSection, setView]);

  // Push saved hotkeys and log settings to the desktop shell once the dashboard loads.
  useEffect(() => {
    const bridge = desktop();
    if (!bridge) return;
    const timer = window.setTimeout(() => {
      const macros = readStored('toolbox.macros', defaultMacros())
        .filter((m) => m.hotkey && m.hotkey.trim() && m.text)
        .map((m) => ({ id: m.id, hotkey: m.hotkey?.trim(), text: m.text }));
      void bridge
        .configure({
          overlayKey: settings.overlayKey,
          priceCheckKey: settings.priceCheckKey,
          lookupKey: settings.lookupKey,
          hideoutKey: settings.hideoutKey,
          clientLogPath: settings.clientLogPath,
          autoDetectLog: settings.autoDetectLog,
          closeOverlayOnBlur: settings.closeOverlayOnBlur,
          macros,
        })
        .catch(() => undefined);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    settings.overlayKey,
    settings.priceCheckKey,
    settings.lookupKey,
    settings.hideoutKey,
    settings.clientLogPath,
    settings.autoDetectLog,
    settings.closeOverlayOnBlur,
  ]);

  if (app.overlayPreview) {
    return (
      <>
        <OverlayView mode="preview" onClose={() => app.setOverlayPreview(false)} />
        <ToastHost />
      </>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <TopBar />
        <main className="app-content" id="main-content">
          {renderView(app.view, () => window.location.reload())}
        </main>
      </div>
      <MobileNav />
      <ToastHost />
    </div>
  );
}

function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <TradeAuthProvider>{children}</TradeAuthProvider>
    </ToastProvider>
  );
}

export default function App() {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const overlayParam = params?.get('overlay') === '1';
  const tradeOverlayParam = params?.get('tradeOverlay') === '1';

  if (overlayParam) {
    return (
      <AppProviders>
        <AppProvider>
          <OverlayView mode="desktop" />
        </AppProvider>
      </AppProviders>
    );
  }

  if (tradeOverlayParam) {
    return (
      <AppProviders>
        <AppProvider>
          <TradeOverlayView />
        </AppProvider>
      </AppProviders>
    );
  }

  return (
    <AppProviders>
      <AppProvider>
        <PriceCheckProvider>
          <Shell />
        </PriceCheckProvider>
      </AppProvider>
    </AppProviders>
  );
}
