import { RiArrowDownSLine as ChevronDown, RiFolderOpenLine as FolderOpen, RiRestartLine as RotateCcw, RiSettings3Line as Settings, RiSparklingLine as Sparkles, RiDeleteBinLine as Trash2 } from '@remixicon/react';
import { AutoSelectRule } from '../types/simulator';
import { formatBytes } from '../utils/format';
import { Button, IconButton } from './common';

interface StudioRibbonProps {
  reclaimableBytes: number;
  exactGroups: number;
  similarGroups: number;
  selectedFiles: number;
  statusLabel: string;
  folderCount: number;
  recycledCount: number;
  onApplyAutoSelect: (rule: AutoSelectRule) => void;
  onOpenFolders: () => void;
  onOpenSettings: () => void;
  onResetSimulator: () => void;
  onUndoRecycled: () => void;
  onRequestRecycle: () => void;
}

export function StudioRibbon({
  reclaimableBytes,
  exactGroups,
  similarGroups,
  selectedFiles,
  statusLabel,
  folderCount,
  recycledCount,
  onApplyAutoSelect,
  onOpenFolders,
  onOpenSettings,
  onResetSimulator,
  onUndoRecycled,
  onRequestRecycle,
}: StudioRibbonProps) {
  return (
    <div className="h-[52px] px-6 bg-white border-b border-[#E6E8EE] flex items-center justify-between gap-4 shrink-0 overflow-x-auto">
      {/* Left: Crisp Reclaimable Telemetry */}
      <div className="flex items-center gap-3.5 text-[13px] tabular-nums whitespace-nowrap shrink-0">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[#667085] text-[12px]">Reclaimable</span>
          <span className="text-[14px] font-mono font-bold text-[#2563EB]">
            {formatBytes(reclaimableBytes)}
          </span>
        </div>

        <span className="h-4 w-px bg-[#E6E8EE]" aria-hidden="true" />

        <span className="font-medium text-[#0B0F19]">
          {exactGroups} Exact · {similarGroups} Similar
        </span>

        <span className="h-4 w-px bg-[#E6E8EE]" aria-hidden="true" />

        <span
          className={`font-semibold ${
            selectedFiles > 0 ? 'text-[#DC2626]' : 'text-[#667085]'
          }`}
        >
          {selectedFiles} queued
        </span>

        <span className="hidden xl:inline text-[12px] text-[#667085]">
          · {statusLabel}
        </span>
      </div>

      {/* Right: Streamlined Non-Wrapping Studio Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenFolders}
          icon={<FolderOpen className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />}
        >
          Folders ({folderCount})
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenSettings}
          icon={<Settings className="w-3.5 h-3.5 text-[#475467]" aria-hidden="true" />}
        >
          Settings
        </Button>

        <span className="h-4 w-px bg-[#E6E8EE] mx-0.5" aria-hidden="true" />

        <Button
          variant="secondary"
          size="sm"
          onClick={() => onApplyAutoSelect('keep_highest_resolution')}
          icon={<Sparkles className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />}
        >
          Keep Best
        </Button>

        <div className="relative inline-flex items-center shrink-0">
          <select
            aria-label="More auto-selection rules"
            value=""
            onChange={(e) => {
              const rule = e.target.value as AutoSelectRule;
              if (rule) {
                onApplyAutoSelect(rule);
              }
            }}
            className="appearance-none h-8 pl-2.5 pr-7 text-[12px] font-medium text-[#475467] bg-white border border-[#E6E8EE] hover:bg-[#F8F9FB] hover:border-[#D1D5DF] hover:text-[#0B0F19] rounded-[8px] shadow-[0_1px_2px_rgba(11,15,25,0.04)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <option value="" disabled>
              Rules
            </option>
            <option value="keep_oldest">Keep Oldest</option>
            <option value="keep_newest">Keep Newest</option>
            <option value="keep_largest_file">Keep Largest</option>
            <option value="clear_all">Clear Selection</option>
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-[#667085] absolute right-2 pointer-events-none"
            aria-hidden="true"
          />
        </div>

        {recycledCount > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={onUndoRecycled}
            icon={<RotateCcw className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />}
          >
            Restore ({recycledCount})
          </Button>
        ) : (
          <IconButton
            variant="subtle"
            size="sm"
            onClick={onResetSimulator}
            title="Reset sample library"
            aria-label="Reset sample library"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>
        )}

        <Button
          variant="soft-danger"
          size="sm"
          disabled={selectedFiles === 0}
          onClick={onRequestRecycle}
          icon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
          className="tabular-nums"
        >
          {selectedFiles > 0 ? `Recycle (${selectedFiles})` : 'Recycle'}
        </Button>
      </div>
    </div>
  );
}
