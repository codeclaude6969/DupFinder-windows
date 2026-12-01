import {
  Columns2,
  Image as ImageIcon,
  Layers,
  Link2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { useState } from 'react';
import { SURFACE_CARD } from '../theme/tokens';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes, hasAllMembersSelected } from '../utils/format';
import { AlertCallout, IconButton, SafeImage, SegmentedTabs } from './common';

interface StudioStagePaneProps {
  group: DuplicateGroup | null;
  focusedMemberId: string | null;
  showGroupsSidebar: boolean;
  showDetailsSidebar: boolean;
  onToggleGroupsSidebar: () => void;
  onToggleDetailsSidebar: () => void;
  onSelectCandidate: (memberId: string) => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
}

type CompareMode = 'side-by-side' | 'wipe';

export function StudioStagePane({
  group,
  focusedMemberId,
  showGroupsSidebar,
  showDetailsSidebar,
  onToggleGroupsSidebar,
  onToggleDetailsSidebar,
  onSelectCandidate,
  onToggleMemberSelection,
}: StudioStagePaneProps) {
  const [compareMode, setCompareMode] = useState<CompareMode>('side-by-side');
  const [wipePercent, setWipePercent] = useState<number>(50);

  const groupsToggleBtn = (
    <IconButton
      size="sm"
      variant={showGroupsSidebar ? 'subtle' : 'secondary'}
      onClick={onToggleGroupsSidebar}
      title={showGroupsSidebar ? 'Hide groups sidebar' : 'Show groups sidebar'}
      aria-label={showGroupsSidebar ? 'Hide groups sidebar' : 'Show groups sidebar'}
      aria-pressed={showGroupsSidebar}
    >
      {showGroupsSidebar ? (
        <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
      ) : (
        <PanelLeftOpen className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
      )}
    </IconButton>
  );

  const detailsToggleBtn = (
    <IconButton
      size="sm"
      variant={showDetailsSidebar ? 'subtle' : 'secondary'}
      onClick={onToggleDetailsSidebar}
      title={showDetailsSidebar ? 'Hide details sidebar' : 'Show details sidebar'}
      aria-label={showDetailsSidebar ? 'Hide details sidebar' : 'Show details sidebar'}
      aria-pressed={showDetailsSidebar}
    >
      {showDetailsSidebar ? (
        <PanelRightClose className="w-4 h-4" aria-hidden="true" />
      ) : (
        <PanelRightOpen className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
      )}
    </IconButton>
  );

  if (!group) {
    return (
      <section className="flex-1 min-w-0 flex flex-col gap-3">
        <div className={`flex-1 flex flex-col p-4 ${SURFACE_CARD}`}>
          <div className="flex items-center justify-between">
            {groupsToggleBtn}
            {detailsToggleBtn}
          </div>
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
            <ImageIcon className="w-10 h-10 text-[#98A2B3] mb-2.5" aria-hidden="true" />
            <p className="text-[14px] font-semibold text-[#0B0F19]">
              No Duplicate Group Selected
            </p>
            <p className="text-[12px] text-[#667085] mt-1">
              Select a group from the queue to compare images
            </p>
          </div>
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

  const comparisonFrames = [
    {
      member: primaryKeep,
      role: primaryKeep.selectedForRemoval ? 'Remove' : 'Keep',
      roleColor: primaryKeep.selectedForRemoval ? 'text-[#DC2626]' : 'text-[#15803D]',
    },
    {
      member: candidate,
      role: candidate.selectedForRemoval ? 'Remove' : 'Compare',
      roleColor: candidate.selectedForRemoval ? 'text-[#DC2626]' : 'text-[#2563EB]',
    },
  ];

  return (
    <section className="flex-1 min-w-0 flex flex-col gap-3 overflow-hidden">
      {/* Pure Light Gallery Comparison Stage */}
      <div className={`flex-1 min-h-0 p-4 flex flex-col gap-3.5 overflow-hidden ${SURFACE_CARD}`}>
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            {groupsToggleBtn}
            <h2 className="text-[15px] font-bold text-[#0B0F19] truncate">
              {group.title}
            </h2>
            <span className="text-[12px] font-semibold text-[#2563EB] tabular-nums shrink-0">
              {group.kind === 'exact' ? '100% Exact' : `${group.similarityPct}% Hybrid AI`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SegmentedTabs
              items={modeTabs}
              value={compareMode}
              onChange={setCompareMode}
            />
            {detailsToggleBtn}
          </div>
        </div>

        {compareMode === 'side-by-side' ? (
          <div className="flex-1 min-h-0 grid grid-cols-2 gap-4">
            {comparisonFrames.map(({ member, role, roleColor }, idx) => (
              <div
                key={`${member.id}-${idx}`}
                className="min-h-0 flex flex-col gap-2 overflow-hidden"
              >
                <div className="flex items-center gap-2 px-0.5 shrink-0">
                  <span className={`text-[12px] font-bold shrink-0 ${roleColor}`}>
                    {role}
                  </span>
                  <span className="text-[13px] font-semibold text-[#0B0F19] truncate flex-1">
                    {member.fileName}
                  </span>
                  <span className="text-[12px] font-mono text-[#667085] tabular-nums shrink-0">
                    {member.width}×{member.height}
                  </span>
                </div>
                <div className="flex-1 min-h-0 rounded-[12px] bg-[#F8F9FB] p-3 flex items-center justify-center overflow-hidden">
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
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <div className="relative flex-1 min-h-0 rounded-[12px] overflow-hidden bg-[#F8F9FB]">
              <div className="absolute inset-0 p-3">
                <SafeImage
                  src={candidate.imageUrl}
                  alt={`Candidate: ${candidate.fileName}`}
                  className="w-full h-full object-contain"
                />
              </div>
              <div
                className="absolute inset-0 p-3 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
              >
                <SafeImage
                  src={primaryKeep.imageUrl}
                  alt={`Primary: ${primaryKeep.fileName}`}
                  className="w-full h-full object-contain"
                />
              </div>
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#2563EB] pointer-events-none flex items-center justify-center"
                style={{ left: `${wipePercent}%` }}
              >
                <span className="w-3 h-7 rounded-full bg-[#2563EB] border-2 border-white shadow-sm" />
              </div>
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-[7px] bg-white/95 border border-[#E6E8EE] shadow-sm text-[12px] font-semibold text-[#15803D]">
                Keep: {primaryKeep.fileName}
              </div>
              <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-[7px] bg-white/95 border border-[#E6E8EE] shadow-sm text-[12px] font-semibold text-[#DC2626]">
                Compare: {candidate.fileName}
              </div>
            </div>

            <div className="flex items-center gap-3 text-[12px] text-[#475467] shrink-0 px-0.5">
              <span className="font-medium whitespace-nowrap">Overlay wipe</span>
              <input
                type="range"
                min={0}
                max={100}
                value={wipePercent}
                onChange={(e) => setWipePercent(Number(e.target.value))}
                aria-label="Overlay comparison wipe slider"
                className="cf-slider flex-1"
              />
              <span className="font-mono tabular-nums w-10 text-right text-[#0B0F19] font-semibold">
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

      {/* Clean Horizontal Visual Copies Filmstrip */}
      <div className={`h-[196px] shrink-0 p-3.5 flex flex-col gap-2.5 ${SURFACE_CARD}`}>
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-[13px] font-bold text-[#0B0F19] tabular-nums">
            Copies in Group ({group.members.length})
          </span>
          <span className="text-[12px] text-[#667085]">
            Click card to inspect · Toggle checkbox to queue for Recycle Bin
          </span>
        </div>

        <div className="flex-1 min-h-0 flex items-stretch gap-3 overflow-x-auto pb-0.5">
          {group.members.map((member) => {
            const isFocused = candidate.id === member.id;
            return (
              <div
                key={member.id}
                onClick={() => onSelectCandidate(member.id)}
                className={`w-[208px] shrink-0 rounded-[11px] p-2 flex flex-col gap-2 cursor-pointer transition-colors border ${
                  isFocused
                    ? 'bg-[#EFF6FF] border-[#2563EB]'
                    : member.selectedForRemoval
                      ? 'bg-white border-[#FECACA] hover:bg-[#FEF2F2]/40'
                      : 'bg-white border-[#E6E8EE] hover:bg-[#F8F9FB]'
                }`}
              >
                <div className="h-[80px] rounded-[7px] overflow-hidden bg-[#F8F9FB]">
                  <SafeImage
                    src={member.imageUrl}
                    alt={member.fileName}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex items-start gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={member.selectedForRemoval}
                    aria-label={`Select ${member.fileName} for removal`}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggleMemberSelection(group.id, member.id)}
                    className="mt-0.5 h-4 w-4 rounded border-[#D1D5DF] accent-[#DC2626] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[12px] font-semibold text-[#0B0F19] truncate">
                        {member.fileName}
                      </span>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          member.selectedForRemoval ? 'text-[#DC2626]' : 'text-[#15803D]'
                        }`}
                      >
                        {member.selectedForRemoval ? 'Remove' : 'Keep'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#667085] tabular-nums truncate flex items-center gap-1">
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
                        <Link2 className="w-3 h-3 text-[#2563EB] shrink-0" aria-hidden="true" />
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
