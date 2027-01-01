import { RiArrowDownSLine as ChevronDown, RiLayoutColumnLine as Columns2, RiFolderLine as Folder, RiGridLine as LayoutGrid, RiListCheck as List, RiDeleteBinLine as Trash2, RiCloseLine as X } from '@remixicon/react';
import { useEffect, useRef, useState } from 'react';
import { POPOVER_SURFACE } from '../../theme/tokens';
import {
  AutoSelectRule,
  DuplicateGroup,
  GroupFilterTab,
  ImageMember,
  ResultsViewMode,
  SortOption,
} from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { BatchDeleteStrip, BatchRecycleScope, SectionBatchStat } from '../BatchDeleteStrip';
import { Button } from '../common';
import { StudioStagePane } from '../StudioStagePane';
import { ResultsCompareLightbox } from './ResultsCompareLightbox';
import { ResultsControlBar } from './ResultsControlBar';
import { ResultsDetailsView, ResultsGridView } from './ResultsMemberViews';
import { ResultsSidebar } from './ResultsSidebar';

interface ResultsStageProps {
  groups: DuplicateGroup[];
  totalUnfilteredGroups: number;
  activeGroup: DuplicateGroup | null;
  activeMemberId: string | null;
  warningGroupCount: number;
  similarityThreshold: number;
  filterTab: GroupFilterTab;
  sortBy: SortOption;
  searchQuery: string;
  batchSelectedIds: Set<string>;
  summary: {
    selectedFiles: number;
    reclaimableBytes: number;
    allStat: SectionBatchStat;
    exactStat: SectionBatchStat;
    similarStat: SectionBatchStat;
    checkedStat: SectionBatchStat;
  };
  viewMode: ResultsViewMode;
  onViewModeChange: (mode: ResultsViewMode) => void;
  onFilterTabChange: (tab: GroupFilterTab) => void;
  onSortChange: (sort: SortOption) => void;
  onSearchChange: (q: string) => void;
  onClearFilters: () => void;
  onApplyAutoSelect: (rule: AutoSelectRule) => void;
  onSelectGroup: (groupId: string) => void;
  onToggleBatchGroup: (groupId: string) => void;
  onToggleAllVisibleBatch: (selectAll: boolean) => void;
  onSelectCandidate: (memberId: string) => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
  onKeepOnlyMember: (groupId: string, memberId: string) => void;
  onDismissGroup: (groupId: string) => void;
  onRequestBatchDelete: (scope: BatchRecycleScope) => void;
  onOpenHistory?: () => void;
  onOpenSettings: () => void;
  onNotify?: (title: string, detail: string) => void;
  onBack: () => void;
}

const SCOPE_OPTIONS: { scope: BatchRecycleScope; label: string }[] = [
  { scope: 'all', label: 'All selected' },
  { scope: 'exact', label: 'Duplicates only' },
  { scope: 'similar', label: 'Similar only' },
  { scope: 'checked', label: 'Checked groups' },
];

