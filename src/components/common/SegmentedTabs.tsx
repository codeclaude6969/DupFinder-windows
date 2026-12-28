import { ReactNode } from 'react';

interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
}

interface SegmentedTabsProps<T extends string> {
  items: SegmentedTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  fullWidth?: boolean;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  fullWidth = false,
}: SegmentedTabsProps<T>) {
  return (
    <div
      className={`inline-flex items-center gap-0.5 p-[3px] h-[var(--cf-seg-bar-h)] bg-[var(--cf-ctrl-fill)] border-0 shadow-none rounded-[8px] shrink-0 ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`inline-flex items-center justify-center gap-1.5 h-[var(--cf-seg-item-h)] px-2.5 text-[12px] rounded-[var(--cf-radius-xs)] border-0 shadow-none transition-colors duration-100 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cf-accent)] ${
              fullWidth ? 'flex-1' : 'shrink-0'
            } ${
              active
                ? 'bg-[var(--cf-surface)] text-[var(--cf-modal-text)] font-semibold'
                : 'text-[var(--cf-text-muted)] font-medium hover:text-[var(--cf-modal-text)]'
            }`}
          >
            {item.icon && (
              <span className="inline-flex items-center justify-center shrink-0">
                {item.icon}
              </span>
            )}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
