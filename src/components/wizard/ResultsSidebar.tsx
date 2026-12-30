import { RiArrowDownSLine as ChevronDown, RiCloseLine as X } from '@remixicon/react';
import { useEffect, useRef, useState } from 'react';
import { POPOVER_SURFACE } from '../../theme/tokens';
import { AutoSelectRule, DuplicateGroup, SortOption } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { Checkbox, SafeImage } from '../common';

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
  { rule: 'keep_highest_resolution', label: 'Keep best quality' },
  { rule: 'keep_oldest', label: 'Keep oldest' },
  { rule: 'keep_newest', label: 'Keep newest' },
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
  onDismissGroup,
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

  return (
    <aside className="w-[240px] shrink-0 bg-[var(--cf-res-sidebar)] border-r border-[var(--cf-res-line)] py-4 px-[10px] flex flex-col gap-3">
      <div className="px-2 py-1 text-[17px] font-bold text-[var(--cf-res-text)] leading-none">
        Prism
      </div>

      <div className="h-[30px] p-[2px] rounded-[9px] bg-[var(--cf-res-fill)] grid grid-cols-2 gap-[2px] shrink-0">
        <button
          type="button"
          onClick={() => onSortChange('reclaimable')}
          className={`h-[26px] rounded-[7px] text-[13px] cursor-pointer transition-colors ${
            sortBy === 'reclaimable'
              ? 'bg-[var(--cf-res-surface)] text-[var(--cf-res-text)] font-medium shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
              : 'bg-transparent text-[var(--cf-res-text-muted)] font-normal hover:bg-[var(--cf-res-fill)]'
          }`}
        >
          By size
        </button>
        <button
          type="button"
          onClick={() => onSortChange('count')}
          className={`h-[26px] rounded-[7px] text-[13px] cursor-pointer transition-colors ${
            sortBy === 'count'
              ? 'bg-[var(--cf-res-surface)] text-[var(--cf-res-text)] font-medium shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
              : 'bg-transparent text-[var(--cf-res-text-muted)] font-normal hover:bg-[var(--cf-res-fill)]'
          }`}
        >
          By quantity
        </button>
      </div>

      <div className="relative shrink-0" ref={autoMenuRef}>
        <button
          type="button"
          onClick={() => setAutoOpen((v) => !v)}
          className="w-full h-[30px] px-3 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[13px] font-medium text-[var(--cf-res-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <span>Auto select</span>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--cf-res-text-muted)]" aria-hidden="true" />
        </button>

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
                    ? 'text-[var(--cf-res-remove)] hover:bg-[var(--cf-res-remove)] hover:text-white'
                    : 'text-[var(--cf-res-text)] hover:bg-[var(--cf-res-accent)] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-[2px]">
        {groups.map((group, idx) => {
          const isActive = activeGroupId === group.id;
          const isBatchChecked = batchSelectedIds.has(group.id);
          const groupBytes = group.members.reduce((sum, m) => sum + m.sizeBytes, 0);
          const cover = group.members[0];

          return (
            <div
              key={group.id}
              onClick={() => onSelectGroup(group.id)}
              className={`px-2 py-[6px] rounded-[10px] flex items-center gap-[10px] cursor-pointer group transition-colors ${
                isActive
                  ? 'bg-[var(--cf-res-accent)] text-white'
                  : 'bg-transparent hover:bg-[var(--cf-res-fill)] text-[var(--cf-res-text)]'
              }`}
            >
              <div className="relative w-[38px] h-[38px] rounded-[8px] overflow-hidden bg-[var(--cf-res-card)] shrink-0">
                {cover && (
                  <SafeImage
                    src={cover.imageUrl}
                    alt={group.title}
                    className="w-full h-full object-cover"
                  />
                )}
                <span
                  className={`absolute top-0.5 left-0.5 transition-opacity ${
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
                <div
                  className={`text-[13px] font-semibold truncate ${
                    isActive ? 'text-white' : 'text-[var(--cf-res-text)]'
                  }`}
                >
                  Group {idx + 1}
                </div>
                <div
                  className={`text-[11px] tabular-nums mt-0.5 truncate ${
                    isActive ? 'text-white/90' : 'text-[var(--cf-res-text-muted)]'
                  }`}
                >
                  {group.members.length} {group.members.length === 1 ? 'image' : 'images'} · {formatBytes(groupBytes)}
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismissGroup(group.id);
                }}
                title="Remove group (keep files safe)"
                aria-label={`Remove Group ${idx + 1} from list`}
                className={`w-[22px] h-[22px] shrink-0 rounded-[6px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all cursor-pointer ${
                  isActive
                    ? 'text-white hover:bg-white/20'
                    : 'text-[var(--cf-res-text-muted)] hover:bg-[var(--cf-res-card-remove)] hover:text-[var(--cf-res-remove)]'
                }`}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="text-[11px] text-[var(--cf-res-text-muted)] text-center tabular-nums shrink-0 truncate">
        {groups.length} groups · {totalImages} images · {formatBytes(totalBytes)}
      </div>
    </aside>
  );
}