export function ResultsStage({
  groups,
  totalUnfilteredGroups,
  activeGroup,
  activeMemberId,
  warningGroupCount,
  similarityThreshold,
  filterTab,
  sortBy,
  searchQuery,
  batchSelectedIds,
  summary,
  viewMode,
  onViewModeChange,
  onFilterTabChange,
  onSortChange,
  onSearchChange,
  onClearFilters,
  onApplyAutoSelect,
  onSelectGroup,
  onToggleBatchGroup,
  onToggleAllVisibleBatch,
  onSelectCandidate,
  onToggleMemberSelection,
  onKeepOnlyMember,
  onDismissGroup,
  onRequestBatchDelete,
  onOpenHistory,
  onOpenSettings,
  onNotify,
  onBack,
}: ResultsStageProps) {
  const [scopeOpen, setScopeOpen] = useState(false);
  const [removeScope, setRemoveScope] = useState<BatchRecycleScope>('all');
  const [lightboxMember, setLightboxMember] = useState<ImageMember | null>(null);
  const scopeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (scopeMenuRef.current && !scopeMenuRef.current.contains(e.target as Node)) {
        setScopeOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const activeGroupIdx = activeGroup ? groups.findIndex((g) => g.id === activeGroup.id) : -1;

  const activeScopeStat =
    removeScope === 'exact'
      ? summary.exactStat
      : removeScope === 'similar'
        ? summary.similarStat
        : removeScope === 'checked'
          ? summary.checkedStat
          : summary.allStat;

  const handleOpenInFolder = (member: ImageMember) => {
    const dir = member.fullPath.replace(/[\\/][^\\/]+$/, '');
    navigator.clipboard?.writeText(dir).catch(() => {});
    onNotify?.('Folder path copied', `${dir} (Explorer opens on Windows app)`);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--cf-res-surface)]">
      {/* Shared 44px frameless Control Bar */}
      <ResultsControlBar
        activeNav="scan"
        onScan={onBack}
        onHistory={onOpenHistory}
        onSettings={onOpenSettings}
        onClose={onBack}
      />

      {/* Main layout: Fixed 240px Sidebar + Stretching Right Area */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <ResultsSidebar
          groups={groups}
          activeGroupId={activeGroup?.id ?? null}
          sortBy={sortBy}
          batchSelectedIds={batchSelectedIds}
          onSortChange={onSortChange}
          onApplyAutoSelect={onApplyAutoSelect}
          onSelectGroup={onSelectGroup}
          onToggleBatchGroup={onToggleBatchGroup}
          onToggleAllVisibleBatch={onToggleAllVisibleBatch}
          onDismissGroup={onDismissGroup}
          onBack={onBack}
        />

        <div className="relative flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--cf-res-surface)]">
          {/* Toolbar (58px, side padding 16, gap 12, 1px bottom border) */}
          <div className="h-[58px] px-4 border-b border-[var(--cf-res-line)] flex items-center gap-3 shrink-0">
            <BatchDeleteStrip
              allStat={summary.allStat}
              exactStat={summary.exactStat}
              similarStat={summary.similarStat}
              checkedStat={summary.checkedStat}
              activeFilter={filterTab}
              onSelectFilter={onFilterTabChange}
              onRequestBatchDelete={onRequestBatchDelete}
            />

            {warningGroupCount > 0 && (
              <Button
                size="xs"
                variant={filterTab === 'warnings' ? 'danger' : 'soft-danger'}
                onClick={() =>
                  onFilterTabChange(filterTab === 'warnings' ? 'all' : 'warnings')
                }
              >
                Warnings · {warningGroupCount}
              </Button>
            )}

            <div className="flex-1" />

            {/* Search field (170 x 30, radius 8) */}
            <div className="relative w-[170px] shrink-0">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search files"
                aria-label="Search files"
                className="w-full h-[30px] px-3 pr-7 rounded-[8px] bg-[var(--cf-res-fill)] text-[13px] text-[var(--cf-res-text)] placeholder:text-[var(--cf-res-text-muted)] outline-none focus:ring-2 focus:ring-[var(--cf-res-accent)]/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--cf-res-text-muted)] hover:text-[var(--cf-res-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* View Switcher (Compare | Grid | List) */}
            <div className="h-[30px] p-[2px] rounded-[9px] bg-[var(--cf-res-fill)] inline-flex items-center gap-[2px] shrink-0">
              <button
                type="button"
                title="Split compare"
                aria-label="Split compare view"
                onClick={() => onViewModeChange('compare')}
                className={`w-[30px] h-[26px] rounded-[7px] flex items-center justify-center cursor-pointer transition-colors ${
                  viewMode === 'compare'
                    ? 'bg-white text-[var(--cf-res-text)] shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
                    : 'text-[var(--cf-res-text-muted)] hover:bg-[var(--cf-res-fill)]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Grid view"
                aria-label="Grid thumbnail view"
                onClick={() => onViewModeChange('grid')}
                className={`w-[30px] h-[26px] rounded-[7px] flex items-center justify-center cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white text-[var(--cf-res-text)] shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
                    : 'text-[var(--cf-res-text-muted)] hover:bg-[var(--cf-res-fill)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="List view"
                aria-label="List view"
                onClick={() => onViewModeChange('details')}
                className={`w-[30px] h-[26px] rounded-[7px] flex items-center justify-center cursor-pointer transition-colors ${
                  viewMode === 'details'
                    ? 'bg-white text-[var(--cf-res-text)] shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
                    : 'text-[var(--cf-res-text-muted)] hover:bg-[var(--cf-res-fill)]'
                }`}
              >
                <List className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Open Folder button (30 x 30, radius 8) */}
            <button
              type="button"
              disabled={!activeGroup?.members[0]}
              onClick={() => activeGroup?.members[0] && handleOpenInFolder(activeGroup.members[0])}
              aria-label="Open folder"
              className="w-[30px] h-[30px] rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] disabled:opacity-40 text-[var(--cf-res-icon)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Folder className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Content */}
          {!activeGroup ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center pb-24">
              <p className="text-[15px] font-bold text-[var(--cf-res-text)]">
                {totalUnfilteredGroups > 0
                  ? 'No matching groups'
                  : 'No duplicates found — your folders are clean'}
              </p>
              <p className="mt-1 text-[12px] text-[var(--cf-res-text-muted)]">
                {totalUnfilteredGroups > 0
                  ? 'Try clearing your search query or active filter.'
                  : `No duplicate or similar images detected at ${similarityThreshold}% threshold.`}
              </p>
              <div className="mt-4">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={totalUnfilteredGroups > 0 ? onClearFilters : onOpenSettings}
                >
                  {totalUnfilteredGroups > 0 ? 'Clear filter' : 'Lower Threshold'}
                </Button>
              </div>
            </div>
          ) : viewMode === 'compare' ? (
            <div className="flex-1 min-h-0 px-4 pt-[18px] pb-[78px] flex flex-col overflow-hidden">
              <StudioStagePane
                group={activeGroup}
                focusedMemberId={activeMemberId}
                showGroupsSidebar={false}
                showDetailsSidebar={false}
                groupIndex={activeGroupIdx}
                totalGroups={groups.length}
                onPrevGroup={
                  activeGroupIdx > 0
                    ? () => onSelectGroup(groups[activeGroupIdx - 1].id)
                    : undefined
                }
                onNextGroup={
                  activeGroupIdx >= 0 && activeGroupIdx < groups.length - 1
                    ? () => onSelectGroup(groups[activeGroupIdx + 1].id)
                    : undefined
                }
                onOpenLargeView={setLightboxMember}
                onKeepOnlyMember={onKeepOnlyMember}
                onOpenInFolder={handleOpenInFolder}
                onToggleGroupsSidebar={() => onViewModeChange('grid')}
                onToggleDetailsSidebar={() => onViewModeChange('details')}
                onSelectCandidate={onSelectCandidate}
                onToggleMemberSelection={onToggleMemberSelection}
              />
            </div>
          ) : viewMode === 'grid' ? (
            <ResultsGridView
              group={activeGroup}
              groupIndex={Math.max(0, activeGroupIdx)}
              onSelectCandidate={onSelectCandidate}
              onToggleMemberSelection={onToggleMemberSelection}
              onInspectLightbox={setLightboxMember}
              onOpenInFolder={handleOpenInFolder}
            />
          ) : (
            <ResultsDetailsView
              group={activeGroup}
              groupIndex={Math.max(0, activeGroupIdx)}
              onSelectCandidate={onSelectCandidate}
              onToggleMemberSelection={onToggleMemberSelection}
              onKeepOnlyMember={onKeepOnlyMember}
              onInspectLightbox={setLightboxMember}
            />
          )}

          {/* Floating translucent Action Bar (50px, margin 16 L/R, 14 bottom) */}
          <div className="pointer-events-none absolute left-4 right-4 bottom-[14px] flex items-center">
            <div className="pointer-events-auto w-full h-[50px] pl-[18px] pr-[10px] py-[10px] rounded-[16px] bg-[var(--cf-res-action-bar-bg)] backdrop-blur-md shadow-[0_8px_28px_rgba(0,0,0,0.12)] flex items-center gap-[10px]">
              <button
                type="button"
                onClick={onBack}
                className="h-[30px] px-3 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[13px] font-medium text-[var(--cf-res-text)] cursor-pointer transition-colors shrink-0"
              >
                Back
              </button>

              <div className="flex-1 min-w-0 text-[13px] tabular-nums truncate">
                <span className="font-semibold text-[var(--cf-res-text)]">
                  {activeScopeStat.selectedFiles} selected
                </span>
                <span className="text-[var(--cf-res-text-muted)]">
                  {' '}· {formatBytes(activeScopeStat.reclaimableBytes)} reclaimable
                </span>
              </div>

              <div className="relative shrink-0" ref={scopeMenuRef}>
                <button
                  type="button"
                  onClick={() => setScopeOpen((v) => !v)}
                  className="h-[30px] px-3 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[13px] font-medium text-[var(--cf-res-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>{SCOPE_OPTIONS.find((s) => s.scope === removeScope)?.label ?? 'All selected'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--cf-res-text-muted)]" aria-hidden="true" />
                </button>

                {scopeOpen && (
                  <div className={`absolute right-0 bottom-10 z-30 w-44 ${POPOVER_SURFACE} p-1 text-left`}>
                    {SCOPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.scope}
                        type="button"
                        onClick={() => {
                          setRemoveScope(opt.scope);
                          setScopeOpen(false);
                        }}
                        className={`w-full h-7 px-2.5 text-[12px] rounded-[var(--cf-radius-xs)] cursor-pointer text-left transition-colors ${
                          removeScope === opt.scope
                            ? 'bg-[var(--cf-res-accent)] text-white font-semibold'
                            : 'text-[var(--cf-res-text)] hover:bg-[var(--cf-res-accent)] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={activeScopeStat.selectedFiles === 0}
                onClick={() => onRequestBatchDelete(removeScope)}
                className="h-[30px] px-3 rounded-[8px] bg-[var(--cf-res-remove)] hover:bg-[var(--cf-res-remove-hover)] disabled:opacity-45 text-[13px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Move to Trash</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <ResultsCompareLightbox
        group={activeGroup}
        focusedMember={lightboxMember}
        onClose={() => setLightboxMember(null)}
        onHistory={onOpenHistory}
        onSettings={onOpenSettings}
        onBackToScan={onBack}
        onToggleMemberSelection={onToggleMemberSelection}
        onKeepOnlyMember={onKeepOnlyMember}
      />
    </div>
  );
}
