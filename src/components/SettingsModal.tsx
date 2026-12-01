import { Settings, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { ScanConfig } from '../types/simulator';
import { Button, IconButton } from './common';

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
      className="fixed inset-0 z-50 bg-[#0B0F19]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#E6E8EE] rounded-[14px] shadow-[0_12px_32px_rgba(11,15,25,0.14)] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E6E8EE] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
            <h2 id="settings-modal-title" className="text-base font-bold text-[#0B0F19]">
              Settings
            </h2>
          </div>
          <IconButton
            variant="subtle"
            size="sm"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </IconButton>
        </div>

        <div className="p-6 flex flex-col gap-5 overflow-y-auto">
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#475467]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#0B0F19]">Detection</h3>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#0B0F19] cursor-pointer">
              <input
                type="checkbox"
                checked={config.detectExact}
                onChange={(e) => onUpdateConfig({ detectExact: e.target.checked })}
                className="h-4 w-4 rounded border-[#D1D5DF] accent-[#2563EB] cursor-pointer"
              />
              <span>Exact duplicates (BLAKE3)</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#0B0F19] cursor-pointer">
              <input
                type="checkbox"
                checked={config.detectSimilar}
                onChange={(e) => onUpdateConfig({ detectSimilar: e.target.checked })}
                className="h-4 w-4 rounded border-[#D1D5DF] accent-[#2563EB] cursor-pointer"
              />
              <span>Similar images (Hybrid AI)</span>
            </label>

            <div
              className={`pt-1 flex flex-col gap-2 transition-opacity ${
                config.detectSimilar ? 'opacity-100' : 'opacity-50 pointer-events-none'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#475467]">Similarity threshold</span>
                <span className="font-mono font-bold text-[#2563EB] tabular-nums">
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
                className="cf-slider w-full"
              />
            </div>
          </section>

          <div className="h-px bg-[#E6E8EE]" />

          <section className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#0B0F19]">Safety</h3>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#475467] cursor-pointer">
              <input
                type="checkbox"
                checked={config.skipCloudPlaceholders}
                onChange={(e) => onUpdateConfig({ skipCloudPlaceholders: e.target.checked })}
                className="h-4 w-4 rounded border-[#D1D5DF] accent-[#2563EB] cursor-pointer"
              />
              <span>Skip cloud-only files</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#475467] cursor-pointer">
              <input
                type="checkbox"
                checked={config.skipReparsePoints}
                onChange={(e) => onUpdateConfig({ skipReparsePoints: e.target.checked })}
                className="h-4 w-4 rounded border-[#D1D5DF] accent-[#2563EB] cursor-pointer"
              />
              <span>Skip links &amp; junctions</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#475467] cursor-pointer">
              <input
                type="checkbox"
                checked={config.dedupeHardLinks}
                onChange={(e) => onUpdateConfig({ dedupeHardLinks: e.target.checked })}
                className="h-4 w-4 rounded border-[#D1D5DF] accent-[#2563EB] cursor-pointer"
              />
              <span>Ignore hard-link duplicates</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#475467] cursor-pointer">
              <input
                type="checkbox"
                checked={config.excludeSystemPaths}
                onChange={(e) => onUpdateConfig({ excludeSystemPaths: e.target.checked })}
                className="h-4 w-4 rounded border-[#D1D5DF] accent-[#2563EB] cursor-pointer"
              />
              <span>Protect system folders</span>
            </label>
          </section>
        </div>

        <div className="px-6 py-3.5 bg-[#F8F9FB] border-t border-[#E6E8EE] flex items-center justify-between gap-3">
          <Button variant="secondary" size="sm" onClick={onResetDefaults}>
            Reset
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
