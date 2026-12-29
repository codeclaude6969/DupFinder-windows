import { RiArrowDownSLine as ChevronDown, RiEqualizerLine as SlidersHorizontal, RiCloseLine as X } from '@remixicon/react';
import { useEffect, useRef, useState } from 'react';
import { POPOVER_SURFACE, SURFACE_CARD } from '../../theme/tokens';
import { AutoSelectRule, DuplicateGroup, SortOption } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { Button, Checkbox, SafeImage } from '../common';

interface ResultsSidebarProps {
  groups: DuplicateGroup[];
  activeGroupId: string | null;
  sortBy: SortOption;
  batchSelectedIds: Set<string>;
  onSortChange: (sort: SortOption) => void;
  onApplyAutoSelect: (rule: AutoSelectRule) => void;
  onSelectGroup: (groupId: string) => void;
  onToggleBatchGroup: (groupId: string) => void;
  onToggleAllVisibleBatch: (selectAll: boolean) => void;
  onDismissGroup: (groupId: string) => void;
  onBack: () => void;
}

const AUTO_RULES: { rule: AutoSelectRule; label: string; danger?: boolean }[] = [
  { rule: 'keep_highest_resolution', label: 'Keep highest resolution' },
  { rule: 'keep_oldest', label: 'Keep oldest file' },
  { rule: 'keep_newest', label: 'Keep newest file' },
  { rule: 'keep_largest_file', label: 'Keep largest file' },
  { rule: 'clear_all', label: 'Deselect all', danger: true },
];

