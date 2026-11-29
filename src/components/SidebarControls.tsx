import { FolderPlus, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { ScanConfig, ScanFolder } from '../types/simulator';

interface SidebarControlsProps {
  folders: ScanFolder[];
  extraPresetsAvailable: boolean;
  onToggleFolder: (id: string) => void;
  onAddPresetFolder: () => void;
  config: ScanConfig;
  onUpdateConfig: (patch: Partial<ScanConfig>) => void;
  onResetSimulator: () => void;
}

export function SidebarControls({
  folders,
  extraPresetsAvailable,
  onToggleFolder,
  onAddPresetFolder,
  config,
  onUpdateConfig,
  onResetSimulator,
}: SidebarControlsProps) {
  return (
    <aside className="w-[268px] shrink-0 bg-white border border-[#E2E6EC] rounded-xl p-4 flex flex-col gap-5 overflow-y-auto">
      {/* Folders Section */}
      <section className="flex flex-col gap-2.5">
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

        <div className="flex flex-col gap-1.5">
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

      {/* Detection Mode & Perceptual Similarity */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#4B5563]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#111827]">Detection Engine</h2>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-[#111827] cursor-pointer">
          <input
            type="checkbox"
            checked={config.detectExact}
            onChange={(e) => onUpdateConfig({ detectExact: e.target.checked })}
            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
          />
          <span>Exact duplicates (BLAKE3)</span>
        </label>

        <label className="flex items-center gap-2.5 text-xs text-[#111827] cursor-pointer">
          <input
            type="checkbox"
            checked={config.detectSimilar}
            onChange={(e) => onUpdateConfig({ detectSimilar: e.target.checked })}
            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
          />
          <span>Similar images (64-bit dHash)</span>
        </label>

        <div
          className={`p-3 rounded-lg bg-[#F6F7F9] border border-[#E2E6EC] flex flex-col gap-2 transition-opacity ${
            config.detectSimilar ? 'opacity-100' : 'opacity-50 pointer-events-none'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#4B5563]">Similarity threshold</span>
            <span className="font-mono font-semibold text-[#0F6CBD] tabular-nums">
              {config.similarityThreshold}%
            </span>
          </div>
          <input
            type="range"
            min={75}
            max={99}
            step={1}
            value={config.similarityThreshold}
            onChange={(e) =>
              onUpdateConfig({ similarityThreshold: Number(e.target.value) })
            }
            aria-label="Perceptual similarity threshold percentage"
            className="w-full accent-[#0F6CBD] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums">
            <span>75% Loose</span>
            <span>88% Balanced</span>
            <span>99% Strict</span>
          </div>
        </div>
      </section>

      <div className="h-px bg-[#E2E6EC]" />

      {/* Windows Safety Guards */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#111827]">Windows Safety Guards</h2>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[#4B5563] cursor-pointer">
          <input
            type="checkbox"
            checked={config.skipCloudPlaceholders}
            onChange={(e) =>
              onUpdateConfig({ skipCloudPlaceholders: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
          />
          <span>Skip OneDrive offline placeholders</span>
        </label>

        <label className="flex items-start gap-2.5 text-xs text-[#4B5563] cursor-pointer">
          <input
            type="checkbox"
            checked={config.skipReparsePoints}
            onChange={(e) =>
              onUpdateConfig({ skipReparsePoints: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
          />
          <span>Skip junctions &amp; symlinks</span>
        </label>

        <label className="flex items-start gap-2.5 text-xs text-[#4B5563] cursor-pointer">
          <input
            type="checkbox"
            checked={config.dedupeHardLinks}
            onChange={(e) =>
              onUpdateConfig({ dedupeHardLinks: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
          />
          <span>Treat NTFS hard links as one file</span>
        </label>

        <label className="flex items-start gap-2.5 text-xs text-[#4B5563] cursor-pointer">
          <input
            type="checkbox"
            checked={config.excludeSystemPaths}
            onChange={(e) =>
              onUpdateConfig({ excludeSystemPaths: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
          />
          <span>Exclude Windows &amp; Recycle Bin</span>
        </label>
      </section>

      <div className="mt-auto pt-2 border-t border-[#E2E6EC]">
        <button
          type="button"
          onClick={onResetSimulator}
          className="w-full py-2 px-3 text-xs font-medium text-[#4B5563] bg-[#F6F7F9] hover:bg-[#E9ECEF] border border-[#E2E6EC] rounded-md transition-colors cursor-pointer"
        >
          Reset Sample Library
        </button>
      </div>
    </aside>
  );
}
