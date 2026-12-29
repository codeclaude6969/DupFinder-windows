import { useRef } from 'react';
import { RiFolderLine as Folder, RiImageLine as ImageIcon, RiPlayFill as Play, RiCloseLine as X } from '@remixicon/react';
import { ScanFolder } from '../../types/simulator';
import { Button, IconButton, SourceIcon } from '../common';

interface WelcomeStageProps {
  folders: ScanFolder[];
  hasResults: boolean;
  onSelectFolderFiles: (files: FileList) => void;
  onImportImageFiles: (files: FileList) => void;
  onRemoveFolder: (id: string) => void;
  onOpenFolders: () => void;
  onStartScan: () => void;
  onViewResults: () => void;
}

export function WelcomeStage({
  folders,
  hasResults,
  onSelectFolderFiles,
  onImportImageFiles,
  onRemoveFolder,
  onOpenFolders,
  onStartScan,
  onViewResults,
}: WelcomeStageProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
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
    <div className="relative flex-1 bg-[var(--cf-surface)] flex flex-col items-center justify-center px-8 py-10 gap-3.5 overflow-auto">
      <img
        src="/assets/import_bg.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-90"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 cf-import-veil"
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
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportImageFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Clean flat icon mark directly on canvas (no dropzone card) */}
      <div className="relative z-10 cf-enter-up w-14 h-14 rounded-[16px] bg-[var(--cf-ctrl-fill)] text-[var(--cf-accent)] flex items-center justify-center">
        <ImageIcon className="w-6 h-6" aria-hidden="true" />
      </div>

      <div className="relative z-10 cf-enter-up flex flex-col items-center gap-1.5 text-center">
        <h1 className="text-[23px] font-bold tracking-tight text-[var(--cf-text-strong)] font-[var(--font-display)]">
          Add photos to scan
        </h1>
        <p className="text-[12.5px] text-[var(--cf-text-muted)] max-w-sm leading-relaxed">
          Finds exact duplicates and similar photos locally.
        </p>
      </div>

      <div className="relative z-10 cf-enter-up pt-1.5 flex items-center justify-center gap-2.5">
        <Button
          variant={enabledFolders.length > 0 ? 'secondary' : 'primary'}
          size="md"
          icon={<Folder className="w-3.5 h-3.5" aria-hidden="true" />}
          onClick={() => folderInputRef.current?.click()}
        >
          Select Folder
        </Button>
        <Button
          variant="secondary"
          size="md"
          icon={<ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />}
          onClick={() => imageInputRef.current?.click()}
        >
          Import Images
        </Button>
      </div>

      {/* Compact single-line selection summary */}
      {enabledFolders.length > 0 ? (
        <div className="relative z-10 cf-enter-up pt-2.5 flex flex-col items-center gap-2.5 w-full">
          <div className="w-full max-w-[400px] h-[38px] rounded-[11px] bg-[var(--cf-rail)] pl-3 pr-1.5 flex items-center gap-2">
            <SourceIcon isFile={showImageIcon} />
            <span
              title={singleFolder ? singleFolder.path : undefined}
              className="flex-1 min-w-0 truncate text-[12px] font-medium text-[var(--cf-text-strong)] tabular-nums"
            >
              {summaryLabel}
            </span>
            <Button variant="subtle" size="xs" onClick={onOpenFolders}>
              Manage
            </Button>
            {singleFolder && (
              <IconButton
                size="xs"
                variant="subtle"
                aria-label={`Remove ${singleFolder.label}`}
                onClick={() => onRemoveFolder(singleFolder.id)}
                className="hover:text-[var(--cf-danger)]"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </IconButton>
            )}
          </div>

          <div className="flex items-center justify-center gap-2.5">
            <Button
              variant="primary"
              size="md"
              icon={<Play className="w-3 h-3 fill-current" aria-hidden="true" />}
              onClick={onStartScan}
            >
              Start Scan
            </Button>
            {hasResults && (
              <Button variant="subtle" size="md" onClick={onViewResults}>
                Last Results
              </Button>
            )}
          </div>
        </div>
      ) : (
        hasResults && (
          <div className="relative z-10 pt-1">
            <Button variant="subtle" size="md" onClick={onViewResults}>
              Last Results
            </Button>
          </div>
        )
      )}
    </div>
  );
}
