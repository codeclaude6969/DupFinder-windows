import { Folder, Plus, Settings, Trash2 } from 'lucide-react';
import { SUBTLE_PANEL, SURFACE_CARD } from '../../theme/tokens';
import { ScanFolder, ScanMode } from '../../types/simulator';
import { Button, IconButton } from '../common';

interface FolderSelectStageProps {
  scanMode: ScanMode;
  folders: ScanFolder[];
  extraPresetsAvailable: boolean;
  onToggleFolder: (id: string) => void;
  onToggleAll: (enabled: boolean) => void;
  onRemoveFolder: (id: string) => void;
  onAddFolder: () => void;
  onOpenSettings: () => void;
  onBack: () => void;
  onStartScan: () => void;
}

export function FolderSelectStage({
  scanMode,
  folders,
  extraPresetsAvailable,
  onToggleFolder,
  onToggleAll,
  onRemoveFolder,
  onAddFolder,
  onOpenSettings,
  onBack,
  onStartScan,
}: FolderSelectStageProps) {
  const allSelected = folders.length > 0 && folders.every((f) => f.enabled);
  const anySelected = folders.some((f) => f.enabled);

  return (
    <div className="flex-1 bg-[var(--cf-surface)] flex flex-col justify-center px-12 py-6 overflow-y-auto">
      <div className="w-full max-w-[720px] mx-auto flex flex-col gap-3.5">
        <div className="text-center space-y-1">
          <h1 className="text-[20px] font-bold text-[var(--cf-text-strong)] tracking-tight">
            {scanMode === 'similar'
              ? 'Select folders for similar photos'
              : 'Select folders to scan'}
          </h1>
          <p className="text-[12px] text-[var(--cf-text-muted)]">
            Choose drives or drop any folder into this window to include it.
          </p>
        </div>

        <div className={`${SURFACE_CARD} overflow-hidden`}>
          <label className="h-9 px-3.5 bg-[var(--cf-rail)] border-b border-[var(--cf-hairline)] flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => onToggleAll(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-[var(--cf-border)] accent-[var(--cf-accent)] cursor-pointer"
            />
            <span className="text-[12px] font-medium text-[var(--cf-text)]">Select all</span>
          </label>

          <div className="max-h-[268px] overflow-y-auto divide-y divide-[var(--cf-tile)]">
            {folders.map((folder) => (
              <div
                key={folder.id}
                onClick={() => onToggleFolder(folder.id)}
                className="h-9 px-3.5 flex items-center gap-2.5 hover:bg-[var(--cf-hover)] cursor-pointer group transition-colors"
              >
                <input
                  type="checkbox"
                  checked={folder.enabled}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleFolder(folder.id)}
                  aria-label={`Include ${folder.path}`}
                  className="w-3.5 h-3.5 rounded border-[var(--cf-border)] accent-[var(--cf-accent)] cursor-pointer shrink-0"
                />
                <Folder
                  className={`w-3.5 h-3.5 shrink-0 ${
                    folder.enabled ? 'text-[var(--cf-accent)]' : 'text-[var(--cf-text-muted)]'
                  }`}
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0 text-[12.5px] font-medium text-[var(--cf-text-strong)] truncate">
                  {folder.path}
                </span>
                {folder.isCloudSynced && (
                  <span className="text-[11px] font-semibold text-[var(--cf-accent)] shrink-0">
                    Cloud
                  </span>
                )}
                <IconButton
                  variant="subtle"
                  size="xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveFolder(folder.id);
                  }}
                  title={`Remove ${folder.path}`}
                  aria-label={`Remove ${folder.path}`}
                  className="opacity-0 group-hover:opacity-100 hover:!bg-[var(--cf-danger-soft)] hover:!text-[var(--cf-danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </IconButton>
              </div>
            ))}
          </div>

          <div className="h-10 px-3.5 border-t border-[var(--cf-hairline)] flex items-center justify-between">
            <button
              type="button"
              disabled={!extraPresetsAvailable}
              onClick={onAddFolder}
              className="inline-flex items-center gap-2 text-[12px] font-semibold text-[var(--cf-accent)] hover:text-[var(--cf-accent-hover)] disabled:text-[#9CA3AF] cursor-pointer disabled:cursor-not-allowed"
            >
              <span className="w-4 h-4 rounded-full bg-[var(--cf-accent)] text-white inline-flex items-center justify-center">
                <Plus className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />
              </span>
              <span>{extraPresetsAvailable ? 'Add Folder' : 'Sample folders added'}</span>
            </button>
            <span className="text-[11px] text-[var(--cf-text-muted)]">Drag &amp; drop supported</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className={`h-9 px-3.5 ${SUBTLE_PANEL} hover:bg-[var(--cf-tile)] flex items-center justify-between text-[12px] font-medium text-[var(--cf-text)] cursor-pointer transition-colors`}
        >
          <span>Detection &amp; safety settings</span>
          <Settings className="w-3.5 h-3.5 text-[var(--cf-text-muted)]" aria-hidden="true" />
        </button>

        <div className="pt-1 flex items-center justify-center gap-2.5">
          <Button variant="secondary" size="md" onClick={onBack}>
            Back
          </Button>
          <Button variant="primary" size="md" disabled={!anySelected} onClick={onStartScan}>
            Start Scan
          </Button>
        </div>
      </div>
    </div>
  );
}
