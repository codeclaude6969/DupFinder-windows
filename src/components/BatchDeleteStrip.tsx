import { GroupFilterTab } from '../types/simulator';
import { formatBytes } from '../utils/format';

export type BatchRecycleScope = 'all' | 'exact' | 'similar' | 'checked';

export interface SectionBatchStat {
  groups: number;
  selectedFiles: number;
  reclaimableBytes: number;
}

interface BatchDeleteStripProps {
  allStat: SectionBatchStat;
  exactStat: SectionBatchStat;
  similarStat: SectionBatchStat;
  checkedStat: SectionBatchStat;
  activeFilter: GroupFilterTab;
  onSelectFilter: (tab: GroupFilterTab) => void;
  onRequestBatchDelete: (scope: BatchRecycleScope) => void;
}

interface FilterTabSpec {
  id: string;
  title: string;
  count: number;
  filterTab?: GroupFilterTab;
  dangerTint?: boolean;
}

export function BatchDeleteStrip({
  allStat,
  exactStat,
  similarStat,
  checkedStat,
  activeFilter,
  onSelectFilter,
}: BatchDeleteStripProps) {
  const tabs: FilterTabSpec[] = [
    { id: 'all', title: 'All', count: allStat.groups, filterTab: 'all' },
    { id: 'exact', title: 'Duplicates', count: exactStat.groups, filterTab: 'exact' },
    { id: 'similar', title: 'Similar', count: similarStat.groups, filterTab: 'similar' },
    { id: 'checked', title: 'Selected', count: checkedStat.groups, dangerTint: true },
  ];

  return (
    <div className="px-4 pt-2.5 shrink-0 flex items-center justify-between gap-4">
      <div className="h-[var(--cf-seg-bar-h)] p-[3px] rounded-[var(--cf-radius-btn)] bg-[var(--cf-ctrl-fill)] border-0 shadow-none inline-flex items-center gap-[2px]">
        {tabs.map((tab) => {
          const isActive = tab.filterTab !== undefined && activeFilter === tab.filterTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectFilter(tab.filterTab ?? 'all')}
              className={`h-[var(--cf-seg-item-h)] px-2.5 rounded-[5px] border-0 shadow-none text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-100 ${
                isActive
                  ? 'bg-[var(--cf-surface)] text-[var(--cf-text-strong)] font-semibold'
                  : 'bg-transparent text-[var(--cf-text-muted)] font-medium hover:bg-[var(--cf-ctrl-fill-hover)]'
              }`}
            >
              <span>{tab.title}</span>
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  tab.dangerTint && tab.count > 0
                    ? 'text-[var(--cf-danger)]'
                    : isActive
                      ? 'text-[var(--cf-accent)]'
                      : 'text-[var(--cf-text-muted)]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="text-[12px] text-[var(--cf-text-muted)] tabular-nums whitespace-nowrap">
        <span
          className={`font-semibold ${
            allStat.selectedFiles > 0 ? 'text-[var(--cf-text-strong)]' : 'text-[var(--cf-text-muted)]'
          }`}
        >
          {allStat.selectedFiles} marked
        </span>
        <span className="mx-1.5">·</span>
        <span>{formatBytes(allStat.reclaimableBytes)} reclaimable</span>
      </div>
    </div>
  );
}
