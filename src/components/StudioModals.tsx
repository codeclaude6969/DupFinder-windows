import { DROP_OVERLAY_SCRIM, MODAL_SURFACE } from '../theme/tokens';
import { DuplicateGroup, ScanConfig, ScanFolder } from '../types/simulator';
import { BatchRecycleScope } from './BatchDeleteStrip';
import { FilePickerModal } from './FilePickerModal';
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
  onClearFolders: () => void;
  onAddPresetFolder: () => void;
  onStartScan: () => void;
  onCloseFolders: () => void;
  showPickerModal: boolean;
  onSelectFolderFiles: (files: FileList) => void;
  onImportImageFiles: (files: FileList) => void;
  onPickRecentPath: (folder: ScanFolder) => void;
  onClosePicker: () => void;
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
        onClearFolders={props.onClearFolders}
        onAddPresetFolder={props.onAddPresetFolder}
        onStartScan={props.onStartScan}
        onClose={props.onCloseFolders}
      />

      <FilePickerModal
        isOpen={props.showPickerModal}
        recentFolders={props.folders}
        onSelectFolderFiles={props.onSelectFolderFiles}
        onImportImageFiles={props.onImportImageFiles}
        onPickRecentPath={props.onPickRecentPath}
        onRemoveRecent={props.onRemoveFolder}
        onClose={props.onClosePicker}
      />

      {props.isDragOver && (
        <div className={DROP_OVERLAY_SCRIM}>
          <div className="fixed inset-3 rounded-[var(--cf-radius-modal-overlay)] border-2 border-[var(--cf-accent)] pointer-events-none" />
          <div className={`${MODAL_SURFACE} cf-modal-in w-[340px] h-[132px] p-6 text-center flex flex-col items-center justify-center gap-1.5`}>
            <p className="text-[20px] font-bold tracking-tight text-[var(--cf-accent)] font-[var(--font-display)]">
              Drop to add
            </p>
            <p className="text-[13px] text-[var(--cf-modal-text-muted)]">
              Release to add photos or folders.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
