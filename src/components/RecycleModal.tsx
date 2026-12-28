import { useEffect, useState } from 'react';
import { DuplicateGroup, ImageMember } from '../types/simulator';
import { formatBytes, hasAllMembersSelected } from '../utils/format';
import {
  FlatModal,
  ModalButton,
  ModalSectionGroup,
  ModalSettingRow,
  Switch,
} from './common';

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

  const previewMember = effectiveItems[0]?.member ?? selectedItems[0]?.member;

  return (
    <FlatModal
      isOpen={isOpen}
      title="Move to Recycle Bin?"
      titleId="recycle-modal-title"
      onClose={onClose}
      maxWidthClass="max-w-[540px]"
      showCloseButton
      footer={
        <>
          <span className="text-[11.5px] text-[var(--cf-modal-text-muted)]">
            Recoverable from Recycle Bin.
          </span>
          <div className="flex items-center gap-2">
            <ModalButton tone="neutral" onClick={onClose}>
              Cancel
            </ModalButton>
            <ModalButton
              tone="danger"
              disabled={!canProceed}
              onClick={() => onConfirmRecycle(excludeUnc)}
            >
              Move to Recycle
            </ModalButton>
          </div>
        </>
      }
    >
      <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-stretch">
        <div className="flex-1 min-w-0 w-full flex flex-col gap-3">
          <ModalSectionGroup>
            {scopeLabel && (
              <ModalSettingRow title="Scope">
                <span className="text-[12px] font-medium text-[var(--cf-modal-text-muted)] truncate max-w-[180px]">
                  {scopeLabel}
                </span>
              </ModalSettingRow>
            )}
            <ModalSettingRow title="Files">
              <span className="text-[12.5px] font-semibold text-[var(--cf-modal-text)] tabular-nums">
                {effectiveItems.length}
              </span>
            </ModalSettingRow>
            <ModalSettingRow title="Space freed" dividerBottom={false}>
              <span className="text-[12.5px] font-semibold text-[var(--cf-accent)] tabular-nums">
                {formatBytes(reclaimableBytes)}
              </span>
            </ModalSettingRow>
          </ModalSectionGroup>

          {(nonRecyclableItems.length > 0 || zeroCopyGroups.length > 0) && (
            <ModalSectionGroup>
              {nonRecyclableItems.length > 0 && (
                <ModalSettingRow
                  title="Skip network files"
                  description={`${nonRecyclableItems.length} non-recyclable file(s)`}
                  dividerBottom={zeroCopyGroups.length > 0}
                >
                  <Switch
                    ariaLabel="Skip non-recyclable files"
                    checked={excludeUnc}
                    onChange={setExcludeUnc}
                  />
                </ModalSettingRow>
              )}
              {zeroCopyGroups.length > 0 && (
                <ModalSettingRow
                  title="Move every copy"
                  description={`Leaves 0 copies in ${zeroCopyGroups.length} group(s)`}
                  dividerBottom={false}
                >
                  <Switch
                    ariaLabel="Confirm moving every copy"
                    danger
                    checked={overrideLastCopy}
                    onChange={setOverrideLastCopy}
                  />
                </ModalSettingRow>
              )}
            </ModalSectionGroup>
          )}
        </div>

        <div className="w-[128px] shrink-0 hidden sm:flex flex-col items-center justify-center gap-1.5">
          <div className="w-[128px] h-[152px] rounded-[16px] bg-[var(--cf-modal-ctrl)] overflow-hidden flex items-center justify-center">
            {previewMember?.imageUrl ? (
              <img
                src={previewMember.imageUrl}
                alt={previewMember.fileName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-[12px] text-[var(--cf-modal-text-muted)]">Preview</span>
            )}
          </div>
          <span className="text-[11px] text-[var(--cf-modal-text-muted)] tabular-nums">
            {selectedItems.length} files
          </span>
        </div>
      </div>
    </FlatModal>
  );
}
