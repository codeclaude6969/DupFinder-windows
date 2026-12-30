import { RiArrowLeftSLine as ChevronLeft, RiArrowRightSLine as ChevronRight, RiFolderLine as Folder, RiFullscreenLine as Maximize2 } from '@remixicon/react';
import { useState } from 'react';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes } from '../utils/format';
import { Checkbox, SafeImage } from './common';
import { ResultTag } from './wizard/ResultsControlBar';

interface StudioStagePaneProps {
  group: DuplicateGroup | null;
  focusedMemberId: string | null;
  showGroupsSidebar: boolean;
  showDetailsSidebar: boolean;
  groupIndex?: number;
  totalGroups?: number;
  onPrevGroup?: () => void;
  onNextGroup?: () => void;
  onOpenLargeView?: (member: ImageMember) => void;
  onKeepOnlyMember?: (groupId: string, memberId: string) => void;
  onOpenInFolder?: (member: ImageMember) => void;
  onToggleGroupsSidebar: () => void;
  onToggleDetailsSidebar: () => void;
  onSelectCandidate: (memberId: string) => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
}

type CompareMode = 'side-by-side' | 'wipe';

export function StudioStagePane({
  group,
  focusedMemberId,
  groupIndex = 0,
  totalGroups = 1,
  onPrevGroup,
  onNextGroup,
  onOpenLargeView,
  onKeepOnlyMember,
  onOpenInFolder,
  onSelectCandidate,
  onToggleMemberSelection,
}: StudioStagePaneProps) {
  const [compareMode, setCompareMode] = useState<CompareMode>('side-by-side');
  const [wipePercent, setWipePercent] = useState<number>(50);

  if (!group) {
    return (
      <section className="flex-1 min-w-0 flex items-center justify-center p-8 text-center">
        <p className="text-[14px] font-semibold text-[var(--cf-res-text)]">
          No group selected
        </p>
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

  const canPrev = groupIndex > 0 && Boolean(onPrevGroup);
  const canNext = groupIndex < totalGroups - 1 && Boolean(onNextGroup);

  const panes = [
    {
      member: primaryKeep,
      isRemove: false,
      actionLabel: 'Delete',
      onAction: () => onToggleMemberSelection(group.id, primaryKeep.id),
    },
    {
      member: candidate,
      isRemove: true,
      actionLabel: 'Keep instead',
      onAction: () => {
        if (onKeepOnlyMember) {
          onKeepOnlyMember(group.id, candidate.id);
        } else {
          onToggleMemberSelection(group.id, candidate.id);
        }
      },
    },
  ];

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col gap-3">
      {/* Header row: Group X of Y · N% match | ‹ › | Split / Overlay */}
      <div className="h-[30px] flex items-center gap-[10px] shrink-0">
        <div className="flex-1 min-w-0 flex items-center gap-1.5">
          <h2 className="text-[16px] font-bold text-[var(--cf-res-text)] truncate">
            Group {groupIndex + 1} of {totalGroups}
          </h2>
          <span className="text-[16px] text-[var(--cf-res-text-muted)]">·</span>
          <span className="text-[16px] font-bold text-[var(--cf-res-accent)] tabular-nums whitespace-nowrap">
            {group.kind === 'exact' ? '100% match' : `${group.similarityPct}% match`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canPrev}
            onClick={onPrevGroup}
            aria-label="Previous group"
            className="w-[30px] h-[30px] rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] disabled:opacity-40 text-[var(--cf-res-text)] flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!canNext}
            onClick={onNextGroup}
            aria-label="Next group"
            className="w-[30px] h-[30px] rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] disabled:opacity-40 text-[var(--cf-res-text)] flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="h-[30px] p-[2px] rounded-[9px] bg-[var(--cf-res-fill)] inline-flex items-center gap-[2px] shrink-0">
          <button
            type="button"
            onClick={() => setCompareMode('side-by-side')}
            className={`h-[26px] px-2.5 rounded-[7px] text-[13px] cursor-pointer transition-colors ${
              compareMode === 'side-by-side'
                ? 'bg-[var(--cf-res-surface)] text-[var(--cf-res-text)] font-medium shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
                : 'text-[var(--cf-res-text-muted)] font-normal hover:bg-[var(--cf-res-fill)]'
            }`}
          >
            Split
          </button>
          <button
            type="button"
            onClick={() => setCompareMode('wipe')}
            className={`h-[26px] px-2.5 rounded-[7px] text-[13px] cursor-pointer transition-colors ${
              compareMode === 'wipe'
                ? 'bg-[var(--cf-res-surface)] text-[var(--cf-res-text)] font-medium shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
                : 'text-[var(--cf-res-text-muted)] font-normal hover:bg-[var(--cf-res-fill)]'
            }`}
          >
            Overlay
          </button>
        </div>
      </div>

      {/* Two equal dark viewer panes (gap 12) */}
      {compareMode === 'side-by-side' ? (
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-3">
          {panes.map(({ member, isRemove, actionLabel, onAction }, idx) => (
            <div key={`${member.id}-${idx}`} className="min-w-0 min-h-0 flex flex-col gap-2">
              <div
                onDoubleClick={() => onOpenLargeView?.(member)}
                className="group relative flex-1 min-h-0 rounded-[14px] bg-[var(--cf-res-viewer)] overflow-hidden flex items-center justify-center cursor-pointer"
              >
                <SafeImage
                  src={member.imageUrl}
                  alt={member.fileName}
                  className="w-full h-full object-contain"
                  fallbackLabel={member.fileName}
                />
                {onOpenLargeView && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLargeView(member);
                    }}
                    aria-label="Open full-screen compare"
                    className="absolute top-2.5 right-2.5 w-[30px] h-[30px] rounded-[8px] bg-white/90 hover:bg-[var(--cf-res-accent)] text-[var(--cf-res-text)] hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="h-[30px] flex items-center gap-2 min-w-0 shrink-0">
                <ResultTag isRemove={isRemove} />
                <span className="text-[13px] font-semibold text-[var(--cf-res-text)] truncate flex-1 min-w-0">
                  {member.fileName}
                </span>
                <span className="text-[12px] text-[var(--cf-res-text-muted)] tabular-nums whitespace-nowrap shrink-0">
                  {member.width}×{member.height} · {formatBytes(member.sizeBytes)}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenInFolder?.(member)}
                  aria-label={`Reveal ${member.fileName} in folder`}
                  className="w-[30px] h-[30px] rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[var(--cf-res-icon)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <Folder className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onAction}
                  disabled={isRemove && member.id === primaryKeep.id}
                  className="h-[30px] px-3 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] disabled:opacity-40 text-[13px] font-medium text-[var(--cf-res-text)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {actionLabel}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5">
          <div className="relative flex-1 min-h-0 rounded-[14px] overflow-hidden bg-[var(--cf-res-viewer)]">
            <SafeImage
              src={candidate.imageUrl}
              alt={candidate.fileName}
              className="absolute inset-0 w-full h-full object-contain"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
            >
              <SafeImage
                src={primaryKeep.imageUrl}
                alt={primaryKeep.fileName}
                className="w-full h-full object-contain"
              />
            </div>
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[var(--cf-res-accent)] pointer-events-none"
              style={{ left: `${wipePercent}%` }}
            />
          </div>

          <div className="h-[30px] flex items-center gap-3 text-[12px] text-[var(--cf-res-text-muted)] shrink-0">
            <span className="font-medium whitespace-nowrap">Overlay wipe</span>
            <input
              type="range"
              min={0}
              max={100}
              value={wipePercent}
              onChange={(e) => setWipePercent(Number(e.target.value))}
              aria-label="Overlay wipe position"
              className="cf-slider flex-1"
            />
            <span className="tabular-nums w-10 text-right font-semibold text-[var(--cf-res-text)]">
              {wipePercent}%
            </span>
          </div>
        </div>
      )}

      {/* Optional compact filmstrip only when group has >2 copies */}
      {group.members.length > 2 && (
        <div className="h-[68px] shrink-0 flex items-center gap-2 overflow-x-auto pt-1">
          {group.members.map((member) => {
            const isFocused = candidate.id === member.id;
            return (
              <div
                key={member.id}
                onClick={() => onSelectCandidate(member.id)}
                className={`h-[60px] px-2 rounded-[10px] shrink-0 flex items-center gap-2 cursor-pointer transition-colors ${
                  isFocused
                    ? 'bg-[var(--cf-res-accent)]/10 ring-1 ring-[var(--cf-res-accent)]'
                    : 'bg-[var(--cf-res-card)] hover:bg-[var(--cf-res-fill)]'
                }`}
              >
                <div className="w-11 h-11 rounded-[7px] overflow-hidden shrink-0">
                  <SafeImage
                    src={member.imageUrl}
                    alt={member.fileName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 max-w-[120px]">
                  <div className="text-[11.5px] font-semibold text-[var(--cf-res-text)] truncate">
                    {member.fileName}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Checkbox
                      checked={member.selectedForRemoval}
                      danger
                      onChange={() => onToggleMemberSelection(group.id, member.id)}
                      ariaLabel={`Toggle ${member.fileName}`}
                    />
                    <span className="text-[10.5px] text-[var(--cf-res-text-muted)] tabular-nums">
                      {formatBytes(member.sizeBytes)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
