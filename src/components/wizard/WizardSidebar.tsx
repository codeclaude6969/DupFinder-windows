import { Files, FolderOpen, Image as ImageIcon, Settings } from 'lucide-react';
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
    <aside className="w-[216px] shrink-0 bg-gradient-to-b from-[#D8E5FF] via-[#E7F0FF] to-[#EDF3FF] p-4 flex flex-col border-r border-[#DDE7FA]">
      <div className="flex items-center gap-2.5 mb-7 px-1">
        <div className="w-9 h-9 rounded-[10px] bg-white shadow-[0_2px_8px_rgba(30,41,59,0.08)] flex items-center justify-center shrink-0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3" y="6" width="13" height="13" rx="3" stroke="#94A3B8" strokeWidth="1.8" />
            <rect
              x="8"
              y="3"
              width="13"
              height="13"
              rx="3"
              fill="#EFF6FF"
              stroke="#3B76F6"
              strokeWidth="1.9"
            />
          </svg>
        </div>
        <div className="min-w-0 leading-tight">
          <div className="text-[14px] font-bold text-[#0F172A] truncate">ClearFrame</div>
          <div className="text-[11px] font-medium text-[#64748B] truncate">Photo Finder</div>
        </div>
      </div>

      <nav aria-label="Wizard modes" className="space-y-1.5">
        <button
          type="button"
          onClick={() => onSelectMode('duplicates')}
          className={`w-full h-11 px-3 rounded-[10px] flex items-center gap-2.5 text-[13px] cursor-pointer transition-all ${
            scanMode === 'duplicates'
              ? 'bg-white text-[#1E293B] font-semibold shadow-[0_3px_10px_rgba(30,41,59,0.08)]'
              : 'text-[#334155] font-medium hover:bg-white/55'
          }`}
        >
          <span className="w-6 h-6 rounded-[6px] bg-[#3B76F6] text-white flex items-center justify-center shrink-0">
            <Files className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span className="truncate">Duplicates</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('similar')}
          className={`w-full h-11 px-3 rounded-[10px] flex items-center gap-2.5 text-[13px] cursor-pointer transition-all ${
            scanMode === 'similar'
              ? 'bg-white text-[#1E293B] font-semibold shadow-[0_3px_10px_rgba(30,41,59,0.08)]'
              : 'text-[#334155] font-medium hover:bg-white/55'
          }`}
        >
          <span className="w-6 h-6 rounded-[6px] bg-[#22C55E] text-white flex items-center justify-center shrink-0">
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span className="truncate">Similar Photos</span>
        </button>

        <button
          type="button"
          onClick={onOpenFoldersStage}
          className="w-full h-11 px-3 rounded-[10px] flex items-center gap-2.5 text-[13px] font-medium text-[#334155] hover:bg-white/55 cursor-pointer transition-colors"
        >
          <span className="w-6 h-6 rounded-[6px] bg-[#EFF6FF] text-[#3B76F6] flex items-center justify-center shrink-0">
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span className="truncate">Select Folders</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full h-11 px-3 rounded-[10px] flex items-center gap-2.5 text-[13px] font-medium text-[#334155] hover:bg-white/55 cursor-pointer transition-colors"
        >
          <span className="w-6 h-6 rounded-[6px] bg-[#FFF7ED] text-[#D97706] flex items-center justify-center shrink-0">
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span className="truncate">Scan Settings</span>
        </button>
      </nav>

      <div className="mt-auto">
        {hasResults && (
          <button
            type="button"
            onClick={onViewResults}
            className="w-full h-9 rounded-[8px] bg-white/75 hover:bg-white border border-[#DCE6F7] text-[12px] font-semibold text-[#3B76F6] cursor-pointer transition-colors"
          >
            View Last Results →
          </button>
        )}
      </div>
    </aside>
  );
}
