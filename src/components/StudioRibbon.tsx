import { FolderOpen, RotateCcw, Settings, Trash2 } from 'lucide-react';
import { AutoSelectRule } from '../types/simulator';
import { formatBytes } from '../utils/format';
import { Button } from './common';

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
    <div className="px-6 py-2.5 bg-white border-b border-[#E6E8EE] flex items-center justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-4 text-xs tabular-nums flex-wrap">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[#667085]">Reclaimable</span>
          <span className="text-sm font-mono font-bold text-[#2563EB]">
            {formatBytes(reclaimableBytes)}
          </span>
        </div>

        <span className="h-4 w-px bg-[#E6E8EE]" aria-hidden="true" />

        <span className="font-semibold text-[#0B0F19]">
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

        <span className="hidden xl:inline text-[#667085]">· {statusLabel}</span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onApplyAutoSelect('keep_highest_resolution')}
        >
          Keep Best
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onApplyAutoSelect('keep_oldest')}
        >
          Oldest
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onApplyAutoSelect('keep_largest_file')}
        >
          Largest
        </Button>
        <Button
          variant="subtle"
          size="sm"
          onClick={() => onApplyAutoSelect('clear_all')}
        >
          Clear
        </Button>

        <span className="h-4 w-px bg-[#E6E8EE] mx-1" aria-hidden="true" />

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
        <Button variant="subtle" size="sm" onClick={onResetSimulator}>
          Reset
        </Button>
        {recycledCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onUndoRecycled}
            icon={<RotateCcw className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />}
          >
            Restore ({recycledCount})
          </Button>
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
