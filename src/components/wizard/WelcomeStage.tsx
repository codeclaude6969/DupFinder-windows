import { useRef } from 'react';
import {
  RiCloseLine as WinClose,
  RiCheckboxBlankLine as WinMax,
  RiSubtractLine as WinMin,
  RiCloseLine as X,
} from '@remixicon/react';
import { ScanFolder } from '../../types/simulator';
import { Button, IconButton, SourceIcon } from '../common';

interface WelcomeStageProps {
  folders: ScanFolder[];
  hasResults: boolean;
  onSelectFolderFiles: (files: FileList) => void;
  onImportImageFiles: (files: FileList) => void;
  onRemoveFolder: (id: string) => void;
  onOpenFolders: () => void;
  onOpenSettings: () => void;
  onStartScan: () => void;
  onViewResults: () => void;
}

const ARC_TILES: { id: number; className: string }[] = [
  {
    id: 0,
    className:
      'left-[170px] top-[425px] rotate-0 bg-[linear-gradient(135deg,#9BC2F2,#5A8ED6)] shadow-[0_0_34px_6px_rgba(111,167,235,0.45)]',
  },
  {
    id: 1,
    className:
      'left-[187px] top-[320px] -rotate-[72deg] bg-[linear-gradient(135deg,#FFA53B,#E65A00)] shadow-[0_0_34px_6px_rgba(255,120,31,0.45)]',
  },
  {
    id: 2,
    className:
      'left-[235px] top-[225px] -rotate-[54deg] bg-[linear-gradient(135deg,#FF6EC7,#D4208C)] shadow-[0_0_34px_6px_rgba(240,56,168,0.45)]',
  },
  {
    id: 3,
    className:
      'left-[310px] top-[150px] -rotate-[36deg] bg-[linear-gradient(135deg,#48C4F5,#0D78C9)] shadow-[0_0_34px_6px_rgba(30,160,235,0.45)]',
  },
  {
    id: 4,
    className:
      'left-[405px] top-[102px] -rotate-[18deg] bg-[linear-gradient(135deg,#BA1E1A,#4D0504)] shadow-[0_0_34px_6px_rgba(166,22,20,0.45)]',
  },
  {
    id: 5,
    className:
      'left-[510px] top-[85px] rotate-0 bg-[linear-gradient(135deg,#B86BFF,#7416D1)] shadow-[0_0_34px_6px_rgba(155,48,255,0.45)]',
  },
  {
    id: 6,
    className:
      'left-[615px] top-[102px] rotate-[18deg] bg-[linear-gradient(135deg,#8CD9FA,#3AAAE0)] shadow-[0_0_34px_6px_rgba(95,196,245,0.45)]',
  },
  {
    id: 7,
    className:
      'left-[710px] top-[150px] rotate-[36deg] bg-[linear-gradient(135deg,#FF6A45,#E02B14)] shadow-[0_0_34px_6px_rgba(255,72,36,0.45)]',
  },
  {
    id: 8,
    className:
      'left-[785px] top-[225px] rotate-[54deg] bg-[linear-gradient(135deg,#3576EB,#0E349E)] shadow-[0_0_34px_6px_rgba(26,90,224,0.45)]',
  },
  {
    id: 9,
    className:
      'left-[833px] top-[320px] rotate-[72deg] bg-[linear-gradient(135deg,#3575E6,#113C9E)] shadow-[0_0_34px_6px_rgba(34,96,216,0.45)]',
  },
  {
    id: 10,
    className:
      'left-[850px] top-[425px] rotate-0 bg-[linear-gradient(135deg,#E84D52,#A81C22)] shadow-[0_0_34px_6px_rgba(212,45,53,0.45)]',
  },
];

