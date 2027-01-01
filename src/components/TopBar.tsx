import { RiPlayFill as Play, RiStopFill as Square } from '@remixicon/react';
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
    <header className="h-14 bg-[var(--cf-surface)] border-b border-[var(--cf-hairline)] px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Transparent Prism App Icon + Single-Line Wordmark */}
      <div className="flex items-center gap-2.5 shrink-0">
        <img
          src="/assets/prism_icon.png"
          alt="Prism"
          width={24}
          height={24}
          referrerPolicy="no-referrer"
          className="w-6 h-6 object-contain shrink-0 select-none"
        />
        <span className="text-[15px] font-bold tracking-tight text-[var(--cf-text-strong)] whitespace-nowrap font-[var(--font-display)] tabular-nums">
          Prism 0.3.50
        </span>
      </div>

      {/* Zone 2: Clean Single-Line Navigation */}
      <nav aria-label="Primary sections" className="flex items-center gap-8 h-full">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`h-full px-1 text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cf-accent)] ${
                isActive
                  ? 'text-[var(--cf-accent)] border-[var(--cf-accent)] font-semibold'
                  : 'text-[var(--cf-text-muted)] font-medium border-transparent hover:text-[var(--cf-text-strong)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Scan CTA */}
      <div className="shrink-0 flex items-center">
        {isScanning ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={onCancelScan}
            icon={<Square className="w-3 h-3 fill-current" aria-hidden="true" />}
          >
            Stop
          </Button>
        ) : (
          <Button
            variant="primary"
            size="sm"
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
