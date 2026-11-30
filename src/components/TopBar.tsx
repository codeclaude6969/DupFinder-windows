import { FolderOpen, Play, Settings, Square } from 'lucide-react';
import { WorkspaceView } from '../types/simulator';
import { Button, IconButton } from './common';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  isScanning: boolean;
  folderCount: number;
  onStartScan: () => void;
  onCancelScan: () => void;
  onOpenFolders: () => void;
  onOpenSettings: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  isScanning,
  folderCount,
  onStartScan,
  onCancelScan,
  onOpenFolders,
  onOpenSettings,
}: TopBarProps) {
  const navItems: { id: WorkspaceView; label: string }[] = [
    { id: 'simulator', label: 'Workspace' },
    { id: 'slint', label: 'Slint UI' },
    { id: 'rust', label: 'Rust Engine' },
  ];

  return (
    <header className="h-14 bg-white border-b border-[#E2E6EC] px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Brand wordmark */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div
          className="w-7 h-7 rounded-lg bg-[#0F6CBD] flex items-center justify-center shadow-[0_1px_2px_rgba(15,108,189,0.28)]"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4 text-white"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="4" y="4" width="12" height="12" rx="2" />
            <path d="M8 18h10a2 2 0 0 0 2-2V8" />
          </svg>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-[17px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap font-[var(--font-display)]">
            ClearFrame
          </span>
          <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
            v0.1.0
          </span>
        </div>
      </div>

      {/* Zone 2: Clean single-line typography nav links */}
      <nav aria-label="Primary sections" className="flex items-center gap-6 h-full">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`h-full px-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6CBD] ${
                isActive
                  ? 'text-[#0F6CBD] border-[#0F6CBD] font-semibold'
                  : 'text-[#475569] border-transparent hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Unified h-9 control buttons */}
      <div className="shrink-0 flex items-center gap-2">
        <Button
          variant="secondary"
          size="md"
          onClick={onOpenFolders}
          aria-label="Manage scan folders"
          icon={<FolderOpen className="w-3.5 h-3.5 text-[#0F6CBD]" aria-hidden="true" />}
        >
          Folders ({folderCount})
        </Button>

        <IconButton
          variant="secondary"
          size="md"
          onClick={onOpenSettings}
          aria-label="Open scan and safety settings"
          title="Settings"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </IconButton>

        {isScanning ? (
          <Button
            variant="secondary"
            size="md"
            onClick={onCancelScan}
            icon={<Square className="w-3 h-3 fill-current" aria-hidden="true" />}
          >
            Stop
          </Button>
        ) : (
          <Button
            variant="primary"
            size="md"
            onClick={onStartScan}
            icon={<Play className="w-3 h-3 fill-current" aria-hidden="true" />}
          >
            Scan
          </Button>
        )}
      </div>
    </header>
  );
}
