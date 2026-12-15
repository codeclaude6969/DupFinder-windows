import { ChevronDown, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AutoSelectRule, DuplicateGroup, SortOption } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { SafeImage } from '../common';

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
  onBack: () => void;
}

const AUTO_RULES: { rule: AutoSelectRule; label: string }[] = [
  { rule: 'keep_highest_resolution', label: 'Keep highest resolution' },
  { rule: 'keep_oldest', label: 'Keep oldest file' },
  { rule: 'keep_newest', label: 'Keep newest file' },
  { rule: 'keep_largest_file', label: 'Keep largest file' },
  { rule: 'clear_all', label: 'Deselect all' },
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
    <aside className="w-[218px] shrink-0 flex flex-col gap-3">
      <div className="flex-1 min-h-0 rounded-[12px] border border-[#E2E8F0] bg-white flex flex-col overflow-hidden">
        <div className="h-[42px] grid grid-cols-2 border-b border-[#E2E8F0] shrink-0">
          <button
            type="button"
            onClick={() => onSortChange('reclaimable')}
            className={`text-[13px] cursor-pointer border-b-2 transition-colors ${
              sortBy === 'reclaimable'
                ? 'border-[#3B76F6] text-[#1E293B] font-semibold'
                : 'border-transparent text-[#64748B] font-medium hover:text-[#1E293B]'
            }`}
          >
            Size
          </button>
          <button
            type="button"
            onClick={() => onSortChange('count')}
            className={`text-[13px] cursor-pointer border-b-2 transition-colors ${
              sortBy === 'count'
                ? 'border-[#3B76F6] text-[#1E293B] font-semibold'
                : 'border-transparent text-[#64748B] font-medium hover:text-[#1E293B]'
            }`}
          >
            Quantity
          </button>
        </div>

        <div className="p-2.5 space-y-2 border-b border-[#F1F5F9] shrink-0">
          <div className="relative" ref={autoMenuRef}>
            <button
              type="button"
              onClick={() => setAutoOpen((v) => !v)}
              className="w-full h-8 px-2.5 rounded-[7px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] flex items-center justify-between text-[12px] text-[#64748B] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#3B76F6]" aria-hidden="true" />
                <span>Auto select</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            {autoOpen && (
              <div className="absolute left-0 right-0 mt-1 z-30 rounded-[8px] border border-[#E2E8F0] bg-white shadow-lg p-1">
                {AUTO_RULES.map((opt) => (
                  <button
                    key={opt.rule}
                    type="button"
                    onClick={() => {
                      onApplyAutoSelect(opt.rule);
                      setAutoOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-[12px] text-[#1E293B] rounded-[6px] hover:bg-[#EFF6FF] hover:text-[#3B76F6] cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center justify-between px-1 text-[11px] text-[#64748B] cursor-pointer select-none">
            <span className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={allVisibleChecked}
                onChange={(e) => onToggleAllVisibleBatch(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-[#CBD5E1] accent-[#3B76F6] cursor-pointer"
              />
              <span>Select all groups</span>
            </span>
            {batchSelectedIds.size > 0 && (
              <span className="font-semibold text-[#DC2626] tabular-nums">
                {batchSelectedIds.size} chk
              </span>
            )}
          </label>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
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
                className={`h-[60px] px-2 rounded-[8px] flex items-center gap-2.5 cursor-pointer group border transition-colors ${
                  isActive
                    ? 'bg-[#E9F0FE] border-[#DCE7FB]'
                    : 'bg-white border-transparent hover:bg-[#F8FAFC]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isBatchChecked}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleBatchGroup(group.id)}
                  aria-label={`Include Group ${idx + 1} in batch delete`}
                  className={`w-3.5 h-3.5 rounded border-[#CBD5E1] accent-[#DC2626] cursor-pointer shrink-0 transition-opacity ${
                    isBatchChecked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                />
                <div className="w-[44px] h-[44px] rounded-[6px] overflow-hidden bg-[#EEF2F7] shrink-0">
                  {cover && (
                    <SafeImage
                      src={cover.imageUrl}
                      alt={group.title}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-bold text-[#0F172A] truncate">
                    Group {idx + 1}
                  </div>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    {selectedInGroup} | {group.members.length}
                  </div>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    {formatBytes(groupBytes)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-3 py-2.5 border-t border-[#E2E8F0] text-[12px] leading-relaxed shrink-0">
          <div className="tabular-nums text-[#334155]">
            <span className="font-semibold text-[#3B76F6]">{groups.length}</span> Group(s) in
            total.
          </div>
          <div className="tabular-nums text-[#334155]">
            <span className="font-semibold text-[#3B76F6]">{totalImages}</span> images/
            <span className="font-semibold text-[#3B76F6]">{formatBytes(totalBytes)}</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        className="w-[100px] h-[38px] rounded-[8px] border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[13px] font-medium text-[#1E293B] cursor-pointer shrink-0"
      >
        Back
      </button>
    </aside>
  );
}
