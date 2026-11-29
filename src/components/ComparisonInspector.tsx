import { Columns2, Image as ImageIcon, Layers } from 'lucide-react';
import { useState } from 'react';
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
      <aside className="w-[420px] xl:w-[460px] shrink-0 bg-white border border-[#E2E6EC] rounded-xl p-6 flex flex-col items-center justify-center text-center">
        <ImageIcon className="w-8 h-8 text-[#9CA3AF] mb-2" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-[#111827]">
          Visual Comparison Inspector
        </h2>
        <p className="text-xs text-[#6B7280] mt-1 max-w-xs">
          Select any duplicate or similar image group to inspect resolution, BLAKE3 hash, perceptual dHash distance, and side-by-side framing.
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
    <aside className="w-[420px] xl:w-[460px] shrink-0 bg-white border border-[#E2E6EC] rounded-xl p-4 flex flex-col gap-4 overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#111827] truncate">
            Visual Comparison
          </h2>
          <p className="text-xs text-[#6B7280] truncate">{group.title}</p>
        </div>

        <SegmentedTabs
          items={modeTabs}
          value={compareMode}
          onChange={setCompareMode}
        />
      </div>

      {group.members.length > 2 && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[#6B7280] whitespace-nowrap">Compare against:</span>
          <select
            value={candidate.id}
            onChange={(e) => onSelectCandidate(e.target.value)}
            aria-label="Select candidate file to compare"
            className="flex-1 min-w-0 bg-[#F6F7F9] border border-[#E2E6EC] rounded-md px-2.5 py-1.5 text-xs font-medium text-[#111827] truncate cursor-pointer"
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
            { member: primaryKeep, role: primaryKeep.selectedForRemoval ? 'Selected' : 'Keep', color: 'text-[#16A34A]' },
            { member: candidate, role: candidate.selectedForRemoval ? 'Remove' : 'Keep', color: candidate.selectedForRemoval ? 'text-[#DC2626]' : 'text-[#16A34A]' },
          ].map(({ member, role, color }, idx) => (
            <div
              key={`${member.id}-${idx}`}
              className="bg-[#F6F7F9] border border-[#E2E6EC] rounded-lg p-2 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className={`font-semibold ${color}`}>{role}</span>
                <span className="font-mono text-[#6B7280] tabular-nums">
                  {member.width}×{member.height}
                </span>
              </div>
              <div className="aspect-[4/3] rounded overflow-hidden bg-white border border-[#E2E6EC]">
                <SafeImage
                  src={member.imageUrl}
                  alt={`${role}: ${member.fileName}`}
                  className="w-full h-full object-contain"
                  fallbackLabel={member.fileName}
                />
              </div>
              <div className="text-[11px] font-medium text-[#111827] truncate">
                {member.fileName}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-[#E2E6EC] bg-[#F6F7F9]">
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
              className="absolute top-0 bottom-0 w-0.5 bg-[#0F6CBD] pointer-events-none"
              style={{ left: `${wipePercent}%` }}
            />
            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-white/90 text-[11px] font-medium text-[#16A34A] border border-[#E2E6EC]">
              Left: {primaryKeep.fileName}
            </div>
            <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-white/90 text-[11px] font-medium text-[#DC2626] border border-[#E2E6EC]">
              Right: {candidate.fileName}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#4B5563]">
            <span className="whitespace-nowrap">Overlay wipe</span>
            <input
              type="range"
              min={0}
              max={100}
              value={wipePercent}
              onChange={(e) => setWipePercent(Number(e.target.value))}
              aria-label="Overlay comparison wipe slider"
              className="flex-1 accent-[#0F6CBD] cursor-pointer"
            />
            <span className="font-mono tabular-nums w-9 text-right">
              {wipePercent}%
            </span>
          </div>
        </div>
      )}

      <div className="border border-[#E2E6EC] rounded-lg overflow-hidden">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-[#F6F7F9] border-b border-[#E2E6EC] text-left text-[#6B7280]">
              <th className="py-2 px-3 font-medium">Attribute</th>
              <th className="py-2 px-3 font-medium">Primary</th>
              <th className="py-2 px-3 font-medium">Candidate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E6EC] tabular-nums">
            <tr>
              <td className="py-2 px-3 text-[#6B7280]">Resolution</td>
              <td className="py-2 px-3 font-mono text-[#111827]">
                {primaryKeep.width}×{primaryKeep.height}
              </td>
              <td className="py-2 px-3 font-mono text-[#111827]">
                {candidate.width}×{candidate.height}
              </td>
            </tr>
            <tr>
              <td className="py-2 px-3 text-[#6B7280]">File Size</td>
              <td className="py-2 px-3 font-mono text-[#111827]">
                {formatBytes(primaryKeep.sizeBytes)}
              </td>
              <td className="py-2 px-3 font-mono text-[#111827]">
                {candidate.isHardLinkSibling
                  ? `${formatBytes(candidate.sizeBytes)} (shared)`
                  : formatBytes(candidate.sizeBytes)}
              </td>
            </tr>
            <tr>
              <td className="py-2 px-3 text-[#6B7280]">Modified</td>
              <td className="py-2 px-3 font-mono text-[#111827]">
                {primaryKeep.modifiedIso}
              </td>
              <td className="py-2 px-3 font-mono text-[#111827]">
                {candidate.modifiedIso}
              </td>
            </tr>
            <tr>
              <td className="py-2 px-3 text-[#6B7280]">BLAKE3</td>
              <td className="py-2 px-3 font-mono text-[#111827] truncate max-w-[120px]">
                {primaryKeep.blake3Prefix}
              </td>
              <td className="py-2 px-3 font-mono text-[#111827] truncate max-w-[120px]">
                {candidate.blake3Prefix}
              </td>
            </tr>
            <tr>
              <td className="py-2 px-3 text-[#6B7280]">dHash Dist.</td>
              <td className="py-2 px-3 font-mono text-[#111827]">0 / 64</td>
              <td className="py-2 px-3 font-mono text-[#111827]">
                {candidate.hammingDistance} / 64 ({candidate.similarityPct}%)
              </td>
            </tr>
            <tr>
              <td className="py-2 px-3 text-[#6B7280]">Recycle Bin</td>
              <td className="py-2 px-3 text-[#16A34A] font-medium">
                {primaryKeep.recycleSupport === 'supported'
                  ? 'Supported'
                  : 'Blocked (UNC)'}
              </td>
              <td
                className={`py-2 px-3 font-medium ${
                  candidate.recycleSupport === 'supported'
                    ? 'text-[#16A34A]'
                    : 'text-[#D97706]'
                }`}
              >
                {candidate.recycleSupport === 'supported'
                  ? 'Supported'
                  : 'Unavailable (UNC)'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </aside>
  );
}
