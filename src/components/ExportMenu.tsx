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
import { supportsLmuFolder } from '../lib/lmuFolder';
import { isLmu } from '../lib/game';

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
  const lmu = isLmu();
  const hasFileData = lmu ? Boolean(setup.svmMeta) : Boolean(setup.stoMeta);
  const canSaveFolder = lmu ? supportsLmuFolder() : supportsIracingFolder();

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
      title: lmu ? 'LMU setup file' : 'iRacing setup file',
      sub: lmu ? '.svm · Le Mans Ultimate setup' : '.sto · STO v3 container',
      icon: FileCog,
      disabled: !hasFileData || !setup.rawFields.length,
    },
    {
      kind: 'iracing',
      title: lmu ? 'Save to LMU Settings folder' : 'Save to iRacing folder',
      sub: canSaveFolder
        ? lmu
          ? 'Pick UserData/player/Settings once · writes to the track folder'
          : 'Pick Documents/iRacing/setups once · writes to the car/track folder'
        : 'Needs Chrome or Edge on desktop',
      icon: FolderOpen,
      disabled: !hasFileData || !setup.rawFields.length || !canSaveFolder,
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
            {lmu ? '.svm' : '.sto'} exports run pre-export checks first. Check that the file loads in {lmu ? 'Le Mans Ultimate' : 'iRacing'} before replacing a setup.
          </div>
        </div>
      )}
    </div>
  );
}
