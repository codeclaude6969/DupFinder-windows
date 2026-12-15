import { Folder, Plus, Settings, Trash2 } from 'lucide-react';
import { ScanFolder, ScanMode } from '../../types/simulator';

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
    <div className="flex-1 bg-white flex flex-col justify-center px-10 py-6 overflow-y-auto">
      <div className="w-full max-w-[780px] mx-auto flex flex-col gap-4">
        <h1 className="text-[20px] font-bold text-[#0F172A] text-center">
          {scanMode === 'similar'
            ? 'Select folders to scan for similar photos'
            : 'Select folders to scan for duplicates'}
        </h1>

        <div className="rounded-[10px] border border-[#E2E8F0] bg-white overflow-hidden">
          <label className="h-[42px] px-4 bg-[#F1F6FF] border-b border-[#E2E8F0] flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => onToggleAll(e.target.checked)}
              className="w-4 h-4 rounded border-[#CBD5E1] accent-[#3B76F6] cursor-pointer"
            />
            <span className="text-[13px] font-medium text-[#1E293B]">Select All</span>
          </label>

          <div className="max-h-[280px] overflow-y-auto divide-y divide-[#F8FAFC]">
            {folders.map((folder) => (
              <div
                key={folder.id}
                onClick={() => onToggleFolder(folder.id)}
                className="h-10 px-4 flex items-center gap-2.5 hover:bg-[#F8FAFC] cursor-pointer group"
              >
                <input
                  type="checkbox"
                  checked={folder.enabled}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleFolder(folder.id)}
                  aria-label={`Include ${folder.path}`}
                  className="w-4 h-4 rounded border-[#CBD5E1] accent-[#3B76F6] cursor-pointer shrink-0"
                />
                <Folder
                  className="w-4 h-4 text-[#F5B731] fill-[#F5B731] shrink-0"
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0 text-[13px] font-medium text-[#1E293B] truncate">
                  {folder.path}
                </span>
                {folder.isCloudSynced && (
                  <span className="text-[11px] font-semibold text-[#3B76F6] shrink-0">Cloud</span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveFolder(folder.id);
                  }}
                  title={`Remove ${folder.path}`}
                  aria-label={`Remove ${folder.path}`}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[#FEE2E2] text-[#94A3B8] hover:text-[#DC2626] cursor-pointer transition-opacity"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <div className="h-11 px-4 border-t border-[#E2E8F0] flex items-center justify-between">
            <button
              type="button"
              disabled={!extraPresetsAvailable}
              onClick={onAddFolder}
              className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#3B76F6] hover:text-[#2563EB] disabled:text-[#94A3B8] cursor-pointer disabled:cursor-not-allowed"
            >
              <span className="w-4 h-4 rounded-full bg-[#3B76F6] text-white inline-flex items-center justify-center">
                <Plus className="w-3 h-3" strokeWidth={2.6} aria-hidden="true" />
              </span>
              <span>{extraPresetsAvailable ? 'Select Folder' : 'Sample folders added'}</span>
            </button>
            <span className="text-[12px] text-[#64748B]">or drag &amp; drop folders anywhere</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="h-[42px] px-4 rounded-[8px] bg-[#F1F6FF] hover:bg-[#EBF2FF] flex items-center justify-between text-[13px] font-semibold text-[#1E293B] cursor-pointer transition-colors"
        >
          <span>Settings</span>
          <Settings className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
        </button>

        <div className="pt-1 flex items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={onBack}
            className="w-[122px] h-[38px] rounded-[8px] border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[13px] font-medium text-[#1E293B] cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            disabled={!anySelected}
            onClick={onStartScan}
            className={`w-[122px] h-[38px] rounded-[8px] text-[13px] font-semibold text-white transition-colors ${
              anySelected
                ? 'bg-[#3B76F6] hover:bg-[#2563EB] cursor-pointer'
                : 'bg-[#BDD2FD] cursor-not-allowed'
            }`}
          >
            Scan
          </button>
        </div>
      </div>
    </div>
  );
}
