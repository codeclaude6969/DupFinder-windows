import { Play, Square } from 'lucide-react';
import { WorkspaceView } from '../types/simulator';
import { Button } from './common';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  isScanning: boolean;
  onStartScan: () => void;
  onCancelScan: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  isScanning,
  onStartScan,
  onCancelScan,
}: TopBarProps) {
  const navItems: { id: WorkspaceView; label: string }[] = [
    { id: 'simulator', label: 'Workspace' },
    { id: 'slint', label: 'Slint UI' },
    { id: 'rust', label: 'Rust Engine' },
  ];

  return (
    <header className="h-[52px] bg-white border-b border-[#E6E8EE] px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Single-line brand wordmark */}
      <span className="text-[16px] font-bold tracking-tight text-[#0B0F19] whitespace-nowrap shrink-0 font-[var(--font-display)] tabular-nums">
        ClearFrame 0.2.0
      </span>

      {/* Zone 2: Clean single-line typography navigation */}
      <nav aria-label="Primary sections" className="flex items-center gap-7 h-full">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`h-full px-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                isActive
                  ? 'text-[#2563EB] border-[#2563EB] font-semibold'
                  : 'text-[#475467] border-transparent hover:text-[#0B0F19]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary CTA */}
      <div className="shrink-0 flex items-center">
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
