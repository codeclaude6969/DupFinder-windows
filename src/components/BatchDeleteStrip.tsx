import { GroupFilterTab } from '../types/simulator';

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
    { id: 'checked', title: 'Selected', count: checkedStat.groups },
  ];

  return (
    <div className="h-[30px] p-[2px] rounded-[9px] bg-[var(--cf-res-fill)] inline-flex items-center gap-[2px] shrink-0">
      {tabs.map((tab) => {
        const isActive = tab.filterTab !== undefined && activeFilter === tab.filterTab;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectFilter(tab.filterTab ?? 'all')}
            className={`h-[26px] px-2.5 rounded-[7px] text-[13px] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[var(--cf-res-surface)] text-[var(--cf-res-text)] font-medium shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
                : 'bg-transparent text-[var(--cf-res-text-muted)] font-normal hover:bg-[var(--cf-res-fill)]'
            }`}
          >
            <span>{tab.title}</span>
            <span className="text-[12px] text-[var(--cf-res-text-muted)] tabular-nums">
              {tab.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
