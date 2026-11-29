import { AlertTriangle, Image as ImageIcon, Link2, Search } from 'lucide-react';
import { useState } from 'react';
import {
  AutoSelectRule,
  DuplicateGroup,
  GroupFilterTab,
  SortOption,
} from '../types/simulator';
import {
  formatBytes,
  getGroupReclaimableBytes,
  hasAllMembersSelected,
} from '../utils/format';

interface GroupListPaneProps {
  groups: DuplicateGroup[];
  activeGroupId: string | null;
  activeMemberId: string | null;
  filterTab: GroupFilterTab;
  sortBy: SortOption;
  searchQuery: string;
  onFilterTabChange: (tab: GroupFilterTab) => void;
  onSortChange: (sort: SortOption) => void;
  onSearchChange: (q: string) => void;
  onSelectGroup: (groupId: string, candidateMemberId?: string) => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
  onApplyAutoSelect: (rule: AutoSelectRule) => void;
}

export function GroupListPane({
  groups,
  activeGroupId,
  activeMemberId,
  filterTab,
  sortBy,
  searchQuery,
  onFilterTabChange,
  onSortChange,
  onSearchChange,
  onSelectGroup,
  onToggleMemberSelection,
  onApplyAutoSelect,
}: GroupListPaneProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filterButtons: { id: GroupFilterTab; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'exact', label: 'Exact' },
    { id: 'similar', label: 'Similar' },
    { id: 'warnings', label: 'Warnings' },
  ];

  return (
    <section className="flex-1 min-w-[380px] bg-white border border-[#E2E6EC] rounded-xl flex flex-col overflow-hidden">
      {/* Toolbar Header */}
      <div className="p-4 border-b border-[#E2E6EC] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-[#F0F2F5] rounded-lg">
            {filterButtons.map((btn) => {
              const active = filterTab === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onFilterTabChange(btn.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-groups" className="text-xs text-[#6B7280] whitespace-nowrap">
              Sort
            </label>
            <select
              id="sort-groups"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="text-xs font-medium text-[#111827] bg-[#F6F7F9] border border-[#E2E6EC] rounded-md px-2.5 py-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0F6CBD]"
            >
              <option value="reclaimable">Reclaimable Space</option>
              <option value="similarity">Similarity %</option>
              <option value="count">File Count</option>
            </select>
          </div>
        </div>

        {/* Search + Auto-Select Row */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[180px]">
            <Search
              className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter by filename or folder path..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F6F7F9] border border-[#E2E6EC] rounded-md text-[#111827] placeholder:text-[#6B7280] focus:bg-white focus:border-[#0F6CBD] focus:outline-none"
            />
          </div>

          <select
            aria-label="Apply auto-select rule"
            defaultValue=""
            onChange={(e) => {
              const val = e.target.value as AutoSelectRule | '';
              if (val) {
                onApplyAutoSelect(val);
                e.target.value = '';
              }
            }}
            className="text-xs font-medium text-[#0F6CBD] bg-[#EAF3FC] border border-[#0F6CBD]/25 rounded-md px-2.5 py-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0F6CBD]"
          >
            <option value="" disabled>
              Auto-Select Rule...
            </option>
            <option value="keep_highest_resolution">Keep Highest Resolution</option>
            <option value="keep_oldest">Keep Oldest Modified</option>
            <option value="keep_newest">Keep Newest Modified</option>
            <option value="keep_largest_file">Keep Largest File Size</option>
            <option value="clear_all">Clear All Selections</option>
          </select>
        </div>
      </div>

      {/* Group List */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
        {groups.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-6">
            <ImageIcon className="w-8 h-8 text-[#9CA3AF] mb-2" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#111827]">
              No matching image groups
            </p>
            <p className="text-xs text-[#6B7280] mt-1 max-w-xs">
              Adjust your similarity threshold slider, enable a detection mode, or clear your search filter.
            </p>
          </div>
        ) : (
          groups.map((group) => {
            const isSelectedGroup = group.id === activeGroupId;
            const reclaimBytes = getGroupReclaimableBytes(group);
            const allSelectedWarning = hasAllMembersSelected(group);
            const hasNetworkWarning = group.members.some(
              (m) => m.selectedForRemoval && m.recycleSupport !== 'supported'
            );

            return (
              <div
                key={group.id}
                onClick={() => onSelectGroup(group.id)}
                className={`rounded-xl border transition-colors cursor-pointer ${
                  isSelectedGroup
                    ? 'border-[#0F6CBD] bg-[#EAF3FC]/35'
                    : 'border-[#E2E6EC] bg-white hover:bg-[#F9FAFB]'
                }`}
              >
                {/* Group Header */}
                <div className="px-3.5 py-2.5 border-b border-[#E2E6EC]/80 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#111827] truncate">
                      {group.title}
                    </div>
                    <div className="text-xs text-[#4B5563] tabular-nums flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span
                        className={
                          group.kind === 'exact'
                            ? 'font-medium text-[#0F6CBD]'
                            : 'font-medium text-[#4B5563]'
                        }
                      >
                        {group.kind === 'exact'
                          ? 'Exact BLAKE3 match'
                          : 'Perceptual dHash'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{group.similarityPct}% similarity</span>
                      <span aria-hidden="true">·</span>
                      <span>{group.members.length} files</span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-semibold text-[#0F6CBD] tabular-nums">
                      {formatBytes(reclaimBytes)}
                    </div>
                    <div className="text-[11px] text-[#6B7280]">reclaimable</div>
                  </div>
                </div>

                {/* Inline Safety Warnings (Explicit Text Labels) */}
                {(allSelectedWarning || hasNetworkWarning) && (
                  <div className="mx-3 mt-2.5 px-2.5 py-2 rounded-lg bg-[#FFFBEB] border border-[#D97706]/40 flex items-start gap-2 text-xs text-[#92400E]">
                    <AlertTriangle
                      className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="leading-snug">
                      {allSelectedWarning && (
                        <div>
                          Every file in this group is marked for removal. Keep at least one copy or confirm explicit override before cleanup.
                        </div>
                      )}
                      {hasNetworkWarning && (
                        <div>
                          Network share item selected: Windows Recycle Bin is unavailable on UNC paths.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Member Rows */}
                <div className="p-2 flex flex-col gap-1">
                  {group.members.map((member) => {
                    const isFocusedMember =
                      isSelectedGroup && activeMemberId === member.id;
                    const imgFailed = failedImages[member.id];

                    return (
                      <div
                        key={member.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGroup(group.id, member.id);
                        }}
                        className={`flex items-center gap-3 px-2.5 py-2 rounded-lg transition-colors ${
                          isFocusedMember
                            ? 'bg-white border border-[#0F6CBD]/40'
                            : 'border border-transparent hover:bg-[#F0F2F5]/75'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={member.selectedForRemoval}
                          aria-label={`Select ${member.fileName} for removal`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() =>
                            onToggleMemberSelection(group.id, member.id)
                          }
                          className="h-4 w-4 rounded border-[#CBD5E1] accent-[#DC2626] cursor-pointer shrink-0"
                        />

                        {/* Crisp Thumbnail with Fallback */}
                        <div className="w-11 h-9 rounded-md overflow-hidden bg-[#F0F2F5] border border-[#E2E6EC] shrink-0 flex items-center justify-center">
                          {imgFailed ? (
                            <ImageIcon
                              className="w-4 h-4 text-[#9CA3AF]"
                              aria-hidden="true"
                            />
                          ) : (
                            <img
                              src={member.imageUrl}
                              alt={member.fileName}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedImages((prev) => ({
                                  ...prev,
                                  [member.id]: true,
                                }))
                              }
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#111827] truncate">
                              {member.fileName}
                            </span>
                            <span
                              className={`text-[11px] font-medium shrink-0 ${
                                member.selectedForRemoval
                                  ? 'text-[#DC2626]'
                                  : 'text-[#16A34A]'
                              }`}
                            >
                              {member.selectedForRemoval ? 'Remove' : 'Keep'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#6B7280] font-mono truncate">
                            {member.directory}
                          </div>
                          <div className="text-[11px] text-[#4B5563] tabular-nums flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span>
                              {member.width}×{member.height}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {member.isHardLinkSibling
                                ? '0 B extra (hard link)'
                                : formatBytes(member.sizeBytes)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{member.modifiedIso}</span>
                            {member.isHardLinkSibling && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-[#0F6CBD]">
                                  <Link2 className="w-3 h-3" aria-hidden="true" />
                                  NTFS hard link
                                </span>
                              </>
                            )}
                            {member.recycleSupport !== 'supported' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#D97706] font-medium">
                                  No Recycle Bin
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
