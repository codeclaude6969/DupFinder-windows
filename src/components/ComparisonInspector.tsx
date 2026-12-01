import { Columns2, Image as ImageIcon, Layers } from 'lucide-react';
import { useState } from 'react';
import { SURFACE_CARD } from '../theme/tokens';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes } from '../utils/format';
import { SafeImage, SegmentedTabs } from './common';

interface ComparisonInspectorProps {
  group: DuplicateGroup | null;
  focusedMemberId: string | null;
  onSelectCandidate: (memberId: string) => void;
}

type CompareMode = 'side-by-side' | 'wipe';

export function ComparisonInspector({
  group,
  focusedMemberId,
  onSelectCandidate,
}: ComparisonInspectorProps) {
  const [compareMode, setCompareMode] = useState<CompareMode>('side-by-side');
  const [wipePercent, setWipePercent] = useState<number>(50);

  if (!group) {
    return (
      <aside className={`w-[430px] xl:w-[470px] shrink-0 p-6 flex flex-col items-center justify-center text-center ${SURFACE_CARD}`}>
        <ImageIcon className="w-8 h-8 text-[#98A2B3] mb-2" aria-hidden="true" />
        <p className="text-xs text-[#667085]">
          Select a group to compare images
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

  const modeTabs: { id: CompareMode; label: string; icon: React.ReactNode }[] = [
    {
      id: 'side-by-side',
      label: 'Split',
      icon: <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    {
      id: 'wipe',
      label: 'Overlay',
      icon: <Layers className="w-3.5 h-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <aside className={`w-[430px] xl:w-[470px] shrink-0 p-5 flex flex-col gap-4 overflow-y-auto ${SURFACE_CARD}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#0B0F19] truncate">
            Inspector
          </h2>
          <p className="text-xs text-[#667085] truncate">{group.title}</p>
        </div>

        <SegmentedTabs
          items={modeTabs}
          value={compareMode}
          onChange={setCompareMode}
        />
      </div>

      {group.members.length > 2 && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[#667085] whitespace-nowrap">Compare copy:</span>
          <select
            value={candidate.id}
            onChange={(e) => onSelectCandidate(e.target.value)}
            aria-label="Select candidate file to compare"
            className="flex-1 min-w-0 bg-[#F8F9FB] border border-[#E6E8EE] rounded-[9px] px-2.5 py-1.5 text-xs font-medium text-[#0B0F19] truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            {group.members
              .filter((m) => m.id !== primaryKeep.id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fileName} ({m.width}×{m.height})
                </option>
              ))}
          </select>
        </div>
      )}

      {compareMode === 'side-by-side' ? (
        <div className="grid grid-cols-2 gap-3">
          {[
            {
              member: primaryKeep,
              role: primaryKeep.selectedForRemoval ? 'Selected' : 'Keep',
              color: 'text-[#15803D]',
            },
            {
              member: candidate,
              role: candidate.selectedForRemoval ? 'Remove' : 'Keep',
              color: candidate.selectedForRemoval ? 'text-[#DC2626]' : 'text-[#15803D]',
            },
          ].map(({ member, role, color }, idx) => (
            <div key={`${member.id}-${idx}`} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] px-0.5">
                <span className={`font-semibold ${color}`}>{role}</span>
                <span className="font-mono text-[#667085] tabular-nums">
                  {member.width}×{member.height}
                </span>
              </div>
              <div className="aspect-[4/3] rounded-[10px] overflow-hidden bg-[#F8F9FB]">
                <SafeImage
                  src={member.imageUrl}
                  alt={`${role}: ${member.fileName}`}
                  className="w-full h-full object-contain"
                  fallbackLabel={member.fileName}
                />
              </div>
              <div className="text-[11px] font-medium text-[#0B0F19] truncate px-0.5">
                {member.fileName}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <div className="relative aspect-[4/3] rounded-[10px] overflow-hidden bg-[#F8F9FB]">
            <div className="absolute inset-0">
              <SafeImage
                src={candidate.imageUrl}
                alt={`Candidate: ${candidate.fileName}`}
                className="w-full h-full object-contain"
              />
            </div>
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
            >
              <SafeImage
                src={primaryKeep.imageUrl}
                alt={`Primary: ${primaryKeep.fileName}`}
                className="w-full h-full object-contain"
              />
            </div>
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#2563EB] pointer-events-none"
              style={{ left: `${wipePercent}%` }}
            />
            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-[6px] bg-white/90 text-[11px] font-medium text-[#15803D]">
              Left: {primaryKeep.fileName}
            </div>
            <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-[6px] bg-white/90 text-[11px] font-medium text-[#DC2626]">
              Right: {candidate.fileName}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#475467]">
            <span className="whitespace-nowrap">Overlay wipe</span>
            <input
              type="range"
              min={0}
              max={100}
              value={wipePercent}
              onChange={(e) => setWipePercent(Number(e.target.value))}
              aria-label="Overlay comparison wipe slider"
              className="cf-slider flex-1"
            />
            <span className="font-mono tabular-nums w-9 text-right text-[#0B0F19]">
              {wipePercent}%
            </span>
          </div>
        </div>
      )}

      <div className="h-px bg-[#E6E8EE]" />

      {/* Borderless Comparison Spec Grid */}
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="text-[11px] text-[#667085] text-left">
            <th className="py-1.5 font-medium">Property</th>
            <th className="py-1.5 font-medium text-[#15803D]">Keep</th>
            <th
              className={`py-1.5 font-medium ${
                candidate.selectedForRemoval ? 'text-[#DC2626]' : 'text-[#0B0F19]'
              }`}
            >
              Compare
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E6E8EE] tabular-nums">
          <tr>
            <td className="py-2 text-[#667085]">Resolution</td>
            <td className="py-2 font-mono text-[#0B0F19]">
              {primaryKeep.width}×{primaryKeep.height}
            </td>
            <td className="py-2 font-mono text-[#0B0F19]">
              {candidate.width}×{candidate.height}
            </td>
          </tr>
          <tr>
            <td className="py-2 text-[#667085]">Size</td>
            <td className="py-2 font-mono text-[#0B0F19]">
              {formatBytes(primaryKeep.sizeBytes)}
            </td>
            <td className="py-2 font-mono text-[#0B0F19]">
              {candidate.isHardLinkSibling
                ? `${formatBytes(candidate.sizeBytes)} (shared)`
                : formatBytes(candidate.sizeBytes)}
            </td>
          </tr>
          <tr>
            <td className="py-2 text-[#667085]">Modified</td>
            <td className="py-2 font-mono text-[#0B0F19]">
              {primaryKeep.modifiedIso}
            </td>
            <td className="py-2 font-mono text-[#0B0F19]">
              {candidate.modifiedIso}
            </td>
          </tr>
          <tr>
            <td className="py-2 text-[#667085]">Hash</td>
            <td className="py-2 font-mono text-[#0B0F19] truncate max-w-[120px]">
              {primaryKeep.blake3Prefix}
            </td>
            <td className="py-2 font-mono text-[#0B0F19] truncate max-w-[120px]">
              {candidate.blake3Prefix}
            </td>
          </tr>
          <tr>
            <td className="py-2 text-[#667085]">Match</td>
            <td className="py-2 font-mono text-[#0B0F19]">Anchor</td>
            <td className="py-2 font-mono text-[#0B0F19]">
              {candidate.similarityPct}%
            </td>
          </tr>
          <tr>
            <td className="py-2 text-[#667085]">Recycle Bin</td>
            <td className="py-2 text-[#15803D] font-medium">
              {primaryKeep.recycleSupport === 'supported'
                ? 'Supported'
                : 'Blocked (UNC)'}
            </td>
            <td
              className={`py-2 font-medium ${
                candidate.recycleSupport === 'supported'
                  ? 'text-[#15803D]'
                  : 'text-[#B45309]'
              }`}
            >
              {candidate.recycleSupport === 'supported'
                ? 'Supported'
                : 'Unavailable (UNC)'}
            </td>
          </tr>
        </tbody>
      </table>
    </aside>
  );
}
