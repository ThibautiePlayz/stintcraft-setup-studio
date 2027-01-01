import {
  ArrowLeftRight,
  CalendarRange,
  Check,
  ChevronDown,
  Headset,
  LayoutDashboard,
  Lock,
  MapPin,
  Palette,
  Plus,
  SlidersHorizontal,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppPage, SavedSetup } from '../types';
import { dropPageHref, GAME_TEXT, isLmu, studioPageHref } from '../lib/game';
import { BrandMark } from './BrandMark';

function nameIsTrack(setup: SavedSetup): boolean {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalize(setup.name) === normalize(setup.track);
}

const NAV_ITEMS: { page: AppPage; label: string; icon: typeof LayoutDashboard }[] = [
  { page: 'garage', label: 'Overview', icon: LayoutDashboard },
  { page: 'quickfix', label: 'Quick Fix', icon: Wrench },
  { page: 'lab', label: 'Setup Lab', icon: SlidersHorizontal },
  { page: 'engineer', label: 'Race Engineer', icon: Headset },
  { page: 'weekend', label: 'Weekend', icon: CalendarRange },
  { page: 'compare', label: 'Compare', icon: ArrowLeftRight },
];

export function Sidebar({
  setups,
  activeSetup,
  page,
  engineerCount,
  driverName,
  open,
  onClose,
  onNavigate,
  onSelectSetup,
  onOpenImport,
  onOpenCreate,
  onOpenCustomize,
  onOpenTeam,
}: {
  setups: SavedSetup[];
  activeSetup: SavedSetup;
  page: AppPage;
  engineerCount: number;
  driverName?: string;
  open: boolean;
  onClose: () => void;
  onNavigate: (page: AppPage) => void;
  onSelectSetup: (id: string) => void;
  onOpenImport: () => void;
  onOpenCreate: () => void;
  onOpenCustomize: () => void;
  onOpenTeam: () => void;
}) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const handleClick = (event: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [switcherOpen]);

  useEffect(() => {
    setSwitcherOpen(false);
  }, [activeSetup.id, page]);

  const go = (next: AppPage) => {
    onNavigate(next);
    onClose();
  };

  return (
    <>
      {open && <button type="button" className="sidebar-backdrop" aria-label="Close menu" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'is-open' : ''}`} aria-label="Stintcraft sidebar">
        <div className="sidebar-top">
          <button type="button" className="brand" onClick={() => go('garage')} aria-label="Stintcraft home">
            <BrandMark />
            <span className="brand-text">
              <strong>STINTCRAFT</strong>
              <small>Setup Studio</small>
            </span>
          </button>
          <button type="button" className="mobile-close" onClick={onClose} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>

        <div className="pit-card-wrap" ref={switcherRef}>
          <span className="side-label">{driverName?.trim() ? `${driverName.trim()}'s pit` : 'In the pit'}</span>
          <button
            type="button"
            className={`pit-card ${switcherOpen ? 'is-open' : ''}`}
            onClick={() => setSwitcherOpen((value) => !value)}
            aria-expanded={switcherOpen}
            aria-haspopup="listbox"
          >
            <span className="pit-card-top">
              <span className="pit-class">{activeSetup.carClass}</span>
              <span className="pit-source">{activeSetup.source.kind === 'sample' ? 'DEMO' : 'FILE'}</span>
            </span>
            <strong>{activeSetup.carName}</strong>
            <span className="pit-track">
              <MapPin size={12} />
              {activeSetup.track}
            </span>
            {!nameIsTrack(activeSetup) && <span className="pit-setup-name">{activeSetup.name}</span>}
            <span className="pit-chevron">
              <ChevronDown size={16} />
            </span>
          </button>

          {switcherOpen && (
            <div className="switcher-menu" role="listbox" aria-label="Saved setups">
              <div className="switcher-head">
                <span>Your garage</span>
                <span>{setups.length} setups</span>
              </div>
              <div className="switcher-list">
                {setups.map((setup) => {
                  const active = setup.id === activeSetup.id;
                  return (
                    <button
                      key={setup.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`switcher-item ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        onSelectSetup(setup.id);
                        setSwitcherOpen(false);
                      }}
                    >
                      <span className="switcher-item-body">
                        <strong>{setup.name}</strong>
                        <small>
                          {setup.carName} · {setup.track}
                        </small>
                      </span>
                      {active && <Check size={15} />}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="switcher-import"
                onClick={() => {
                  setSwitcherOpen(false);
                  onOpenCreate();
                  onClose();
                }}
              >
                <Plus size={15} />
                Create setup
              </button>
              <button
                type="button"
                className="switcher-import"
                onClick={() => {
                  setSwitcherOpen(false);
                  onOpenImport();
                  onClose();
                }}
              >
                <Upload size={15} />
                Import setup
              </button>
            </div>
          )}
        </div>

        <nav className="side-nav" aria-label="Main navigation">
          <span className="side-label">Workbench</span>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.page;
            return (
              <button
                key={item.page}
                type="button"
                className={`nav-item ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => go(item.page)}
              >
                <span className="nav-icon">
                  <Icon size={18} strokeWidth={1.9} />
                </span>
                <span className="nav-label">{item.label}</span>
                {item.page === 'engineer' && engineerCount > 0 && (
                  <span className="nav-badge">{engineerCount}</span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            className="nav-item"
            onClick={() => window.location.assign(new URL(dropPageHref(), window.location.href).toString())}
          >
            <span className="nav-icon">
              <Upload size={18} strokeWidth={1.9} />
            </span>
            <span className="nav-label">Auto Drop</span>
          </button>
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-foot">
          <button
            type="button"
            className="btn btn-on-dark btn-block"
            onClick={() => {
              onOpenCustomize();
              onClose();
            }}
          >
            <Palette size={15} />
            Customize
          </button>
          <button
            type="button"
            className="btn btn-outline-light btn-block"
            onClick={() => {
              onOpenImport();
              onClose();
            }}
          >
            <Upload size={15} />
            Import setup
          </button>
          <button
            type="button"
            className="btn btn-outline-light btn-block"
            onClick={() => {
              onOpenTeam();
              onClose();
            }}
          >
            <Users size={15} />
            Team &amp; backup
          </button>
          <div className="privacy-note">
            <Lock size={12} />
            <span>Your setups stay in this browser.</span>
          </div>
          <div className="sidebar-tech">{GAME_TEXT.readerLabel}</div>
          <a className="sidebar-game-link" href={studioPageHref() === 'index.html' ? 'lmu.html' : 'index.html'} style={{ fontSize: 12, marginTop: 6, display: 'inline-block', color: 'inherit', opacity: 0.75 }}>
            {isLmu() ? 'Switch to iRacing Studio' : 'Switch to LMU Studio'}
          </a>
        </div>
      </aside>
    </>
  );
}
