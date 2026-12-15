import { Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes, hasAllMembersSelected } from '../utils/format';
import { AlertCallout, Button, IconButton } from './common';

interface RecycleModalProps {
  isOpen: boolean;
  scopeLabel?: string;
  groups: DuplicateGroup[];
  onClose: () => void;
  onConfirmRecycle: (excludeNonRecyclable: boolean) => void;
}

export function RecycleModal({
  isOpen,
  scopeLabel,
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
      className="fixed inset-0 z-50 bg-[#0B0F19]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#E6E8EE] rounded-[14px] shadow-[0_12px_32px_rgba(11,15,25,0.14)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E6E8EE] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trash2 className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
            <h2
              id="recycle-modal-title"
              className="text-base font-bold text-[#0B0F19]"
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
          <div className="p-3.5 rounded-[10px] bg-[#F8F9FB] flex items-center justify-between">
            <div>
              {scopeLabel && (
                <div className="text-[11px] font-semibold text-[#2563EB] mb-0.5">
                  Scope: {scopeLabel}
                </div>
              )}
              <div className="font-semibold text-[#0B0F19]">
                {effectiveItems.length} file(s) will move to the Windows Recycle Bin
              </div>
            </div>
            <div className="text-right font-mono font-bold text-sm text-[#2563EB] tabular-nums">
              {formatBytes(reclaimableBytes)}
            </div>
          </div>

          {nonRecyclableItems.length > 0 && (
            <AlertCallout
              tone="warning"
              title={`${nonRecyclableItems.length} file(s) cannot use the Recycle Bin`}
              description="Network share files would be permanently deleted."
            >
              <label className="flex items-center gap-2 font-medium text-[#0B0F19] cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeUnc}
                  onChange={(e) => setExcludeUnc(e.target.checked)}
                  className="h-4 w-4 accent-[#2563EB] rounded cursor-pointer"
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
              <label className="flex items-center gap-2 font-medium text-[#0B0F19] cursor-pointer">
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

          <div className="max-h-36 overflow-y-auto divide-y divide-[#E6E8EE]">
            {selectedItems.map(({ member }) => (
              <div
                key={member.id}
                className="py-2 flex items-center justify-between gap-3"
              >
                <span className="font-mono text-[11px] text-[#475467] truncate">
                  {member.fullPath}
                </span>
                <span className="font-mono text-[11px] text-[#0B0F19] tabular-nums shrink-0">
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

        <div className="px-6 py-4 bg-[#F8F9FB] border-t border-[#E6E8EE] flex items-center justify-end gap-2.5">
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