export function ResultsSidebar({
  groups,
  activeGroupId,
  sortBy,
  batchSelectedIds,
  onSortChange,
  onApplyAutoSelect,
  onSelectGroup,
  onToggleBatchGroup,
  onToggleAllVisibleBatch,
  onDismissGroup,
  onBack,
}: ResultsSidebarProps) {
  const [autoOpen, setAutoOpen] = useState(false);
  const autoMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (autoMenuRef.current && !autoMenuRef.current.contains(e.target as Node)) {
        setAutoOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const totalImages = groups.reduce((acc, g) => acc + g.members.length, 0);
  const totalBytes = groups.reduce(
    (acc, g) => acc + g.members.reduce((sum, m) => sum + m.sizeBytes, 0),
    0
  );
  const allVisibleChecked = groups.length > 0 && groups.every((g) => batchSelectedIds.has(g.id));

  return (
    <aside className="w-[216px] shrink-0 flex flex-col gap-2.5">
      <div className={`flex-1 min-h-0 ${SURFACE_CARD} flex flex-col overflow-hidden`}>
        <div className="h-[34px] grid grid-cols-2 border-b border-[var(--cf-hairline)] shrink-0">
          <button
            type="button"
            onClick={() => onSortChange('reclaimable')}
            className={`text-[12px] cursor-pointer border-b-2 transition-colors ${
              sortBy === 'reclaimable'
                ? 'border-[var(--cf-accent)] text-[var(--cf-accent)] font-semibold'
                : 'border-transparent text-[var(--cf-text-muted)] font-medium hover:text-[var(--cf-text-strong)]'
            }`}
          >
            Size
          </button>
          <button
            type="button"
            onClick={() => onSortChange('count')}
            className={`text-[12px] cursor-pointer border-b-2 transition-colors ${
              sortBy === 'count'
                ? 'border-[var(--cf-accent)] text-[var(--cf-accent)] font-semibold'
                : 'border-transparent text-[var(--cf-text-muted)] font-medium hover:text-[var(--cf-text-strong)]'
            }`}
          >
            Quantity
          </button>
        </div>

        <div className="p-2.5 space-y-2 border-b border-[var(--cf-hairline)] shrink-0">
          <div className="relative" ref={autoMenuRef}>
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              active={autoOpen}
              onClick={() => setAutoOpen((v) => !v)}
              icon={<SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cf-text-muted)]" aria-hidden="true" />}
              trailingIcon={<ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Auto select
            </Button>

            {autoOpen && (
              <div className={`absolute left-0 right-0 mt-1 z-30 ${POPOVER_SURFACE} p-1`}>
                {AUTO_RULES.map((opt) => (
                  <button
                    key={opt.rule}
                    type="button"
                    onClick={() => {
                      onApplyAutoSelect(opt.rule);
                      setAutoOpen(false);
                    }}
                    className={`w-full h-7 px-2.5 text-left text-[12px] rounded-[var(--cf-radius-xs)] cursor-pointer transition-colors ${
                      opt.danger
                        ? 'text-[var(--cf-danger)] hover:bg-[var(--cf-danger)] hover:text-white'
                        : 'text-[var(--cf-modal-text)] hover:bg-[var(--cf-accent)] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            onClick={() => onToggleAllVisibleBatch(!allVisibleChecked)}
            className="flex items-center justify-between px-0.5 text-[11px] text-[var(--cf-text-muted)] cursor-pointer select-none"
          >
            <span className="inline-flex items-center gap-1.5">
              <Checkbox
                checked={allVisibleChecked}
                onChange={(checked) => onToggleAllVisibleBatch(checked)}
                ariaLabel="Select all groups"
              />
              <span>Select all</span>
            </span>
            {batchSelectedIds.size > 0 && (
              <span className="font-semibold text-[var(--cf-accent)] tabular-nums">
                {batchSelectedIds.size} checked
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5">
          {groups.map((group, idx) => {
            const isActive = activeGroupId === group.id;
            const isBatchChecked = batchSelectedIds.has(group.id);
            const selectedInGroup = group.members.filter((m) => m.selectedForRemoval).length;
            const groupBytes = group.members.reduce((sum, m) => sum + m.sizeBytes, 0);
            const cover = group.members[0];

            return (
              <div
                key={group.id}
                onClick={() => onSelectGroup(group.id)}
                className={`h-[52px] px-2 rounded-[var(--cf-radius-btn)] flex items-center gap-2.5 cursor-pointer group border-0 transition-colors ${
                  isActive
                    ? 'bg-[var(--cf-selected)]'
                    : 'bg-transparent hover:bg-[var(--cf-hover)]'
                }`}
              >
                <div className="relative w-10 h-10 rounded-[6px] overflow-hidden bg-[var(--cf-tile)] shrink-0">
                  {cover && (
                    <SafeImage
                      src={cover.imageUrl}
                      alt={group.title}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span
                    className={`absolute top-1 left-1 transition-opacity ${
                      isBatchChecked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <Checkbox
                      checked={isBatchChecked}
                      danger
                      onChange={() => onToggleBatchGroup(group.id)}
                      ariaLabel={`Include Group ${idx + 1} in batch delete`}
                    />
                  </span>
                </div>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="text-[12px] font-semibold text-[var(--cf-text-strong)] truncate">
                    Group {idx + 1}
                  </div>
                  <div
                    className={`text-[11px] tabular-nums mt-0.5 truncate ${
                      selectedInGroup > 0 ? 'text-[var(--cf-accent)]' : 'text-[var(--cf-text-muted)]'
                    }`}
                  >
                    {selectedInGroup}/{group.members.length} · {formatBytes(groupBytes)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismissGroup(group.id);
                  }}
                  title="Remove group (keep files safe)"
                  aria-label={`Remove Group ${idx + 1} from list (keep files safe)`}
                  className="w-[22px] h-[22px] shrink-0 rounded-[var(--cf-radius-xs)] flex items-center justify-center text-[var(--cf-text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[var(--cf-danger-soft)] hover:text-[var(--cf-danger)] transition-all cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-3 py-2 border-t border-[var(--cf-hairline)] text-[11px] text-[var(--cf-text-muted)] text-center tabular-nums shrink-0 truncate">
          {groups.length} grp · {totalImages} img · {formatBytes(totalBytes)}
        </div>
      </div>

      <div className="flex items-center">
        <Button variant="secondary" size="sm" onClick={onBack}>
          Back
        </Button>
      </div>
    </aside>
  );
}
