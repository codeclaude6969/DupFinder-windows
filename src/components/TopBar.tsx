import { Settings } from 'lucide-react';
import { WorkspaceView } from '../types/simulator';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  isScanning: boolean;
  onStartScan: () => void;
  onCancelScan: () => void;
  onOpenSettings: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  isScanning,
  onStartScan,
  onCancelScan,
  onOpenSettings,
}: TopBarProps) {
  const navItems: { id: WorkspaceView; label: string }[] = [
    { id: 'simulator', label: 'Workspace' },
    { id: 'slint', label: 'Slint UI' },
    { id: 'rust', label: 'Rust Engine' },
  ];

  return (
    <header className="h-14 bg-white border-b border-[#E2E6EC] px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Single text element wordmark */}
      <span className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 font-[var(--font-display)]">
        ClearFrame
      </span>

      {/* Zone 2: Clean single-line typography nav links */}
      <nav aria-label="Primary sections" className="flex items-center gap-6">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6CBD] ${
                isActive
                  ? 'text-[#0F6CBD] border-[#0F6CBD]'
                  : 'text-[#4B5563] border-transparent hover:text-[#111827]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Settings icon + primary action CTA */}
      <div className="shrink-0 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open scan and safety settings"
          title="Scan & Safety Settings"
          className="p-2 rounded-md border border-[#CBD5E1] bg-white text-[#4B5563] hover:text-[#111827] hover:bg-[#F0F2F5] transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </button>
        {isScanning ? (
          <button
            type="button"
            onClick={onCancelScan}
            className="px-4 py-2 text-xs font-semibold rounded-md border border-[#CBD5E1] bg-white text-[#111827] hover:bg-[#F0F2F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6CBD]"
          >
            Cancel Scan
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartScan}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-[#0F6CBD] text-white hover:bg-[#0B5AA0] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6CBD]"
          >
            Start Scan
          </button>
        )}
      </div>
    </header>
  );
}
