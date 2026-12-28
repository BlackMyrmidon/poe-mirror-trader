import {
  ArrowLeftRight,
  BookOpenText,
  Boxes,
  CircleDollarSign,
  HandCoins,
  Map as MapIcon,
  Search,
  Settings,
  ShieldAlert,
  Store,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark } from './Brand';
import { cx } from '../core/format';
import { useApp, type ViewId } from '../state/AppContext';

interface NavItem {
  id: ViewId;
  label: string;
  icon: LucideIcon;
  hint: string;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Trade',
    items: [
      { id: 'price-check', label: 'Price Check', icon: Search, hint: 'Clipboard price check' },
      { id: 'market', label: 'Market', icon: Store, hint: 'Search and live watch' },
      { id: 'exchange', label: 'Exchange', icon: ArrowLeftRight, hint: 'Currency Exchange and trends' },
      { id: 'stash', label: 'Stash', icon: Boxes, hint: 'Stash value tracker' },
    ],
  },
  {
    label: 'Play',
    items: [
      { id: 'tracker', label: 'Trade Tracker', icon: HandCoins, hint: 'Whispers, sales and profit' },
      { id: 'campaign', label: 'Campaign', icon: MapIcon, hint: 'Act routes and rewards' },
      { id: 'map-check', label: 'Map Check', icon: ShieldAlert, hint: 'Waystone and map mod check' },
    ],
  },
  {
    label: 'Utility',
    items: [
      { id: 'toolbox', label: 'Toolbox', icon: Wrench, hint: 'Macros, regex and notes' },
      { id: 'settings', label: 'Settings', icon: Settings, hint: 'Leagues, hotkeys and data' },
    ],
  },
];

export function Sidebar() {
  const { view, setView, settings } = useApp();
  const overlayKey = settings.overlayKey.replace(/\+/g, ' + ');

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <BrandMark size={36} />
        <div className="sidebar__brand-text">
          <div className="sidebar__brand-name">
            EXILE <span>TRADER</span>
          </div>
          <div className="sidebar__brand-sub">PoE 1 &amp; 2 companion</div>
        </div>
      </div>

      <nav className="sidebar__nav" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div className="nav-group" key={group.label}>
            <div className="nav-group__label">{group.label}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={cx('nav-item', active && 'is-active')}
                  onClick={() => setView(item.id)}
                  title={item.hint}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
                  <span>{item.label}</span>
                  {active && <span className="nav-item__dot" />}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar__overlay-card">
          <div className="sidebar__overlay-title">In-game overlay</div>
          <div className="sidebar__overlay-text">
            Press <kbd>{overlayKey}</kbd> while playing to open the HUD.
          </div>
          <div className="sidebar__badges">
            <span className="pill pill--soft">No ads</span>
            <span className="pill pill--soft">No popups</span>
          </div>
        </div>
        <div className="sidebar__legal">
          <CircleDollarSign size={12} /> Local-first · not affiliated with GGG
        </div>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const { view, setView } = useApp();
  const items = NAV_GROUPS.flatMap((g) => g.items);
  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            className={cx('mobile-nav__item', view === item.id && 'is-active')}
            onClick={() => setView(item.id)}
          >
            <Icon size={17} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