export function WelcomeStage({
  folders,
  hasResults,
  onSelectFolderFiles,
  onRemoveFolder,
  onOpenFolders,
  onOpenSettings,
  onStartScan,
  onViewResults,
}: WelcomeStageProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const enabledFolders = folders.filter((f) => f.enabled);
  const singleFolder = enabledFolders.length === 1 ? enabledFolders[0] : null;
  const fileCount = enabledFolders.filter((f) => f.isFile).length;
  const showImageIcon = enabledFolders.length > 0 && fileCount === enabledFolders.length;
  const summaryLabel = singleFolder
    ? singleFolder.label
    : fileCount === enabledFolders.length
      ? `${fileCount} images selected`
      : fileCount === 0
        ? `${enabledFolders.length} folders selected`
        : `${enabledFolders.length} items selected`;

  return (
    <div className="relative flex-1 min-h-0 bg-[var(--cf-launch-bg)] overflow-hidden flex items-center justify-center select-none">
      {/* Radial lavender centre glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[1120px] h-[680px] left-1/2 top-1/2 -translate-x-1/2 translate-y-[-310px] cf-launch-glow"
      />

      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onSelectFolderFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Pinned Top-Left Navigation */}
      <nav
        aria-label="Launch navigation"
        className="absolute left-12 top-6 z-20 flex items-center gap-1.5"
      >
        <button
          type="button"
          onClick={() => (enabledFolders.length > 0 ? onStartScan() : folderInputRef.current?.click())}
          className="h-11 px-4 rounded-[12px] text-[14px] font-normal text-[var(--cf-launch-text-nav)] hover:text-[var(--cf-launch-text)] active:bg-[var(--cf-launch-hover-wash)] transition-colors cursor-pointer"
        >
          Scan
        </button>
        <button
          type="button"
          onClick={() => (hasResults ? onViewResults() : onOpenFolders())}
          className="h-11 px-4 rounded-[12px] text-[14px] font-normal text-[var(--cf-launch-text-nav)] hover:text-[var(--cf-launch-text)] active:bg-[var(--cf-launch-hover-wash)] transition-colors cursor-pointer"
        >
          History
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="h-11 px-4 rounded-[12px] text-[14px] font-normal text-[var(--cf-launch-text-nav)] hover:text-[var(--cf-launch-text)] active:bg-[var(--cf-launch-hover-wash)] transition-colors cursor-pointer"
        >
          Settings
        </button>
      </nav>

      {/* Pinned Top-Right Window Controls (visual parity with frameless desktop shell) */}
      <div
        aria-hidden="true"
        className="absolute right-3 top-3 z-20 flex items-center gap-0.5"
      >
        <div className="w-11 h-11 rounded-[12px] flex items-center justify-center text-[var(--cf-launch-icon)] hover:bg-[var(--cf-launch-hover-wash)] active:bg-[var(--cf-launch-press-wash)] transition-colors">
          <WinMin className="w-3.5 h-3.5" />
        </div>
        <div className="w-11 h-11 rounded-[12px] flex items-center justify-center text-[var(--cf-launch-icon)] hover:bg-[var(--cf-launch-hover-wash)] active:bg-[var(--cf-launch-press-wash)] transition-colors">
          <WinMax className="w-3 h-3" />
        </div>
        <div className="w-11 h-11 rounded-[12px] flex items-center justify-center text-[var(--cf-launch-icon)] hover:bg-[var(--cf-launch-danger)] hover:text-white active:bg-[var(--cf-launch-danger-pressed)] transition-colors">
          <WinClose className="w-3.5 h-3.5" />
        </div>
      </div>

      {/* Centred 1100x720 Arc Stage */}
      <div className="relative z-10 w-[1100px] h-[720px] shrink-0 origin-center scale-[0.76] md:scale-[0.88] xl:scale-100">
        {ARC_TILES.map((tile) => (
          <div
            key={tile.id}
            className={`absolute w-[80px] h-[80px] rounded-[20px] overflow-hidden ${tile.className}`}
          >
            <img
              src={`/assets/tiles/${tile.id}.jpg`}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover pointer-events-none"
            />
          </div>
        ))}

        {/* Centre Hero Block */}
        <div className="absolute left-[310px] top-[280px] w-[480px] flex flex-col items-center gap-[14px] text-center">
          <h1 className="text-[36px] leading-tight font-bold tracking-tight text-[var(--cf-launch-text)] font-[var(--font-display)]">
            Prism
          </h1>
          <p className="max-w-[420px] text-[16px] leading-[1.5] font-normal text-[var(--cf-launch-text-muted)]">
            Find duplicate photos, keep the best shot, and clear out the rest.
          </p>

          <div className="pt-[22px] flex items-center justify-center">
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="h-11 px-7 rounded-[22px] bg-[var(--cf-launch-text)] hover:bg-[var(--cf-launch-btn-hover)] active:bg-[var(--cf-launch-btn-pressed)] text-white text-[15px] font-semibold transition-colors cursor-pointer"
            >
              Select folder
            </button>
          </div>

          {enabledFolders.length > 0 && (
            <div className="pt-2 flex justify-center">
              <div className="w-[360px] h-9 rounded-[12px] bg-[var(--cf-launch-hover-wash)] pl-3 pr-1.5 flex items-center gap-2">
                <SourceIcon isFile={showImageIcon} />
                <span
                  title={singleFolder ? singleFolder.path : undefined}
                  className="flex-1 min-w-0 truncate text-left text-[12px] font-medium text-[var(--cf-launch-text)] tabular-nums"
                >
                  {summaryLabel}
                </span>
                <Button variant="primary" size="xs" onClick={onStartScan}>
                  Start Scan
                </Button>
                {singleFolder && (
                  <IconButton
                    size="xs"
                    variant="subtle"
                    aria-label={`Remove ${singleFolder.label}`}
                    onClick={() => onRemoveFolder(singleFolder.id)}
                    className="hover:text-[var(--cf-launch-danger)]"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </IconButton>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Pinned Bottom Footer */}
      <footer className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
        <svg
          viewBox="0 0 26 24"
          width="26"
          height="24"
          fill="none"
          aria-hidden="true"
          className="text-[var(--cf-launch-text-nav)]"
        >
          <path
            d="M13 2.5L23.5 21.5H2.5L13 2.5Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
        <span className="text-[13px] font-normal text-[var(--cf-launch-text-footer)]">
          © 2026 Prism
        </span>
      </footer>
    </div>
  );
}
