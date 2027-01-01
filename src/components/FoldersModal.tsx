import { RiAddLine as Plus, RiCloseLine as X } from '@remixicon/react';
import { MODAL_GROUP_SURFACE } from '../theme/tokens';
import { ScanFolder } from '../types/simulator';
import {
  Button,
  Checkbox,
  FlatModal,
  IconButton,
  ModalButton,
  SourceIcon,
} from './common';

interface FoldersModalProps {
  isOpen: boolean;
  folders: ScanFolder[];
  extraPresetsAvailable: boolean;
  isScanning: boolean;
  onToggleFolder: (id: string) => void;
  onRemoveFolder: (id: string) => void;
  onClearFolders?: () => void;
  onAddPresetFolder: () => void;
  onStartScan: () => void;
  onClose: () => void;
}

export function FoldersModal({
  isOpen,
  folders,
  extraPresetsAvailable,
  isScanning,
  onToggleFolder,
  onRemoveFolder,
  onClearFolders,
  onAddPresetFolder,
  onStartScan,
  onClose,
}: FoldersModalProps) {
  const enabledCount = folders.filter((f) => f.enabled).length;

  return (
    <FlatModal
      isOpen={isOpen}
      title="Recent Folders"
      titleId="folders-modal-title"
      onClose={onClose}
      maxWidthClass="max-w-[480px]"
      showCloseButton
      footer={
        <div className="w-full flex items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={onAddPresetFolder}
            icon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Add Folder
          </Button>
          {folders.length > 0 && onClearFolders && (
            <ModalButton tone="neutral" onClick={onClearFolders}>
              Clear all
            </ModalButton>
          )}
          <div className="flex-1" />
          <ModalButton
            tone="primary"
            disabled={isScanning || enabledCount === 0}
            onClick={() => {
              onClose();
              onStartScan();
            }}
          >
            Scan
          </ModalButton>
        </div>
      }
    >
      <div className={`${MODAL_GROUP_SURFACE} max-h-[300px] overflow-y-auto px-3 py-1`}>
        {folders.length === 0 ? (
          <div className="py-10 text-center flex flex-col gap-1">
            <span className="text-[12.5px] font-medium text-[var(--cf-modal-text)]">
              No recent folders yet.
            </span>
            <span className="text-[12px] text-[var(--cf-modal-text-muted)]">
              Drop photos or folders anywhere, or add one below.
            </span>
          </div>
        ) : (
          folders.map((folder, idx) => (
            <div
              key={folder.id}
              onClick={() => onToggleFolder(folder.id)}
              className="relative h-[48px] flex items-center gap-2.5 cursor-pointer hover:bg-[var(--cf-row-hover)] -mx-1 px-1 rounded-[8px] transition-colors"
            >
              <Checkbox
                checked={folder.enabled}
                onChange={() => onToggleFolder(folder.id)}
                ariaLabel={`Include ${folder.label}`}
              />
              <SourceIcon
                isFile={folder.isFile}
                className={`w-3.5 h-3.5 shrink-0 ${
                  folder.enabled ? 'text-[var(--cf-accent)]' : 'text-[var(--cf-modal-text-muted)]'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-medium text-[var(--cf-modal-text)] truncate leading-tight">
                  {folder.label}
                  {folder.isCloudSynced ? ' · Cloud' : ''}
                </div>
                <div className="text-[11px] text-[var(--cf-modal-text-muted)] truncate leading-tight">
                  {folder.path}
                </div>
              </div>
              <IconButton
                variant="subtle"
                size="xs"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveFolder(folder.id);
                }}
                aria-label={`Remove ${folder.label}`}
                className="hover:!text-[var(--cf-danger)]"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </IconButton>
              {idx < folders.length - 1 && (
                <div className="absolute bottom-0 left-[28px] right-1 h-px bg-[var(--cf-modal-divider)]" />
              )}
            </div>
          ))
        )}
      </div>
    </FlatModal>
  );
}
