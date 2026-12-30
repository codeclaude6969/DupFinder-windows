import { RiCheckboxBlankLine as MaxIcon, RiSubtractLine as MinIcon, RiCloseLine as XIcon } from '@remixicon/react';

export function ResultTag({ isRemove, label }: { isRemove: boolean; label?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center h-[18px] px-2 rounded-full text-[11px] font-semibold text-white shrink-0 leading-none ${
        isRemove ? 'bg-[var(--cf-res-remove)]' : 'bg-[var(--cf-res-accent)]'
      }`}
    >
      {label ?? (isRemove ? 'Remove' : 'Keep')}
    </span>
  );
}

interface ResultsControlBarProps {
  activeNav?: 'scan' | 'history' | 'settings';
  onScan?: () => void;
  onHistory?: () => void;
  onSettings?: () => void;
  onClose?: () => void;
}

export function ResultsControlBar({
  activeNav = 'scan',
  onScan,
  onHistory,
  onSettings,
  onClose,
}: ResultsControlBarProps) {
  const navItems: { id: 'scan' | 'history' | 'settings'; label: string; onClick?: () => void }[] = [
    { id: 'scan', label: 'Scan', onClick: onScan },
    { id: 'history', label: 'History', onClick: onHistory },
    { id: 'settings', label: 'Settings', onClick: onSettings },
  ];

  return (
    <div className="h-[68px] pl-5 pr-3 py-3 bg-[var(--cf-res-bar-bg)] border-b border-[var(--cf-res-line)] flex items-center justify-between shrink-0 select-none">
      <nav aria-label="Results navigation" className="flex items-center gap-[6px]">
        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`h-[44px] px-4 rounded-[12px] text-[14px] font-normal cursor-pointer transition-colors ${
                isActive
                  ? 'bg-[var(--cf-launch-hover-wash)] text-[var(--cf-launch-text)]'
                  : 'bg-transparent text-[var(--cf-res-text-nav)] hover:bg-[var(--cf-launch-hover-wash)] hover:text-[var(--cf-launch-text)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-[2px]" aria-hidden="true">
        <span className="w-[44px] h-[44px] rounded-[12px] flex items-center justify-center text-[var(--cf-res-icon)] hover:bg-[var(--cf-launch-hover-wash)] transition-colors">
          <MinIcon className="w-[14px] h-[14px]" />
        </span>
        <span className="w-[44px] h-[44px] rounded-[12px] flex items-center justify-center text-[var(--cf-res-icon)] hover:bg-[var(--cf-launch-hover-wash)] transition-colors">
          <MaxIcon className="w-[12px] h-[12px]" />
        </span>
        <button
          type="button"
          onClick={onClose}
          tabIndex={-1}
          className="w-[44px] h-[44px] rounded-[12px] flex items-center justify-center text-[var(--cf-res-icon)] hover:bg-[var(--cf-res-danger)] hover:text-white transition-colors cursor-pointer"
        >
          <XIcon className="w-[14px] h-[14px]" />
        </button>
      </div>
    </div>
  );
}
