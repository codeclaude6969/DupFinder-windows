import { FolderPlus, Settings } from 'lucide-react';
import { ScanConfig, ScanFolder } from '../types/simulator';

interface SidebarControlsProps {
  folders: ScanFolder[];
  extraPresetsAvailable: boolean;
  onToggleFolder: (id: string) => void;
  onAddPresetFolder: () => void;
  config: ScanConfig;
  onOpenSettings: () => void;
  onResetSimulator: () => void;
}

export function SidebarControls({
  folders,
  extraPresetsAvailable,
  onToggleFolder,
  onAddPresetFolder,
  config,
  onOpenSettings,
  onResetSimulator,
}: SidebarControlsProps) {
  return (
    <aside className="w-[268px] shrink-0 bg-white border border-[#E2E6EC] rounded-xl p-4 flex flex-col gap-4 overflow-y-auto">
      {/* Folders Section */}
      <section className="flex flex-col gap-2.5 flex-1 min-h-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#111827]">Scan Folders</h2>
          {extraPresetsAvailable && (
            <button
              type="button"
              onClick={onAddPresetFolder}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F6CBD] hover:text-[#0B5AA0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Folder
            </button>
          )}
        </div>

        <div className="flex flex-col gap-1.5 overflow-y-auto">
          {folders.map((folder) => (
            <label
              key={folder.id}
              className={`flex items-start gap-2.5 p-2 rounded-lg border transition-colors cursor-pointer ${
                folder.enabled
                  ? 'bg-[#EAF3FC]/55 border-[#0F6CBD]/30'
                  : 'bg-[#F6F7F9] border-transparent hover:bg-[#F0F2F5]'
              }`}
            >
              <input
                type="checkbox"
                checked={folder.enabled}
                onChange={() => onToggleFolder(folder.id)}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[#111827] truncate">
                  {folder.label}
                </div>
                <div className="text-[11px] font-mono text-[#6B7280] truncate">
                  {folder.path}
                </div>
                <div className="text-[11px] text-[#6B7280] tabular-nums mt-0.5">
                  {folder.estimatedImages.toLocaleString()} images
                  {folder.isCloudSynced ? ' · Cloud folder' : ''}
                </div>
              </div>
            </label>
          ))}
        </div>
      </section>

      <div className="h-px bg-[#E2E6EC]" />

      {/* Active Settings Summary -> opens Settings Modal */}
      <div className="p-3 rounded-lg bg-[#F6F7F9] border border-[#E2E6EC] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#111827]">Active Settings</span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F6CBD] bg-white hover:bg-[#EAF3FC] border border-[#E2E6EC] rounded cursor-pointer"
          >
            <Settings className="w-3 h-3" aria-hidden="true" />
            Configure
          </button>
        </div>
        <p className="text-[11px] text-[#4B5563] tabular-nums">
          {config.detectExact ? 'Exact' : 'No Exact'} ·{' '}
          {config.detectSimilar ? `AI ≥${config.similarityThreshold}%` : 'Similar Off'}
        </p>
      </div>

      <button
        type="button"
        onClick={onResetSimulator}
        className="w-full py-2 px-3 text-xs font-medium text-[#4B5563] bg-[#F6F7F9] hover:bg-[#E9ECEF] border border-[#E2E6EC] rounded-md transition-colors cursor-pointer"
      >
        Reset Sample Library
      </button>
    </aside>
  );
}
