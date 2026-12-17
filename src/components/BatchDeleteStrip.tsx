import { Trash2 } from 'lucide-react';
import { SURFACE_CARD } from '../theme/tokens';
import { GroupFilterTab } from '../types/simulator';
import { formatBytes } from '../utils/format';
import { Button } from './common';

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
    { scope: 'all', title: 'All', stat: allStat, filterTab: 'all' },
    { scope: 'exact', title: 'Duplicates', stat: exactStat, filterTab: 'exact' },
    { scope: 'similar', title: 'Similar', stat: similarStat, filterTab: 'similar' },
    { scope: 'checked', title: 'Selected', stat: checkedStat, isCheckedCard: true },
  ];

  return (
    <div className="px-4 pt-3 shrink-0">
      <div
        className={`${SURFACE_CARD} grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--cf-hairline)] overflow-hidden`}
      >
        {cards.map((card) => {
          const isActive = card.filterTab !== undefined && activeFilter === card.filterTab;
          const canDelete = card.stat.selectedFiles > 0;
          const highlightChecked = Boolean(card.isCheckedCard && card.stat.groups > 0);

          return (
            <div
              key={card.scope}
              className={`relative h-[48px] px-3 flex items-center justify-between gap-2 transition-colors ${
                isActive
                  ? 'bg-[var(--cf-rail)]'
                  : 'bg-[var(--cf-surface)] hover:bg-[var(--cf-hover)]'
              }`}
            >
              {isActive && (
                <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[var(--cf-accent)]" />
              )}

              <button
                type="button"
                onClick={() => onSelectFilter(card.filterTab ?? 'all')}
                className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--cf-accent)] rounded"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-[12px] font-semibold truncate ${
                      isActive
                        ? 'text-[var(--cf-accent)]'
                        : highlightChecked
                          ? 'text-[var(--cf-danger)]'
                          : 'text-[var(--cf-text-strong)]'
                    }`}
                  >
                    {card.title}
                  </span>
                  <span className="text-[11px] text-[var(--cf-text-muted)] tabular-nums shrink-0">
                    · {card.stat.groups} grp
                  </span>
                </div>
                <div className="text-[11px] text-[var(--cf-text-muted)] truncate tabular-nums">
                  {card.stat.selectedFiles} files · {formatBytes(card.stat.reclaimableBytes)}
                </div>
              </button>

              <Button
                variant="soft-danger"
                size="xs"
                disabled={!canDelete}
                onClick={() => onRequestBatchDelete(card.scope)}
                icon={<Trash2 className="w-3 h-3" aria-hidden="true" />}
              >
                Delete
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
