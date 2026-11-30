import { FolderOpen, FolderPlus, Play, X } from 'lucide-react';
import { ScanFolder } from '../types/simulator';
import { Button, IconButton } from './common';

interface FoldersModalProps {
  isOpen: boolean;
  folders: ScanFolder[];
  extraPresetsAvailable: boolean;
  isScanning: boolean;
  onToggleFolder: (id: string) => void;
  onRemoveFolder: (id: string) => void;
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
  onAddPresetFolder,
  onStartScan,
  onClose,
}: FoldersModalProps) {
  if (!isOpen) return null;

  const enabledCount = folders.filter((f) => f.enabled).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111827]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="folders-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#CBD5E1] rounded-xl shadow-xl flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E2E6EC] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EAF3FC] text-[#0F6CBD] flex items-center justify-center">
              <FolderOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 id="folders-modal-title" className="text-base font-bold text-[#111827]">
              Folders
            </h2>
          </div>

          <IconButton
            variant="subtle"
            size="sm"
            onClick={onClose}
            aria-label="Close scan folders modal"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </IconButton>
        </div>

        <div className="p-5 overflow-y-auto flex-1 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#111827]">
              Directories ({enabledCount}/{folders.length})
            </span>
            {extraPresetsAvailable && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onAddPresetFolder}
                icon={<FolderPlus className="w-3.5 h-3.5 text-[#0F6CBD]" aria-hidden="true" />}
              >
                Add Folder
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {folders.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6B7280] bg-[#F6F7F9] border border-[#E2E6EC] rounded-lg">
                Drop folders anywhere or click + Add
              </div>
            ) : (
              folders.map((folder) => (
                <div
                  key={folder.id}
                  className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                    folder.enabled
                      ? 'bg-[#EAF3FC]/55 border-[#0F6CBD]/30'
                      : 'bg-[#F6F7F9] border-[#E2E6EC] hover:bg-[#F0F2F5]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={folder.enabled}
                    onChange={() => onToggleFolder(folder.id)}
                    aria-label={`Include ${folder.label}`}
                    className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F6CBD] cursor-pointer shrink-0"
                  />
                  <div
                    onClick={() => onToggleFolder(folder.id)}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#111827] truncate">
                      {folder.label}
                      {folder.isCloudSynced ? ' · Cloud' : ''}
                    </div>
                    <div className="text-[11px] font-mono text-[#6B7280] truncate">
                      {folder.path}
                    </div>
                  </div>
                  <IconButton
                    variant="subtle"
                    size="sm"
                    onClick={() => onRemoveFolder(folder.id)}
                    aria-label={`Remove ${folder.label}`}
                    className="hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </IconButton>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E6EC] rounded-b-xl flex items-center justify-between gap-3">
          <span className="text-xs text-[#64748B]">Drag &amp; drop supported</span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Done
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={isScanning || enabledCount === 0}
              onClick={() => {
                onClose();
                onStartScan();
              }}
              icon={<Play className="w-3 h-3 fill-current" aria-hidden="true" />}
            >
              Scan
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
