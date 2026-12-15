import { BatchRecycleScope } from './BatchDeleteStrip';
import { FoldersModal } from './FoldersModal';
import { RecycleModal } from './RecycleModal';
import { SettingsModal } from './SettingsModal';
import { DuplicateGroup, ScanConfig, ScanFolder } from '../types/simulator';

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
        <div className="fixed inset-0 z-50 bg-[#F4F5F7]/85 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="px-10 py-8 rounded-[14px] bg-white border-2 border-dashed border-[#2563EB] shadow-xl text-center">
            <p className="text-base font-bold text-[#2563EB]">Drop to Add Folders</p>
            <p className="text-xs text-[#475467] mt-1">
              Folders or image files will be added to your scan list
            </p>
          </div>
        </div>
      )}
    </>
  );
}
