import { useRef } from 'react';
import { Folder, Image as ImageIcon, Play, X } from 'lucide-react';
import { ScanFolder } from '../../types/simulator';
import { Button, IconButton } from '../common';

interface WelcomeStageProps {
  folders: ScanFolder[];
  isDragOver: boolean;
  hasResults: boolean;
  onSelectFolderFiles: (files: FileList) => void;
  onImportImageFiles: (files: FileList) => void;
  onRemoveFolder: (id: string) => void;
  onStartScan: () => void;
  onViewResults: () => void;
}

export function WelcomeStage({
  folders,
  isDragOver,
  hasResults,
  onSelectFolderFiles,
  onImportImageFiles,
  onRemoveFolder,
  onStartScan,
  onViewResults,
}: WelcomeStageProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const enabledFolders = folders.filter((f) => f.enabled);

  return (
    <div className="flex-1 bg-[var(--cf-surface)] flex flex-col items-center justify-center px-8 py-8 gap-5 overflow-auto">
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

      {/* Centered flat minimal dropzone */}
      <div
        className={`w-full max-w-[540px] min-h-[280px] rounded-[24px] p-9 flex flex-col items-center justify-center text-center gap-2.5 transition-colors duration-150 ${
          isDragOver
            ? 'bg-[var(--cf-accent-soft)] border-2 border-[var(--cf-accent)]'
            : 'bg-[#FAFAFB] border border-[var(--cf-hairline)]'
        }`}
      >
        <div
          className={`w-14 h-14 rounded-[16px] flex items-center justify-center mb-1 transition-colors duration-150 ${
            isDragOver ? 'bg-[var(--cf-accent)] text-white' : 'bg-[var(--cf-ctrl-fill)] text-[var(--cf-accent)]'
          }`}
        >
          <ImageIcon className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
        </div>

        <h1
          className={`text-[21px] font-bold tracking-tight font-[var(--font-display)] ${
            isDragOver ? 'text-[var(--cf-accent)]' : 'text-[var(--cf-text-strong)]'
          }`}
        >
          {isDragOver ? 'Drop to add' : 'Drop photos or folders'}
        </h1>

        <p className="text-[12.5px] text-[var(--cf-text-muted)] max-w-sm leading-relaxed">
          Detects exact duplicates and similar photos locally.
        </p>

        <div className="mt-3 flex items-center justify-center gap-2.5">
          <Button
            variant="primary"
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
      </div>

      {/* Minimal queued selection list (shown only when items are enabled) */}
      {enabledFolders.length > 0 ? (
        <div className="w-full max-w-[540px] flex flex-col gap-2">
          <div className="rounded-[12px] bg-[#FAFAFB] max-h-[180px] overflow-y-auto py-1">
            {enabledFolders.map((folder) => (
              <div
                key={folder.id}
                className="h-[34px] px-3 flex items-center gap-2 hover:bg-[var(--cf-row-hover)] transition-colors"
              >
                <Folder
                  className="w-3.5 h-3.5 text-[var(--cf-accent)] shrink-0"
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0 truncate text-[12px] font-medium text-[var(--cf-text-strong)]">
                  {folder.path}
                </span>
                <IconButton
                  size="xs"
                  variant="subtle"
                  aria-label={`Remove ${folder.path}`}
                  onClick={() => onRemoveFolder(folder.id)}
                  className="hover:text-[var(--cf-danger)]"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </IconButton>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-center gap-2.5 pt-0.5">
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
          <Button variant="subtle" size="md" onClick={onViewResults}>
            Last Results
          </Button>
        )
      )}
    </div>
  );
}
