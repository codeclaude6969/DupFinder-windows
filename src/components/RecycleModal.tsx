import { Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes, hasAllMembersSelected } from '../utils/format';
import { AlertCallout, Button, IconButton } from './common';

interface RecycleModalProps {
  isOpen: boolean;
  groups: DuplicateGroup[];
  onClose: () => void;
  onConfirmRecycle: (excludeNonRecyclable: boolean) => void;
}

export function RecycleModal({
  isOpen,
  groups,
  onClose,
  onConfirmRecycle,
}: RecycleModalProps) {
  const [overrideLastCopy, setOverrideLastCopy] = useState(false);
  const [excludeUnc, setExcludeUnc] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setOverrideLastCopy(false);
      setExcludeUnc(true);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedItems: { group: DuplicateGroup; member: ImageMember }[] = [];
  for (const group of groups) {
    for (const member of group.members) {
      if (member.selectedForRemoval) {
        selectedItems.push({ group, member });
      }
    }
  }

  const zeroCopyGroups = groups.filter(hasAllMembersSelected);
  const nonRecyclableItems = selectedItems.filter(
    (item) => item.member.recycleSupport !== 'supported'
  );

  const effectiveItems = excludeUnc
    ? selectedItems.filter((i) => i.member.recycleSupport === 'supported')
    : selectedItems;

  const reclaimableBytes = effectiveItems
    .filter((i) => !i.member.isHardLinkSibling)
    .reduce((acc, i) => acc + i.member.sizeBytes, 0);

  const canProceed =
    effectiveItems.length > 0 &&
    (zeroCopyGroups.length === 0 || overrideLastCopy) &&
    (excludeUnc || nonRecyclableItems.length === 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recycle-modal-title"
      className="fixed inset-0 z-50 bg-[#111827]/40 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-white border border-[#E2E6EC] rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6EC] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
            <h2
              id="recycle-modal-title"
              className="text-base font-semibold text-[#111827]"
            >
              Move to Recycle Bin?
            </h2>
          </div>
          <IconButton
            variant="subtle"
            size="sm"
            onClick={onClose}
            aria-label="Close confirmation dialog"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </IconButton>
        </div>

        <div className="p-6 flex flex-col gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-[#F6F7F9] border border-[#E2E6EC] flex items-center justify-between">
            <div>
              <div className="font-semibold text-[#111827]">
                {effectiveItems.length} file(s) will move to the Windows Recycle Bin
              </div>
            </div>
            <div className="text-right font-mono font-semibold text-sm text-[#0F6CBD] tabular-nums">
              {formatBytes(reclaimableBytes)}
            </div>
          </div>

          {nonRecyclableItems.length > 0 && (
            <AlertCallout
              tone="warning"
              title={`${nonRecyclableItems.length} file(s) cannot use the Recycle Bin`}
              description="Network share files would be permanently deleted."
            >
              <label className="flex items-center gap-2 font-medium text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeUnc}
                  onChange={(e) => setExcludeUnc(e.target.checked)}
                  className="h-4 w-4 accent-[#0F6CBD] rounded cursor-pointer"
                />
                <span>Skip non-recyclable files</span>
              </label>
            </AlertCallout>
          )}

          {zeroCopyGroups.length > 0 && (
            <AlertCallout
              tone="danger"
              title={`All copies are selected in ${zeroCopyGroups.length} group(s)`}
              description="No copy of those images will remain."
            >
              <label className="flex items-center gap-2 font-medium text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={overrideLastCopy}
                  onChange={(e) => setOverrideLastCopy(e.target.checked)}
                  className="h-4 w-4 accent-[#DC2626] rounded cursor-pointer"
                />
                <span>Confirm moving every copy</span>
              </label>
            </AlertCallout>
          )}

          <div className="max-h-36 overflow-y-auto border border-[#E2E6EC] rounded-lg divide-y divide-[#E2E6EC]">
            {selectedItems.map(({ member }) => (
              <div
                key={member.id}
                className="px-3 py-2 flex items-center justify-between gap-3"
              >
                <span className="font-mono text-[11px] text-[#4B5563] truncate">
                  {member.fullPath}
                </span>
                <span className="font-mono text-[11px] text-[#111827] tabular-nums shrink-0">
                  {member.recycleSupport !== 'supported' && excludeUnc
                    ? 'Skipped'
                    : member.isHardLinkSibling
                      ? 'Hard link'
                      : formatBytes(member.sizeBytes)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E6EC] flex items-center justify-end gap-2.5">
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="md"
            disabled={!canProceed}
            onClick={() => onConfirmRecycle(excludeUnc)}
            icon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Move to Bin ({effectiveItems.length})
          </Button>
        </div>
      </div>
    </div>
  );
}
