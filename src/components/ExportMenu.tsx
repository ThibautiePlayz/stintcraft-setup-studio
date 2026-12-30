import {
  Check,
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  FileCog,
  FolderOpen,
  Package,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SavedSetup } from '../types';
import { supportsIracingFolder } from '../lib/iracingFolder';

export type ExportKind = 'sto' | 'iracing' | 'json' | 'csv' | 'packet';

export function ExportMenu({
  setup,
  onExport,
  variant = 'solid',
}: {
  setup: SavedSetup;
  onExport: (kind: ExportKind) => void;
  variant?: 'solid' | 'ghost' | 'dark';
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [setup.id]);

  const buttonClass =
    variant === 'solid'
      ? 'btn btn-ink btn-sm'
      : variant === 'dark'
        ? 'btn btn-on-dark btn-sm'
        : 'btn btn-ghost btn-sm';

  const items: {
    kind: ExportKind;
    title: string;
    sub: string;
    icon: typeof Download;
    disabled?: boolean;
  }[] = [
    {
      kind: 'sto',
      title: 'iRacing setup file',
      sub: '.sto · STO v3 container',
      icon: FileCog,
      disabled: !setup.stoMeta || !setup.rawFields.length,
    },
    {
      kind: 'iracing',
      title: 'Save to iRacing folder',
      sub: supportsIracingFolder()
        ? 'Pick Documents/iRacing/setups once · writes to the car/track folder'
        : 'Needs Chrome or Edge on desktop',
      icon: FolderOpen,
      disabled: !setup.stoMeta || !setup.rawFields.length || !supportsIracingFolder(),
    },
    {
      kind: 'json',
      title: 'Stintcraft backup',
      sub: '.stintcraft.json · every field and baseline',
      icon: FileJson,
    },
    {
      kind: 'csv',
      title: 'Setup sheet',
      sub: '.csv · share, print or read',
      icon: FileSpreadsheet,
    },
    {
      kind: 'packet',
      title: 'Garage packet',
      sub: '.stintcraft · all setups, runs and ratings',
      icon: Package,
    },
  ];

  return (
    <div className="export-menu" ref={wrapRef}>
      <button
        type="button"
        className={buttonClass}
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Download size={15} />
        Export
        <ChevronDown size={14} className={open ? 'chevron-open' : ''} />
      </button>
      {open && (
        <div className="export-popover" role="menu">
          <div className="export-popover-head">Export setup</div>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.kind}
                type="button"
                role="menuitem"
                className="export-item"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  onExport(item.kind);
                }}
              >
                <span className="export-item-icon">
                  <Icon size={17} />
                </span>
                <span className="export-item-text">
                  <strong>{item.title}</strong>
                  <small>{item.sub}</small>
                </span>
              </button>
            );
          })}
          <div className="export-note">
            <Check size={12} />
            .sto exports run pre-export checks first. Check that the file loads in iRacing before replacing a setup.
          </div>
        </div>
      )}
    </div>
  );
}
