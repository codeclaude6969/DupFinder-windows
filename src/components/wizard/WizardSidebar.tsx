import { RiFileCopyLine as Files, RiFolderOpenLine as FolderOpen, RiImageLine as ImageIcon, RiSettings3Line as Settings } from '@remixicon/react';
import { ScanMode } from '../../types/simulator';

interface WizardSidebarProps {
  scanMode: ScanMode;
  hasResults: boolean;
  onSelectMode: (mode: ScanMode) => void;
  onOpenFoldersStage: () => void;
  onOpenSettings: () => void;
  onViewResults: () => void;
}

export function WizardSidebar({
  scanMode,
  hasResults,
  onSelectMode,
  onOpenFoldersStage,
  onOpenSettings,
  onViewResults,
}: WizardSidebarProps) {
  return (
    <aside className="w-[224px] shrink-0 bg-[#FAFAFB] px-3.5 py-5 flex flex-col border-r border-[#E8EAEF]">
      <div className="flex items-center gap-2.5 mb-6 px-1.5">
        <div className="w-8 h-8 rounded-[8px] bg-white border border-[#E8EAEF] flex items-center justify-center shrink-0">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3" y="6" width="13" height="13" rx="3" stroke="#9CA3AF" strokeWidth="1.8" />
            <rect
              x="8"
              y="3"
              width="13"
              height="13"
              rx="3"
              fill="#EFF4FF"
              stroke="#2563EB"
              strokeWidth="1.9"
            />
          </svg>
        </div>
        <div className="min-w-0 leading-tight">
          <div className="text-[14px] font-bold text-[#0B0F19] truncate">Prism</div>
          <div className="text-[11px] font-medium text-[#6B7280] truncate">Photo Finder</div>
        </div>
      </div>

      <nav aria-label="Wizard modes" className="space-y-1">
        <button
          type="button"
          onClick={() => onSelectMode('duplicates')}
          className={`w-full h-9 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] cursor-pointer transition-colors ${
            scanMode === 'duplicates'
              ? 'bg-white border border-[#E8EAEF] text-[#0B0F19] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
              : 'text-[#6B7280] font-medium hover:bg-[#F3F4F6] hover:text-[#1F2937]'
          }`}
        >
          <Files
            className={`w-4 h-4 shrink-0 ${
              scanMode === 'duplicates' ? 'text-[#2563EB]' : 'text-[#6B7280]'
            }`}
            aria-hidden="true"
          />
          <span className="truncate">Duplicates</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('similar')}
          className={`w-full h-9 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] cursor-pointer transition-colors ${
            scanMode === 'similar'
              ? 'bg-white border border-[#E8EAEF] text-[#0B0F19] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
              : 'text-[#6B7280] font-medium hover:bg-[#F3F4F6] hover:text-[#1F2937]'
          }`}
        >
          <ImageIcon
            className={`w-4 h-4 shrink-0 ${
              scanMode === 'similar' ? 'text-[#2563EB]' : 'text-[#6B7280]'
            }`}
            aria-hidden="true"
          />
          <span className="truncate">Similar Photos</span>
        </button>

        <div className="my-2 border-t border-[#E8EAEF]" />

        <button
          type="button"
          onClick={onOpenFoldersStage}
          className="w-full h-9 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] font-medium text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#1F2937] cursor-pointer transition-colors"
        >
          <FolderOpen className="w-4 h-4 shrink-0 text-[#6B7280]" aria-hidden="true" />
          <span className="truncate">Select Folders</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full h-9 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] font-medium text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#1F2937] cursor-pointer transition-colors"
        >
          <Settings className="w-4 h-4 shrink-0 text-[#6B7280]" aria-hidden="true" />
          <span className="truncate">Scan Settings</span>
        </button>
      </nav>

      <div className="mt-auto">
        {hasResults && (
          <button
            type="button"
            onClick={onViewResults}
            className="w-full h-9 rounded-[8px] bg-white hover:bg-[#F7F8FA] border border-[#E8EAEF] text-[12px] font-semibold text-[#0B0F19] cursor-pointer transition-colors"
          >
            View Last Results →
          </button>
        )}
      </div>
    </aside>
  );
}
