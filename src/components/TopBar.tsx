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
    <header className="h-14 bg-white border-b border-[#E8EAEF] px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Geometric Brand Mark + Single-Line Wordmark */}
      <div className="flex items-center gap-2.5 shrink-0">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect
            x="3"
            y="6"
            width="13"
            height="13"
            rx="3.2"
            stroke="#9CA3AF"
            strokeWidth="1.75"
          />
          <rect
            x="8"
            y="3"
            width="13"
            height="13"
            rx="3.2"
            fill="#EFF4FF"
            stroke="#2563EB"
            strokeWidth="1.85"
          />
          <path
            d="M11 12.2L13.4 9.5L15.6 11.7L17.1 10.2L18.8 12.2"
            stroke="#2563EB"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="text-[15px] font-bold tracking-tight text-[var(--cf-text-strong)] whitespace-nowrap font-[var(--font-display)] tabular-nums">
          ClearFrame 0.3.12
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
