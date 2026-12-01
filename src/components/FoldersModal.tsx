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
      className="fixed inset-0 z-50 bg-[#0B0F19]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="folders-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#E6E8EE] rounded-[14px] shadow-[0_12px_32px_rgba(11,15,25,0.14)] overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E6E8EE] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[9px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
              <FolderOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 id="folders-modal-title" className="text-base font-bold text-[#0B0F19]">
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

        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0B0F19] tabular-nums">
              Directories ({enabledCount}/{folders.length})
            </span>
            {extraPresetsAvailable && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onAddPresetFolder}
                icon={<FolderPlus className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />}
              >
                Add Folder
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            {folders.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#667085] bg-[#F8F9FB] rounded-[10px]">
                Drop folders anywhere or click + Add Folder
              </div>
            ) : (
              folders.map((folder) => (
                <div
                  key={folder.id}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-[10px] transition-colors ${
                    folder.enabled
                      ? 'bg-[#EFF6FF]'
                      : 'bg-[#F8F9FB] hover:bg-[#EEF0F4]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={folder.enabled}
                    onChange={() => onToggleFolder(folder.id)}
                    aria-label={`Include ${folder.label}`}
                    className="h-4 w-4 rounded border-[#D1D5DF] accent-[#2563EB] cursor-pointer shrink-0"
                  />
                  <div
                    onClick={() => onToggleFolder(folder.id)}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0B0F19] truncate">
                      {folder.label}
                      {folder.isCloudSynced ? ' · Cloud' : ''}
                    </div>
                    <div className="text-[11px] font-mono text-[#667085] truncate">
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

        <div className="px-6 py-3.5 bg-[#F8F9FB] border-t border-[#E6E8EE] flex items-center justify-between gap-3">
          <span className="text-xs text-[#667085]">Drag &amp; drop supported</span>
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
