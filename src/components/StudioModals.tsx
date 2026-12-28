import { FolderPlus } from 'lucide-react';
import { MODAL_SCRIM, MODAL_SURFACE } from '../theme/tokens';
import { DuplicateGroup, ScanConfig, ScanFolder } from '../types/simulator';
import { BatchRecycleScope } from './BatchDeleteStrip';
import { FoldersModal } from './FoldersModal';
import { RecycleModal } from './RecycleModal';
import { SettingsModal } from './SettingsModal';

interface StudioModalsProps {
  showRecycleModal: boolean;
  recycleScope: BatchRecycleScope;
  checkedGroupCount: number;
  scopedGroups: DuplicateGroup[];
  onCloseRecycle: () => void;
  onConfirmRecycle: (excludeUnc: boolean) => void;
  showSettingsModal: boolean;
  config: ScanConfig;
  onUpdateConfig: (patch: Partial<ScanConfig>) => void;
  onResetDefaults: () => void;
  onCloseSettings: () => void;
  showFoldersModal: boolean;
  folders: ScanFolder[];
  extraPresetsAvailable: boolean;
  isScanning: boolean;
  onToggleFolder: (id: string) => void;
  onRemoveFolder: (id: string) => void;
  onAddPresetFolder: () => void;
  onStartScan: () => void;
  onCloseFolders: () => void;
  isDragOver: boolean;
}

export function StudioModals(props: StudioModalsProps) {
  const scopeLabel =
    props.recycleScope === 'exact'
      ? 'Duplicates (Exact) only'
      : props.recycleScope === 'similar'
        ? 'Similar photos only'
        : props.recycleScope === 'checked'
          ? `Selected groups (${props.checkedGroupCount})`
          : 'All duplicate & similar groups';

  return (
    <>
      <RecycleModal
        isOpen={props.showRecycleModal}
        scopeLabel={scopeLabel}
        groups={props.scopedGroups}
        onClose={props.onCloseRecycle}
        onConfirmRecycle={props.onConfirmRecycle}
      />

      <SettingsModal
        isOpen={props.showSettingsModal}
        config={props.config}
        onUpdateConfig={props.onUpdateConfig}
        onResetDefaults={props.onResetDefaults}
        onClose={props.onCloseSettings}
      />

      <FoldersModal
        isOpen={props.showFoldersModal}
        folders={props.folders}
        extraPresetsAvailable={props.extraPresetsAvailable}
        isScanning={props.isScanning}
        onToggleFolder={props.onToggleFolder}
        onRemoveFolder={props.onRemoveFolder}
        onAddPresetFolder={props.onAddPresetFolder}
        onStartScan={props.onStartScan}
        onClose={props.onCloseFolders}
      />

      {props.isDragOver && (
        <div className={`${MODAL_SCRIM} pointer-events-none`}>
          <div className={`${MODAL_SURFACE} px-12 py-9 text-center flex flex-col items-center gap-2.5`}>
            <div className="w-12 h-12 rounded-[var(--cf-radius-modal-ctrl)] bg-[var(--cf-accent-soft)] text-[var(--cf-accent)] flex items-center justify-center">
              <FolderPlus className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-[18px] font-bold tracking-tight text-[var(--cf-modal-text)]">
              Drop to Add Folders
            </p>
            <p className="text-[13px] text-[var(--cf-modal-text-muted)]">
              Folders or image files will be added to your scan list
            </p>
          </div>
        </div>
      )}
    </>
  );
}
