import { Columns2, Image as ImageIcon, Layers, Link2 } from 'lucide-react';
import { useState } from 'react';
import { SURFACE_CARD } from '../theme/tokens';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes, hasAllMembersSelected } from '../utils/format';
import { AlertCallout, SafeImage, SegmentedTabs } from './common';

interface StudioStagePaneProps {
  group: DuplicateGroup | null;
  focusedMemberId: string | null;
  onSelectCandidate: (memberId: string) => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
}

type CompareMode = 'side-by-side' | 'wipe';

export function StudioStagePane({
  group,
  focusedMemberId,
  onSelectCandidate,
  onToggleMemberSelection,
}: StudioStagePaneProps) {
  const [compareMode, setCompareMode] = useState<CompareMode>('side-by-side');
  const [wipePercent, setWipePercent] = useState<number>(50);

  if (!group) {
    return (
      <section className="flex-1 min-w-0 flex flex-col gap-3">
        <div className={`flex-1 flex flex-col items-center justify-center text-center p-8 ${SURFACE_CARD}`}>
          <ImageIcon className="w-10 h-10 text-[#98A2B3] mb-2" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#0B0F19]">
            No Duplicate Group Selected
          </p>
          <p className="text-xs text-[#667085] mt-1">
            Select a group from the queue to compare images
          </p>
        </div>
      </section>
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

  const allSelectedWarning = hasAllMembersSelected(group);
  const hasNetworkWarning = group.members.some(
    (m) => m.selectedForRemoval && m.recycleSupport !== 'supported'
  );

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
    <section className="flex-1 min-w-0 flex flex-col gap-3 overflow-hidden">
      {/* Pure Light Gallery Comparison Stage */}
      <div className={`flex-1 min-h-0 p-4 flex flex-col gap-3.5 overflow-hidden ${SURFACE_CARD}`}>
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-baseline gap-2.5">
            <h2 className="text-sm font-bold text-[#0B0F19] truncate">
              {group.title}
            </h2>
            <span className="text-xs font-semibold text-[#2563EB] tabular-nums shrink-0">
              {group.kind === 'exact' ? '100% Exact' : `${group.similarityPct}% Hybrid AI`}
            </span>
          </div>

          <SegmentedTabs
            items={modeTabs}
            value={compareMode}
            onChange={setCompareMode}
          />
        </div>

        {compareMode === 'side-by-side' ? (
          <div className="flex-1 min-h-0 grid grid-cols-2 gap-3.5">
            {[
              {
                member: primaryKeep,
                role: primaryKeep.selectedForRemoval ? 'Selected' : 'Keep',
                pillClass: primaryKeep.selectedForRemoval
                  ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                  : 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
              },
              {
                member: candidate,
                role: candidate.selectedForRemoval ? 'Remove' : 'Compare',
                pillClass: candidate.selectedForRemoval
                  ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                  : 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
              },
            ].map(({ member, role, pillClass }, idx) => (
              <div
                key={`${member.id}-${idx}`}
                className="min-h-0 rounded-[12px] bg-[#F8F9FB] border border-[#E6E8EE] flex flex-col overflow-hidden"
              >
                <div className="px-3 py-2 bg-white border-b border-[#E6E8EE] flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-[5px] border text-[10px] font-bold shrink-0 ${pillClass}`}
                  >
                    {role}
                  </span>
                  <span className="text-xs font-semibold text-[#0B0F19] truncate flex-1">
                    {member.fileName}
                  </span>
                  <span className="text-[11px] font-mono text-[#667085] tabular-nums shrink-0">
                    {member.width}×{member.height}
                  </span>
                </div>
                <div className="flex-1 min-h-0 p-2.5 flex items-center justify-center">
                  <SafeImage
                    src={member.imageUrl}
                    alt={`${role}: ${member.fileName}`}
                    className="w-full h-full object-contain rounded-[6px]"
                    fallbackLabel={member.fileName}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            <div className="relative flex-1 min-h-0 rounded-[12px] overflow-hidden border border-[#E6E8EE] bg-[#F8F9FB]">
              <div className="absolute inset-0 p-2.5">
                <SafeImage
                  src={candidate.imageUrl}
                  alt={`Candidate: ${candidate.fileName}`}
                  className="w-full h-full object-contain"
                />
              </div>
              <div
                className="absolute inset-0 p-2.5 overflow-hidden"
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
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-[6px] bg-white/95 border border-[#E6E8EE] shadow-sm text-[11px] font-semibold text-[#15803D]">
                Keep: {primaryKeep.fileName}
              </div>
              <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-[6px] bg-white/95 border border-[#E6E8EE] shadow-sm text-[11px] font-semibold text-[#DC2626]">
                Compare: {candidate.fileName}
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#475467] shrink-0">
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
              <span className="font-mono tabular-nums w-9 text-right text-[#0B0F19] font-semibold">
                {wipePercent}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Warning Callout Banner if needed */}
      {(allSelectedWarning || hasNetworkWarning) && (
        <AlertCallout
          tone={allSelectedWarning ? 'danger' : 'warning'}
          title={
            allSelectedWarning
              ? 'Every file in this group is marked for removal'
              : 'Network share item selected'
          }
          description={
            allSelectedWarning
              ? 'Keep at least one copy or confirm explicit override before cleanup.'
              : 'Windows Recycle Bin is unavailable on UNC paths.'
          }
        />
      )}

      {/* Horizontal Visual Copies Filmstrip */}
      <div className={`h-[178px] shrink-0 p-3 flex flex-col gap-2 ${SURFACE_CARD}`}>
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-bold text-[#0B0F19] tabular-nums">
            Copies in Group ({group.members.length})
          </span>
          <span className="text-[11px] text-[#667085]">
            Click card to inspect · Toggle checkbox to mark for Recycle Bin
          </span>
        </div>

        <div className="flex-1 min-h-0 flex items-stretch gap-2.5 overflow-x-auto pb-0.5">
          {group.members.map((member) => {
            const isFocused = candidate.id === member.id;
            return (
              <div
                key={member.id}
                onClick={() => onSelectCandidate(member.id)}
                className={`w-[196px] shrink-0 rounded-[11px] p-2 flex flex-col gap-1.5 cursor-pointer transition-colors border ${
                  isFocused
                    ? 'bg-[#EFF6FF] border-[#2563EB] ring-1 ring-[#2563EB]/20'
                    : member.selectedForRemoval
                      ? 'bg-white border-[#FECACA] hover:bg-[#FEF2F2]/40'
                      : 'bg-white border-[#E6E8EE] hover:bg-[#F8F9FB]'
                }`}
              >
                <div className="relative h-[74px] rounded-[7px] overflow-hidden bg-[#F8F9FB] border border-[#E6E8EE]">
                  <SafeImage
                    src={member.imageUrl}
                    alt={member.fileName}
                    className="w-full h-full object-cover"
                  />
                  <span
                    className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                      member.selectedForRemoval
                        ? 'bg-[#FEF2F2]/95 text-[#DC2626] border-[#FECACA]'
                        : 'bg-[#F0FDF4]/95 text-[#15803D] border-[#BBF7D0]'
                    }`}
                  >
                    {member.selectedForRemoval ? 'Remove' : 'Keep'}
                  </span>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={member.selectedForRemoval}
                    aria-label={`Select ${member.fileName} for removal`}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggleMemberSelection(group.id, member.id)}
                    className="h-4 w-4 rounded border-[#D1D5DF] accent-[#DC2626] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-[#0B0F19] truncate">
                      {member.fileName}
                    </div>
                    <div className="text-[10px] text-[#667085] tabular-nums truncate flex items-center gap-1">
                      <span>
                        {member.width}×{member.height}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {member.isHardLinkSibling
                          ? 'Hard link'
                          : formatBytes(member.sizeBytes)}
                      </span>
                      {member.isHardLinkSibling && (
                        <Link2 className="w-2.5 h-2.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                      )}
                      {member.recycleSupport !== 'supported' && (
                        <span className="text-[#B45309] font-semibold">· UNC</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
