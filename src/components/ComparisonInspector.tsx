import { Image as ImageIcon, Trash2 } from 'lucide-react';
import { SURFACE_CARD } from '../theme/tokens';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes } from '../utils/format';
import { Button } from './common';

interface ComparisonInspectorProps {
  group: DuplicateGroup | null;
  focusedMemberId: string | null;
  selectedCount: number;
  reclaimableBytes: number;
  onRequestRecycle: () => void;
}

export function ComparisonInspector({
  group,
  focusedMemberId,
  selectedCount,
  reclaimableBytes,
  onRequestRecycle,
}: ComparisonInspectorProps) {
  if (!group) {
    return (
      <aside className={`w-[290px] xl:w-[310px] shrink-0 p-6 flex flex-col items-center justify-center text-center ${SURFACE_CARD}`}>
        <ImageIcon className="w-8 h-8 text-[#98A2B3] mb-2" aria-hidden="true" />
        <p className="text-xs text-[#667085]">
          No file pair selected
        </p>
      </aside>
    );
  }

  const primaryKeep: ImageMember =
    group.members.find((m) => !m.selectedForRemoval) ?? group.members[0];

  const candidate: ImageMember =
    group.members.find(
      (m) => m.id === focusedMemberId && m.id !== primaryKeep.id
    ) ??
    group.members.find((m) => m.id !== primaryKeep.id) ??
    primaryKeep;

  const rows: {
    label: string;
    left: string;
    right: string;
    rightTone?: string;
  }[] = [
    {
      label: 'RESOLUTION',
      left: `${primaryKeep.width}×${primaryKeep.height}`,
      right: `${candidate.width}×${candidate.height}`,
    },
    {
      label: 'FILE SIZE',
      left: formatBytes(primaryKeep.sizeBytes),
      right: candidate.isHardLinkSibling
        ? `${formatBytes(candidate.sizeBytes)} (shared)`
        : formatBytes(candidate.sizeBytes),
    },
    {
      label: 'MODIFIED',
      left: primaryKeep.modifiedIso,
      right: candidate.modifiedIso,
    },
    {
      label: 'BLAKE3 HASH',
      left: primaryKeep.blake3Prefix,
      right: candidate.blake3Prefix,
    },
    {
      label: 'RECYCLE BIN SAFETY',
      left: primaryKeep.recycleSupport === 'supported' ? 'Supported' : 'Blocked (UNC)',
      right: candidate.recycleSupport === 'supported' ? 'Supported' : 'Unavailable (UNC)',
      rightTone:
        candidate.recycleSupport === 'supported'
          ? 'text-[#15803D]'
          : 'text-[#B45309]',
    },
  ];

  return (
    <aside className={`w-[290px] xl:w-[310px] shrink-0 p-4 flex flex-col gap-3.5 overflow-y-auto ${SURFACE_CARD}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[#0B0F19]">Metadata Diff</h2>
        <span className="text-[11px] font-bold text-[#2563EB] tabular-nums">
          {group.kind === 'exact' ? '100% Exact' : `${candidate.similarityPct}% Match`}
        </span>
      </div>

      {/* Active Pair Role Summary */}
      <div className="p-3 rounded-[10px] bg-[#F8F9FB] flex flex-col gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-14 shrink-0 font-bold text-[#15803D]">Keep</span>
          <span className="font-semibold text-[#0B0F19] truncate">
            {primaryKeep.fileName}
          </span>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-14 shrink-0 font-bold ${
              candidate.selectedForRemoval ? 'text-[#DC2626]' : 'text-[#15803D]'
            }`}
          >
            Compare
          </span>
          <span className="font-semibold text-[#0B0F19] truncate">
            {candidate.fileName}
          </span>
        </div>
      </div>

      <div className="h-px bg-[#E6E8EE]" />

      {/* Clean Stacked Pair Diff Rows */}
      <div className="divide-y divide-[#E6E8EE]">
        {rows.map((row) => (
          <div key={row.label} className="py-2 flex flex-col gap-1">
            <span className="text-[10px] font-semibold tracking-wide text-[#667085]">
              {row.label}
            </span>
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
              <span className="font-semibold text-[#15803D] truncate">
                {row.left}
              </span>
              <span
                className={`font-semibold truncate text-right ${
                  row.rightTone ?? 'text-[#0B0F19]'
                }`}
              >
                {row.right}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-auto pt-3 border-t border-[#E6E8EE] flex flex-col gap-2.5">
        <div className="flex items-center justify-between text-[11px] tabular-nums">
          <span className="text-[#667085]">Queued for Recycle Bin</span>
          <span className="font-bold text-[#0B0F19]">
            {selectedCount} files · {formatBytes(reclaimableBytes)}
          </span>
        </div>

        <Button
          variant={selectedCount > 0 ? 'danger' : 'secondary'}
          size="md"
          disabled={selectedCount === 0}
          onClick={onRequestRecycle}
          icon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
          className="w-full"
        >
          {selectedCount > 0
            ? `Recycle ${selectedCount} Selected`
            : 'Select Copies to Recycle'}
        </Button>
      </div>
    </aside>
  );
}
