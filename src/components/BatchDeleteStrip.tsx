import { Trash2 } from 'lucide-react';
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

interface BatchCardSpec {
  scope: BatchRecycleScope;
  title: string;
  stat: SectionBatchStat;
  filterTab?: GroupFilterTab;
  actionLabel: string;
  isCheckedCard?: boolean;
}

export function BatchDeleteStrip({
  allStat,
  exactStat,
  similarStat,
  checkedStat,
  activeFilter,
  onSelectFilter,
  onRequestBatchDelete,
}: BatchDeleteStripProps) {
  const cards: BatchCardSpec[] = [
    {
      scope: 'all',
      title: 'All',
      stat: allStat,
      filterTab: 'all',
      actionLabel: 'Batch Delete',
    },
    {
      scope: 'exact',
      title: 'Duplicates',
      stat: exactStat,
      filterTab: 'exact',
      actionLabel: 'Batch Delete',
    },
    {
      scope: 'similar',
      title: 'Similar',
      stat: similarStat,
      filterTab: 'similar',
      actionLabel: 'Batch Delete',
    },
    {
      scope: 'checked',
      title: 'Selected',
      stat: checkedStat,
      actionLabel: 'Delete Checked',
      isCheckedCard: true,
    },
  ];

  return (
    <div className="px-4 py-2 bg-[#F8FAFC] border-b border-[#E6E8EE] grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
      {cards.map((card) => {
        const isActive = card.filterTab !== undefined && activeFilter === card.filterTab;
        const canDelete = card.stat.selectedFiles > 0;
        const highlightChecked = Boolean(card.isCheckedCard && card.stat.groups > 0);

        return (
          <div
            key={card.scope}
            className={`h-11 px-2.5 rounded-[10px] border flex items-center justify-between gap-2 transition-colors ${
              isActive
                ? 'bg-white border-[#2563EB] shadow-[0_1px_4px_rgba(37,99,235,0.12)]'
                : highlightChecked
                  ? 'bg-[#FEF2F2] border-[#FECACA]'
                  : 'bg-white/90 border-[#E6E8EE]'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectFilter(card.filterTab ?? 'all')}
              className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded"
            >
              <div
                className={`text-[12px] font-semibold truncate tabular-nums ${
                  isActive
                    ? 'text-[#2563EB]'
                    : highlightChecked
                      ? 'text-[#DC2626]'
                      : 'text-[#0B0F19]'
                }`}
              >
                {card.title} · {card.stat.groups} grp
              </div>
              <div className="text-[11px] text-[#667085] truncate tabular-nums">
                {card.stat.selectedFiles} files · {formatBytes(card.stat.reclaimableBytes)}
              </div>
            </button>

            <button
              type="button"
              disabled={!canDelete}
              onClick={() => onRequestBatchDelete(card.scope)}
              className={`h-8 px-2.5 rounded-[8px] text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                canDelete
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white cursor-pointer'
                  : 'bg-[#F1F5F9] text-[#94A3B8] border border-[#E2E8F0] cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>{card.actionLabel}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
