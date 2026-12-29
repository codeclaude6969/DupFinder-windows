import { RiArrowDownSLine as ChevronDown, RiImageLine as ImageIcon, RiDeleteBinLine as Trash2 } from '@remixicon/react';
import { SURFACE_CARD } from '../theme/tokens';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes } from '../utils/format';
import { Button } from './common';

interface ComparisonInspectorProps {
  group: DuplicateGroup | null;
  focusedMemberId: string | null;
  selectedCount: number;
  reclaimableBytes: number;
  onSelectCandidate: (memberId: string) => void;
  onRequestRecycle: () => void;
}

export function ComparisonInspector({
  group,
  focusedMemberId,
  selectedCount,
  reclaimableBytes,
  onSelectCandidate,
  onRequestRecycle,
}: ComparisonInspectorProps) {
  if (!group) {
    return (
      <aside className={`w-[316px] xl:w-[332px] shrink-0 p-6 flex flex-col items-center justify-center text-center ${SURFACE_CARD}`}>
        <ImageIcon className="w-9 h-9 text-[#98A2B3] mb-2.5" aria-hidden="true" />
        <p className="text-[13px] text-[#667085]">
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

  const comparableMembers = group.members.filter((m) => m.id !== primaryKeep.id);

  const rows: {
    label: string;
    left: string;
    right: string;
    rightTone?: string;
  }[] = [
    {
      label: 'Resolution',
      left: `${primaryKeep.width}×${primaryKeep.height}`,
      right: `${candidate.width}×${candidate.height}`,
    },
    {
      label: 'File Size',
      left: formatBytes(primaryKeep.sizeBytes),
      right: candidate.isHardLinkSibling
        ? `${formatBytes(candidate.sizeBytes)} (shared)`
        : formatBytes(candidate.sizeBytes),
    },
    {
      label: 'Modified',
      left: primaryKeep.modifiedIso,
      right: candidate.modifiedIso,
    },
    {
      label: 'BLAKE3 Hash',
      left: primaryKeep.blake3Prefix,
      right: candidate.blake3Prefix,
    },
    {
      label: 'Recycle Bin Safety',
      left: primaryKeep.recycleSupport === 'supported' ? 'Supported' : 'Blocked (UNC)',
      right: candidate.recycleSupport === 'supported' ? 'Supported' : 'Unavailable (UNC)',
      rightTone:
        candidate.recycleSupport === 'supported'
          ? 'text-[#15803D]'
          : 'text-[#B45309]',
    },
  ];

  return (
    <aside className={`w-[316px] xl:w-[332px] shrink-0 p-4 flex flex-col gap-3.5 overflow-y-auto ${SURFACE_CARD}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-bold text-[#0B0F19]">Metadata Diff</h2>
        <span className="text-[12px] font-bold text-[#2563EB] tabular-nums">
          {group.kind === 'exact' ? '100% Exact' : `${candidate.similarityPct}% Match`}
        </span>
      </div>

      {/* Active Pair Role Summary + Optional Candidate Switcher */}
      <div className="p-3 rounded-[10px] bg-[#F8F9FB] flex flex-col gap-2 text-[12px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-[62px] shrink-0 font-bold text-[#15803D]">Keep</span>
          <span className="font-semibold text-[#0B0F19] truncate">
            {primaryKeep.fileName}
          </span>
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-[62px] shrink-0 font-bold ${
              candidate.selectedForRemoval ? 'text-[#DC2626]' : 'text-[#2563EB]'
            }`}
          >
            Compare
          </span>
          {comparableMembers.length > 1 ? (
            <div className="relative flex-1 min-w-0 flex items-center">
              <select
                aria-label="Select copy to compare"
                value={candidate.id}
                onChange={(e) => onSelectCandidate(e.target.value)}
                className="w-full appearance-none h-7 pl-2 pr-6 text-[12px] font-semibold text-[#0B0F19] bg-white border border-[#E6E8EE] hover:border-[#D1D5DF] rounded-[6px] truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                {comparableMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fileName}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#667085] absolute right-1.5 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          ) : (
            <span className="font-semibold text-[#0B0F19] truncate">
              {candidate.fileName}
            </span>
          )}
        </div>
      </div>

      {/* Column Headers for Diff Matrix */}
      <div className="flex items-center justify-between text-[11px] font-semibold px-0.5">
        <span className="text-[#15803D]">Keep copy</span>
        <span className="text-[#667085]">Compare copy</span>
      </div>

      <div className="h-px bg-[#E6E8EE]" />

      {/* Non-Colliding 2-Column Pair Diff Rows */}
      <div className="divide-y divide-[#E6E8EE]">
        {rows.map((row) => (
          <div key={row.label} className="py-2.5 flex flex-col gap-1">
            <span className="text-[11px] font-medium text-[#667085]">
              {row.label}
            </span>
            <div className="grid grid-cols-2 gap-3 text-[12px] font-mono tabular-nums">
              <span className="font-semibold text-[#15803D] truncate" title={row.left}>
                {row.left}
              </span>
              <span
                className={`font-semibold truncate text-right ${
                  row.rightTone ?? 'text-[#0B0F19]'
                }`}
                title={row.right}
              >
                {row.right}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-auto pt-3 border-t border-[#E6E8EE] flex flex-col gap-2.5">
        <div className="flex items-center justify-between text-[12px] tabular-nums">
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
          icon={<Trash2 className="w-4 h-4" aria-hidden="true" />}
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
