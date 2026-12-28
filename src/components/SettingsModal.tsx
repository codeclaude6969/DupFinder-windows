import { ScanConfig } from '../types/simulator';
import {
  FlatModal,
  ModalButton,
  ModalInlineSlider,
  ModalSectionGroup,
  ModalSettingRow,
  Switch,
} from './common';

interface SettingsModalProps {
  isOpen: boolean;
  config: ScanConfig;
  onUpdateConfig: (patch: Partial<ScanConfig>) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export function SettingsModal({
  isOpen,
  config,
  onUpdateConfig,
  onResetDefaults,
  onClose,
}: SettingsModalProps) {
  const useOfflineAi = config.useOfflineAi ?? true;

  return (
    <FlatModal
      isOpen={isOpen}
      title="Settings"
      titleId="settings-modal-title"
      onClose={onClose}
      maxWidthClass="max-w-[480px]"
      showCloseButton
      footer={
        <>
          <ModalButton tone="neutral" onClick={onResetDefaults}>
            Reset
          </ModalButton>
          <ModalButton tone="primary" onClick={onClose}>
            Done
          </ModalButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ModalSectionGroup label="Detection">
          <ModalSettingRow
            title="Exact duplicates"
            description="Byte-identical BLAKE3 matching"
          >
            <Switch
              ariaLabel="Exact duplicates"
              checked={config.detectExact}
              onChange={(checked) => onUpdateConfig({ detectExact: checked })}
            />
          </ModalSettingRow>

          <ModalSettingRow
            title="Similar photos"
            description="Group visually alike shots"
          >
            <Switch
              ariaLabel="Similar photos"
              checked={config.detectSimilar}
              onChange={(checked) => onUpdateConfig({ detectSimilar: checked })}
            />
          </ModalSettingRow>

          <ModalSettingRow
            title="Offline Hybrid AI"
            indented
            disabled={!config.detectSimilar}
          >
            <Switch
              ariaLabel="Offline Hybrid AI"
              disabled={!config.detectSimilar}
              checked={useOfflineAi}
              onChange={(checked) => onUpdateConfig({ useOfflineAi: checked })}
            />
          </ModalSettingRow>

          <ModalInlineSlider
            label="Similarity threshold"
            min={1}
            max={100}
            value={config.similarityThreshold}
            disabled={!config.detectSimilar}
            ariaLabel="Perceptual similarity threshold percentage"
            onChange={(value) => onUpdateConfig({ similarityThreshold: value })}
          />
        </ModalSectionGroup>

        <ModalSectionGroup label="Safety">
          <ModalSettingRow title="Skip cloud placeholders">
            <Switch
              ariaLabel="Skip cloud placeholders"
              checked={config.skipCloudPlaceholders}
              onChange={(checked) =>
                onUpdateConfig({ skipCloudPlaceholders: checked })
              }
            />
          </ModalSettingRow>

          <ModalSettingRow title="Skip symlinks & junctions">
            <Switch
              ariaLabel="Skip symlinks & junctions"
              checked={config.skipReparsePoints}
              onChange={(checked) =>
                onUpdateConfig({ skipReparsePoints: checked })
              }
            />
          </ModalSettingRow>

          <ModalSettingRow title="Ignore hard-link copies">
            <Switch
              ariaLabel="Ignore hard-link copies"
              checked={config.dedupeHardLinks}
              onChange={(checked) =>
                onUpdateConfig({ dedupeHardLinks: checked })
              }
            />
          </ModalSettingRow>

          <ModalSettingRow title="Protect system folders" dividerBottom={false}>
            <Switch
              ariaLabel="Protect system folders"
              checked={config.excludeSystemPaths}
              onChange={(checked) =>
                onUpdateConfig({ excludeSystemPaths: checked })
              }
            />
          </ModalSettingRow>
        </ModalSectionGroup>
      </div>
    </FlatModal>
  );
}
