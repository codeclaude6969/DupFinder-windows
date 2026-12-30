import { RiArrowDownSLine as ChevronDown, RiArrowLeftSLine as ChevronLeft, RiArrowRightSLine as ChevronRight, RiEyeLine as Eye, RiGridLine as LayoutGrid, RiListCheck as List, RiMoreFill as MoreHorizontal, RiSearchLine as Search, RiDeleteBinLine as Trash2, RiCloseLine as X } from '@remixicon/react';
import { useEffect, useRef, useState } from 'react';
import { INPUT_FIELD, POPOVER_SURFACE, SURFACE_CARD } from '../../theme/tokens';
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
import { Button, IconButton } from '../common';
import { StudioStagePane } from '../StudioStagePane';
import { ResultsCompareLightbox } from './ResultsCompareLightbox';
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
  onOpenSettings,
  onNotify,
  onBack,
}: ResultsStageProps) {
  const [scopeOpen, setScopeOpen] = useState(false);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [removeScope, setRemoveScope] = useState<BatchRecycleScope>('all');
  const [lightboxMember, setLightboxMember] = useState<ImageMember | null>(null);
  const scopeMenuRef = useRef<HTMLDivElement>(null);
  const groupMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (scopeMenuRef.current && !scopeMenuRef.current.contains(e.target as Node)) {
        setScopeOpen(false);
      }
      if (groupMenuRef.current && !groupMenuRef.current.contains(e.target as Node)) {
        setGroupMenuOpen(false);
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

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--cf-canvas)]">
      <BatchDeleteStrip
        allStat={summary.allStat}
        exactStat={summary.exactStat}
        similarStat={summary.similarStat}
        checkedStat={summary.checkedStat}
        activeFilter={filterTab}
        onSelectFilter={onFilterTabChange}
        onRequestBatchDelete={onRequestBatchDelete}
      />

      <div className="flex-1 min-h-0 px-4 py-2.5 flex gap-2.5 overflow-hidden">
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

        <div className="flex-1 min-w-0 flex flex-col gap-2.5">
          <div className={`flex-1 min-h-0 ${SURFACE_CARD} flex flex-col overflow-hidden`}>
            <div className="h-[40px] px-3 border-b border-[var(--cf-hairline)] flex items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative w-[210px]">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search files..."
                    aria-label="Search files"
                    className={`w-full pl-8 pr-7 ${INPUT_FIELD}`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--cf-text-muted)] hover:text-[var(--cf-text-strong)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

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
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {viewMode === 'compare' && groups.length > 0 && activeGroupIdx >= 0 && (
                  <div className="flex items-center gap-1.5 mr-2 pr-2 border-r border-[var(--cf-hairline)]">
                    <IconButton
                      size="xs"
                      circular
                      disabled={activeGroupIdx <= 0}
                      aria-label="Previous group"
                      onClick={() => onSelectGroup(groups[activeGroupIdx - 1].id)}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </IconButton>
                    <span className="text-[11px] font-medium text-[var(--cf-text-muted)] tabular-nums whitespace-nowrap">
                      {activeGroupIdx + 1} / {groups.length}
                    </span>
                    <IconButton
                      size="xs"
                      circular
                      disabled={activeGroupIdx >= groups.length - 1}
                      aria-label="Next group"
                      onClick={() => onSelectGroup(groups[activeGroupIdx + 1].id)}
                    >
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </IconButton>
                  </div>
                )}

                {activeGroup && (
                  <div className="relative" ref={groupMenuRef}>
                    <IconButton
                      variant="subtle"
                      size="sm"
                      active={groupMenuOpen}
                      title="More options"
                      aria-label="Group options"
                      onClick={() => setGroupMenuOpen((v) => !v)}
                    >
                      <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                    </IconButton>

                    {groupMenuOpen && (
                      <div className={`absolute right-0 top-8 z-30 w-52 ${POPOVER_SURFACE} p-1`}>
                        <button
                          type="button"
                          onClick={() => {
                            setGroupMenuOpen(false);
                            const m = activeGroup.members.find((x) => x.id === activeMemberId) ?? activeGroup.members[0];
                            if (m) setLightboxMember(m);
                          }}
                          className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-modal-text)] hover:bg-[var(--cf-accent)] hover:text-white cursor-pointer transition-colors"
                        >
                          Compare large
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGroupMenuOpen(false);
                            onApplyAutoSelect('keep_highest_resolution');
                          }}
                          className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-modal-text)] hover:bg-[var(--cf-accent)] hover:text-white cursor-pointer transition-colors"
                        >
                          Keep best quality
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGroupMenuOpen(false);
                            onDismissGroup(activeGroup.id);
                          }}
                          className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-modal-text)] hover:bg-[var(--cf-accent)] hover:text-white cursor-pointer transition-colors"
                        >
                          Remove group (keep files)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGroupMenuOpen(false);
                            onOpenSettings();
                          }}
                          className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-modal-text)] hover:bg-[var(--cf-accent)] hover:text-white cursor-pointer transition-colors"
                        >
                          Settings
                        </button>
                        <div className="h-px bg-[var(--cf-modal-divider)] my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setGroupMenuOpen(false);
                            onRequestBatchDelete('all');
                          }}
                          className="w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] text-[var(--cf-danger)] hover:bg-[var(--cf-danger)] hover:text-white cursor-pointer transition-colors"
                        >
                          Review selected
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-0.5 pl-1 border-l border-[var(--cf-hairline)]">
                  <IconButton
                    variant="subtle"
                    size="sm"
                    active={viewMode === 'compare'}
                    title="Compare View"
                    aria-label="Split and Overlay compare view"
                    onClick={() => onViewModeChange('compare')}
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    variant="subtle"
                    size="sm"
                    active={viewMode === 'grid'}
                    title="Grid View"
                    aria-label="Grid thumbnail view"
                    onClick={() => onViewModeChange('grid')}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    variant="subtle"
                    size="sm"
                    active={viewMode === 'details'}
                    title="List View"
                    aria-label="List view"
                    onClick={() => onViewModeChange('details')}
                  >
                    <List className="w-3.5 h-3.5" aria-hidden="true" />
                  </IconButton>
                </div>
              </div>
            </div>

            {!activeGroup ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <p className="text-[15px] font-bold text-[var(--cf-text-strong)]">
                  {totalUnfilteredGroups > 0
                    ? 'No matching groups'
                    : 'No duplicates found — your folders are clean'}
                </p>
                <p className="mt-1 text-[12px] text-[var(--cf-text-muted)]">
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
              <div className="flex-1 min-h-0 p-2 flex flex-col overflow-hidden">
                <StudioStagePane
                  group={activeGroup}
                  focusedMemberId={activeMemberId}
                  showGroupsSidebar={false}
                  showDetailsSidebar={false}
                  onToggleGroupsSidebar={() => onViewModeChange('grid')}
                  onToggleDetailsSidebar={() => onViewModeChange('details')}
                  onSelectCandidate={onSelectCandidate}
                  onToggleMemberSelection={onToggleMemberSelection}
                />
              </div>
            ) : viewMode === 'grid' ? (
              <ResultsGridView
                group={activeGroup}
                onSelectCandidate={onSelectCandidate}
                onToggleMemberSelection={onToggleMemberSelection}
                onInspectLightbox={setLightboxMember}
                onOpenInFolder={(member) => {
                  const dir = member.fullPath.replace(/[\\/][^\\/]+$/, '');
                  navigator.clipboard?.writeText(dir).catch(() => {});
                  onNotify?.('Folder path copied', `${dir} (Explorer opens on Windows app)`);
                }}
              />
            ) : (
              <ResultsDetailsView
                group={activeGroup}
                onSelectCandidate={onSelectCandidate}
                onToggleMemberSelection={onToggleMemberSelection}
                onKeepOnlyMember={onKeepOnlyMember}
                onInspectLightbox={setLightboxMember}
              />
            )}
          </div>

          <div className="h-[var(--cf-btn-h-sm)] flex items-center justify-end gap-2 shrink-0">
            <div className="text-[12px] text-[var(--cf-text-muted)] tabular-nums mr-1">
              <span className="font-semibold text-[var(--cf-text-strong)]">
                {activeScopeStat.selectedFiles} selected
              </span>
              <span className="mx-1.5">·</span>
              <span className="font-semibold text-[var(--cf-accent)]">
                {formatBytes(activeScopeStat.reclaimableBytes)}
              </span>
            </div>

            <div className="relative" ref={scopeMenuRef}>
              <Button
                variant="secondary"
                size="sm"
                active={scopeOpen}
                onClick={() => setScopeOpen((v) => !v)}
                trailingIcon={<ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                {SCOPE_OPTIONS.find((s) => s.scope === removeScope)?.label ?? 'All selected'}
              </Button>

              {scopeOpen && (
                <div className={`absolute right-0 bottom-8 z-30 w-44 ${POPOVER_SURFACE} p-1 text-left`}>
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
                          ? 'bg-[var(--cf-accent)] text-white font-semibold'
                          : 'text-[var(--cf-modal-text)] hover:bg-[var(--cf-accent)] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Button
              variant="primary"
              size="sm"
              disabled={activeScopeStat.selectedFiles === 0}
              onClick={() => onRequestBatchDelete(removeScope)}
              icon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Move to Trash
            </Button>
          </div>
        </div>
      </div>

      <ResultsCompareLightbox
        group={activeGroup}
        focusedMember={lightboxMember}
        onClose={() => setLightboxMember(null)}
        onToggleMemberSelection={onToggleMemberSelection}
      />
    </div>
  );
}
