import { ChevronDown, Eye, LayoutGrid, List, Search, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
import { StudioStagePane } from '../StudioStagePane';
import { ResultsDetailsView, ResultsGridView, ResultsLightbox } from './ResultsMemberViews';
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
  onRequestBatchDelete: (scope: BatchRecycleScope) => void;
  onOpenSettings: () => void;
  onBack: () => void;
}

const SCOPE_OPTIONS: { scope: BatchRecycleScope; label: string }[] = [
  { scope: 'all', label: 'All Selected -> Trash' },
  { scope: 'exact', label: 'Duplicates Only -> Trash' },
  { scope: 'similar', label: 'Similar Only -> Trash' },
  { scope: 'checked', label: 'Checked Groups -> Trash' },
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
  onRequestBatchDelete,
  onOpenSettings,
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

  const activeScopeStat =
    removeScope === 'exact'
      ? summary.exactStat
      : removeScope === 'similar'
        ? summary.similarStat
        : removeScope === 'checked'
          ? summary.checkedStat
          : summary.allStat;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-gradient-to-br from-[#DCE7FC] via-[#EFF4FF] to-[#F6F9FF]">
      <BatchDeleteStrip
        allStat={summary.allStat}
        exactStat={summary.exactStat}
        similarStat={summary.similarStat}
        checkedStat={summary.checkedStat}
        activeFilter={filterTab}
        onSelectFilter={onFilterTabChange}
        onRequestBatchDelete={onRequestBatchDelete}
      />

      <div className="flex-1 min-h-0 p-3 flex gap-3 overflow-hidden">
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
          onBack={onBack}
        />

        <div className="flex-1 min-w-0 flex flex-col gap-3">
          <div className="flex-1 min-h-0 rounded-[12px] border border-[#E2E8F0] bg-white flex flex-col overflow-hidden">
            <div className="h-[46px] px-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative w-[220px]">
                  <Search
                    className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search files..."
                    aria-label="Search files"
                    className="w-full h-8 pl-8 pr-7 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] text-[12px] text-[#1E293B] focus:outline-none focus:border-[#3B76F6]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#1E293B] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {warningGroupCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onFilterTabChange(filterTab === 'warnings' ? 'all' : 'warnings')
                    }
                    className={`h-7 px-3 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                      filterTab === 'warnings'
                        ? 'bg-[#DC2626] border-[#DC2626] text-white'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2]'
                    }`}
                  >
                    Warnings · {warningGroupCount}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  title="Split & Overlay Compare"
                  aria-label="Split and Overlay compare view"
                  onClick={() => onViewModeChange('compare')}
                  className={`w-8 h-8 rounded-[7px] border flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'compare'
                      ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#3B76F6]'
                      : 'bg-white border-transparent text-[#64748B] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Eye className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title="Grid View"
                  aria-label="Grid thumbnail view"
                  onClick={() => onViewModeChange('grid')}
                  className={`w-8 h-8 rounded-[7px] border flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#3B76F6]'
                      : 'bg-white border-transparent text-[#64748B] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title="Details View"
                  aria-label="Details metadata list view"
                  onClick={() => onViewModeChange('details')}
                  className={`w-8 h-8 rounded-[7px] border flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'details'
                      ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#3B76F6]'
                      : 'bg-white border-transparent text-[#64748B] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <List className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {!activeGroup ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <p className="text-[15px] font-bold text-[#0F172A]">
                  {totalUnfilteredGroups > 0
                    ? 'No matching groups'
                    : 'No duplicates found — your folders are clean'}
                </p>
                <p className="mt-1 text-[12px] text-[#64748B]">
                  {totalUnfilteredGroups > 0
                    ? 'Try clearing your search query or active filter.'
                    : `No duplicate or similar images detected at ${similarityThreshold}% threshold.`}
                </p>
                <button
                  type="button"
                  onClick={totalUnfilteredGroups > 0 ? onClearFilters : onOpenSettings}
                  className="mt-4 h-9 px-4 rounded-[8px] bg-[#3B76F6] hover:bg-[#2563EB] text-white text-[12px] font-semibold cursor-pointer"
                >
                  {totalUnfilteredGroups > 0 ? 'Clear filter' : 'Lower Threshold'}
                </button>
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

          <div className="h-[40px] flex items-center justify-end gap-3 shrink-0">
            <div className="text-right leading-tight">
              <div className="text-[12px] text-[#334155] tabular-nums">
                Selected:{' '}
                <span className="font-semibold text-[#3B76F6]">
                  {activeScopeStat.selectedFiles}
                </span>{' '}
                <span className="font-semibold text-[#3B76F6]">
                  ( {formatBytes(activeScopeStat.reclaimableBytes)} )
                </span>
              </div>
              <div className="relative inline-block" ref={scopeMenuRef}>
                <button
                  type="button"
                  onClick={() => setScopeOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#1E293B] cursor-pointer"
                >
                  <span>
                    {SCOPE_OPTIONS.find((s) => s.scope === removeScope)?.label ??
                      'Remove to Trash'}
                  </span>
                  <span className="w-4 h-4 rounded-[3px] bg-[#3B76F6] text-white inline-flex items-center justify-center">
                    <ChevronDown className="w-3 h-3" aria-hidden="true" />
                  </span>
                </button>

                {scopeOpen && (
                  <div className="absolute right-0 bottom-7 z-30 w-48 rounded-[8px] border border-[#E2E8F0] bg-white shadow-xl p-1 text-left">
                    {SCOPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.scope}
                        type="button"
                        onClick={() => {
                          setRemoveScope(opt.scope);
                          setScopeOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 text-[12px] rounded-[6px] cursor-pointer text-left ${
                          removeScope === opt.scope
                            ? 'bg-[#EFF6FF] text-[#3B76F6] font-semibold'
                            : 'text-[#1E293B] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={activeScopeStat.selectedFiles === 0}
              onClick={() => onRequestBatchDelete(removeScope)}
              className={`w-[126px] h-[38px] rounded-[8px] text-[13px] font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors ${
                activeScopeStat.selectedFiles > 0
                  ? 'bg-[#3B76F6] hover:bg-[#2563EB] cursor-pointer'
                  : 'bg-[#BDD2FD] cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      </div>

      <ResultsLightbox member={lightboxMember} onClose={() => setLightboxMember(null)} />
    </div>
  );
}
