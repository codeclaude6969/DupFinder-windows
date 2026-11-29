import { Settings, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { ScanConfig } from '../types/simulator';

interface SettingsModalProps {
  isOpen: boolean;
  config: ScanConfig;
  onUpdateConfig: (patch: Partial<ScanConfig>) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export function SettingsModal({
  isOpen,
  config,
  onUpdateConfig,
  onResetDefaults,
  onClose,
}: SettingsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111827]/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#E2E6EC] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E2E6EC] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-[#0F6CBD]" aria-hidden="true" />
            <div>
              <h2 id="settings-modal-title" className="text-base font-semibold text-[#111827]">
                Scan &amp; Safety Settings
              </h2>
              <p className="text-xs text-[#6B7280]">
                Detection thresholds, Offline Vision AI, and Windows protections
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F0F2F5] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 overflow-y-auto">
          <section className="p-4 rounded-lg bg-[#F6F7F9] border border-[#E2E6EC] flex flex-col gap-3">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#4B5563]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#111827]">Detection Engine</h3>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#111827] cursor-pointer">
              <input
                type="checkbox"
                checked={config.detectExact}
                onChange={(e) => onUpdateConfig({ detectExact: e.target.checked })}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
              />
              <span>Exact duplicates (BLAKE3 cryptographic match)</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#111827] cursor-pointer">
              <input
                type="checkbox"
                checked={config.detectSimilar}
                onChange={(e) => onUpdateConfig({ detectSimilar: e.target.checked })}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
              />
              <span>Similar images (Offline AI + Perceptual)</span>
            </label>

            <div
              className={`p-3 rounded-lg bg-white border border-[#E2E6EC] flex flex-col gap-2 transition-opacity ${
                config.detectSimilar ? 'opacity-100' : 'opacity-50 pointer-events-none'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#4B5563]">Similarity threshold (1–100%)</span>
                <span className="font-mono font-semibold text-[#0F6CBD] tabular-nums">
                  {config.similarityThreshold}%
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={100}
                step={1}
                value={config.similarityThreshold}
                onChange={(e) => onUpdateConfig({ similarityThreshold: Number(e.target.value) })}
                aria-label="Perceptual similarity threshold percentage"
                className="w-full accent-[#0F6CBD] cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums">
                <span>1% Broad</span>
                <span>88% Balanced</span>
                <span>100% Exact</span>
              </div>
            </div>
          </section>

          <section className="p-4 rounded-lg bg-[#F6F7F9] border border-[#E2E6EC] flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#111827]">Windows Safety Guards</h3>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#4B5563] cursor-pointer">
              <input
                type="checkbox"
                checked={config.skipCloudPlaceholders}
                onChange={(e) => onUpdateConfig({ skipCloudPlaceholders: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
              />
              <span>Skip OneDrive offline placeholders</span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[#4B5563] cursor-pointer">
              <input
                type="checkbox"
                checked={config.skipReparsePoints}
                onChange={(e) => onUpdateConfig({ skipReparsePoints: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
              />
              <span>Skip NTFS junctions &amp; symlinks</span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[#4B5563] cursor-pointer">
              <input
                type="checkbox"
                checked={config.dedupeHardLinks}
                onChange={(e) => onUpdateConfig({ dedupeHardLinks: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
              />
              <span>Treat NTFS hard links as one physical file</span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[#4B5563] cursor-pointer">
              <input
                type="checkbox"
                checked={config.excludeSystemPaths}
                onChange={(e) => onUpdateConfig({ excludeSystemPaths: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer"
              />
              <span>Exclude Windows, Program Files &amp; Recycle Bin</span>
            </label>
          </section>
        </div>

        <div className="px-5 py-3.5 bg-[#F6F7F9] border-t border-[#E2E6EC] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3 py-1.5 text-xs font-medium text-[#4B5563] bg-white hover:bg-[#E9ECEF] border border-[#E2E6EC] rounded-md cursor-pointer"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0B5AA0] rounded-md cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
