import { AlertTriangle, ShieldCheck, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes, hasAllMembersSelected } from '../utils/format';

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
              Pre-Flight Safety Check &amp; Recycle Bin
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="p-1 text-[#6B7280] hover:text-[#111827] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-4 text-xs">
          {/* Summary */}
          <div className="p-3.5 rounded-lg bg-[#F6F7F9] border border-[#E2E6EC] flex items-center justify-between">
            <div>
              <div className="font-semibold text-[#111827]">
                {effectiveItems.length} files queued for Windows Recycle Bin
              </div>
              <div className="text-[#6B7280] mt-0.5">
                Size, mtime, and file identity are revalidated immediately before moving.
              </div>
            </div>
            <div className="text-right font-mono font-semibold text-sm text-[#0F6CBD] tabular-nums">
              {formatBytes(reclaimableBytes)}
            </div>
          </div>

          {/* Revalidation status */}
          <div className="flex items-start gap-2.5 text-[#16A34A] bg-[#ECFDF5] border border-[#16A34A]/30 rounded-lg p-3">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-semibold">Pre-deletion validation passed</div>
              <div className="text-[#166534] mt-0.5">
                All local NTFS volumes support Recycle Bin recovery; hard links will unlink without deleting shared physical data if another link remains.
              </div>
            </div>
          </div>

          {/* Non-recyclable UNC warning */}
          {nonRecyclableItems.length > 0 && (
            <div className="bg-[#FFFBEB] border border-[#D97706]/40 rounded-lg p-3 flex flex-col gap-2 text-[#92400E]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-semibold">
                    {nonRecyclableItems.length} file(s) reside on a network share
                  </div>
                  <div className="mt-0.5">
                    Windows deletes UNC paths permanently instead of using the Recycle Bin. ClearFrame blocks silent permanent deletion.
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-2 font-medium text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeUnc}
                  onChange={(e) => setExcludeUnc(e.target.checked)}
                  className="h-4 w-4 accent-[#0F6CBD] rounded cursor-pointer"
                />
                <span>Skip network-share files and keep them untouched</span>
              </label>
            </div>
          )}

          {/* Last-copy-in-group warning */}
          {zeroCopyGroups.length > 0 && (
            <div className="bg-[#FEF2F2] border border-[#DC2626]/35 rounded-lg p-3 flex flex-col gap-2 text-[#991B1B]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-semibold">
                    {zeroCopyGroups.length} group(s) have every member selected
                  </div>
                  <div className="mt-0.5">
                    Proceeding will leave zero copies of those images in your scanned folders.
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-2 font-medium text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={overrideLastCopy}
                  onChange={(e) => setOverrideLastCopy(e.target.checked)}
                  className="h-4 w-4 accent-[#DC2626] rounded cursor-pointer"
                />
                <span>Explicit override: move every member in those groups</span>
              </label>
            </div>
          )}

          {/* Preview list */}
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
                    ? 'Skipped (UNC)'
                    : member.isHardLinkSibling
                      ? 'Unlink (0 B)'
                      : formatBytes(member.sizeBytes)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="px-6 py-4 bg-[#F6F7F9] border-t border-[#E2E6EC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#111827] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F0F2F5] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canProceed}
            onClick={() => onConfirmRecycle(excludeUnc)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-[#CBD5E1] disabled:text-[#6B7280] rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            Move {effectiveItems.length} to Recycle Bin
          </button>
        </div>
      </div>
    </div>
  );
}
