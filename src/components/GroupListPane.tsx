import {
  ArrowUpDown,
  ChevronDown,
  Image as ImageIcon,
  Link2,
  Search,
  X,
} from 'lucide-react';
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
import { SURFACE_CARD } from '../theme/tokens';
import { AlertCallout, Button, SafeImage, SegmentedTabs } from './common';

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

const FILTER_TABS: { id: GroupFilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'exact', label: 'Exact' },
  { id: 'similar', label: 'Similar' },
  { id: 'warnings', label: 'Alerts' },
];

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
  return (
    <section className={`flex-1 min-w-[380px] flex flex-col overflow-hidden ${SURFACE_CARD}`}>
      <div className="p-4 border-b border-[#E6E8EE] flex flex-col gap-3 bg-white">
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <SegmentedTabs
            items={FILTER_TABS}
            value={filterTab}
            onChange={onFilterTabChange}
          />

          <div className="relative inline-flex items-center shrink-0">
            <ArrowUpDown
              className="w-3.5 h-3.5 text-[#667085] absolute left-2.5 pointer-events-none"
              aria-hidden="true"
            />
            <select
              id="sort-groups"
              aria-label="Sort duplicate groups"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="appearance-none h-8 pl-8 pr-7 text-xs font-medium text-[#0B0F19] bg-white border border-[#E6E8EE] hover:border-[#D1D5DF] rounded-[9px] shadow-[0_1px_2px_rgba(11,15,25,0.04)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <option value="reclaimable">Sort: Space</option>
              <option value="similarity">Sort: Match %</option>
              <option value="count">Sort: Copies</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#667085] absolute right-2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search
              className="w-3.5 h-3.5 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search files or folders..."
              className="w-full h-8 pl-8 pr-7 text-xs bg-[#F8F9FB] border border-[#E6E8EE] rounded-[9px] text-[#0B0F19] placeholder:text-[#667085] focus:bg-white focus:border-[#2563EB] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#0B0F19] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => onApplyAutoSelect('keep_highest_resolution')}
          >
            Keep Best
          </Button>

          <div className="relative inline-flex items-center shrink-0">
            <select
              aria-label="More auto-select rules"
              defaultValue=""
              onChange={(e) => {
                const val = e.target.value as AutoSelectRule | '';
                if (val) {
                  onApplyAutoSelect(val);
                  e.target.value = '';
                }
              }}
              className="appearance-none h-8 pl-2.5 pr-6 text-xs font-medium text-[#475467] bg-white border border-[#E6E8EE] hover:border-[#D1D5DF] hover:text-[#0B0F19] rounded-[9px] shadow-[0_1px_2px_rgba(11,15,25,0.04)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <option value="" disabled>
                Rules
              </option>
              <option value="keep_highest_resolution">Keep Highest Resolution</option>
              <option value="keep_oldest">Keep Oldest Modified</option>
              <option value="keep_newest">Keep Newest Modified</option>
              <option value="keep_largest_file">Keep Largest Size</option>
              <option value="clear_all">Clear All</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#667085] absolute right-2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Single-elevation flush list separated by hairlines */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#E6E8EE]">
        {groups.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-6">
            <ImageIcon className="w-8 h-8 text-[#98A2B3] mb-2" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#0B0F19]">
              No matches found
            </p>
            <p className="text-xs text-[#667085] mt-1">
              Drop folders anywhere to add &amp; scan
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
                className={`transition-colors cursor-pointer ${
                  isSelectedGroup ? 'bg-[#EFF6FF]/45' : 'bg-white hover:bg-[#F8F9FB]'
                }`}
              >
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0B0F19] truncate">
                      {group.title}
                    </div>
                    <div className="text-xs text-[#475467] tabular-nums flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span
                        className={
                          group.kind === 'exact'
                            ? 'font-semibold text-[#2563EB]'
                            : 'font-medium text-[#475467]'
                        }
                      >
                        {group.kind === 'exact' ? 'Exact' : 'Similar'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{group.similarityPct}%</span>
                      <span aria-hidden="true">·</span>
                      <span>{group.members.length} copies</span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-semibold text-[#2563EB] tabular-nums">
                      {formatBytes(reclaimBytes)}
                    </div>
                  </div>
                </div>

                {(allSelectedWarning || hasNetworkWarning) && (
                  <div className="mx-4 mb-2.5">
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
                  </div>
                )}

                <div className="px-3 pb-2.5 flex flex-col gap-1">
                  {group.members.map((member) => {
                    const isFocusedMember =
                      isSelectedGroup && activeMemberId === member.id;

                    return (
                      <div
                        key={member.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGroup(group.id, member.id);
                        }}
                        className={`flex items-center gap-3 px-2.5 py-2 rounded-[9px] transition-colors ${
                          isFocusedMember
                            ? 'bg-white shadow-[0_1px_2px_rgba(11,15,25,0.06)] ring-1 ring-[#2563EB]/30'
                            : 'hover:bg-[#EEF0F4]/60'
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
                          className="h-4 w-4 rounded border-[#D1D5DF] accent-[#DC2626] cursor-pointer shrink-0"
                        />

                        <div className="w-11 h-9 rounded-[7px] overflow-hidden bg-[#F8F9FB] shrink-0">
                          <SafeImage
                            src={member.imageUrl}
                            alt={member.fileName}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#0B0F19] truncate">
                              {member.fileName}
                            </span>
                            <span
                              className={`text-[11px] font-semibold shrink-0 ${
                                member.selectedForRemoval
                                  ? 'text-[#DC2626]'
                                  : 'text-[#15803D]'
                              }`}
                            >
                              {member.selectedForRemoval ? 'Remove' : 'Keep'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#667085] font-mono truncate">
                            {member.directory}
                          </div>
                          <div className="text-[11px] text-[#475467] tabular-nums flex items-center gap-1.5 flex-wrap mt-0.5">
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
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-[#2563EB]">
                                  <Link2 className="w-3 h-3" aria-hidden="true" />
                                  Shared
                                </span>
                              </>
                            )}
                            {member.recycleSupport !== 'supported' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#B45309] font-medium">
                                  No Bin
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
