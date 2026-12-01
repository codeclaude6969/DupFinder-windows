import {
  ArrowUpDown,
  ChevronDown,
  Image as ImageIcon,
  Search,
  X,
} from 'lucide-react';
import {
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
import { SafeImage, SegmentedTabs } from './common';

interface GroupListPaneProps {
  groups: DuplicateGroup[];
  activeGroupId: string | null;
  filterTab: GroupFilterTab;
  sortBy: SortOption;
  searchQuery: string;
  onFilterTabChange: (tab: GroupFilterTab) => void;
  onSortChange: (sort: SortOption) => void;
  onSearchChange: (q: string) => void;
  onSelectGroup: (groupId: string) => void;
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
  filterTab,
  sortBy,
  searchQuery,
  onFilterTabChange,
  onSortChange,
  onSearchChange,
  onSelectGroup,
}: GroupListPaneProps) {
  return (
    <aside className={`w-[304px] xl:w-[324px] shrink-0 flex flex-col overflow-hidden ${SURFACE_CARD}`}>
      <div className="p-4 border-b border-[#E6E8EE] flex flex-col gap-3 bg-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[14px] font-bold text-[#0B0F19]">Groups</h2>
            <span className="text-[12px] font-medium text-[#667085] tabular-nums">
              {groups.length} found
            </span>
          </div>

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
              className="appearance-none h-8 pl-7 pr-6 text-[12px] font-medium text-[#0B0F19] bg-[#F8F9FB] border border-[#E6E8EE] hover:border-[#D1D5DF] rounded-[8px] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <option value="reclaimable">Space</option>
              <option value="similarity">Match %</option>
              <option value="count">Copies</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#667085] absolute right-2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>

        <SegmentedTabs
          items={FILTER_TABS}
          value={filterTab}
          onChange={onFilterTabChange}
          fullWidth
        />

        <div className="relative">
          <Search
            className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search filename or path..."
            className="w-full h-9 pl-9 pr-8 text-[13px] bg-[#F8F9FB] border border-[#E6E8EE] rounded-[8px] text-[#0B0F19] placeholder:text-[#667085] focus:bg-white focus:border-[#2563EB] focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#0B0F19] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Edge-to-edge Left Group Queue with Visual Thumbnails */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#E6E8EE]">
        {groups.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-5">
            <ImageIcon className="w-9 h-9 text-[#98A2B3] mb-2.5" aria-hidden="true" />
            <p className="text-[14px] font-semibold text-[#0B0F19]">
              No matches found
            </p>
            <p className="text-[12px] text-[#667085] mt-1">
              Drop folders anywhere to add &amp; scan
            </p>
          </div>
        ) : (
          groups.map((group) => {
            const isSelected = group.id === activeGroupId;
            const reclaimBytes = getGroupReclaimableBytes(group);
            const coverMember = group.members[0];
            const hasWarning =
              hasAllMembersSelected(group) ||
              group.members.some(
                (m) => m.selectedForRemoval && m.recycleSupport !== 'supported'
              );

            return (
              <button
                key={group.id}
                type="button"
                onClick={() => onSelectGroup(group.id)}
                className={`relative w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#EFF6FF]'
                    : 'bg-white hover:bg-[#F8F9FB]'
                }`}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#2563EB]"
                  />
                )}

                <div className="w-11 h-11 rounded-[8px] bg-[#F8F9FB] overflow-hidden shrink-0">
                  {coverMember ? (
                    <SafeImage
                      src={coverMember.imageUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#0B0F19] truncate">
                      {group.title}
                    </span>
                    <span
                      className={`text-[12px] font-mono font-bold tabular-nums shrink-0 ${
                        isSelected ? 'text-[#2563EB]' : 'text-[#475467]'
                      }`}
                    >
                      {formatBytes(reclaimBytes)}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-[#667085] tabular-nums">
                    <span className="truncate">
                      <span
                        className={
                          group.kind === 'exact'
                            ? 'font-semibold text-[#2563EB]'
                            : 'font-medium text-[#475467]'
                        }
                      >
                        {group.kind === 'exact' ? 'Exact' : 'Hybrid AI'}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{group.similarityPct}%</span>
                      <span aria-hidden="true"> · </span>
                      <span>{group.members.length} copies</span>
                    </span>

                    {hasWarning && (
                      <span className="text-[11px] font-bold text-[#B45309] shrink-0">
                        Alert
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
