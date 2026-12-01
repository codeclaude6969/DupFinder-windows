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
      className={`inline-flex items-center gap-1 p-1 bg-[#EEF0F4] rounded-[9px] shrink-0 ${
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
            className={`inline-flex items-center justify-center gap-1.5 h-[30px] px-2.5 text-[12px] rounded-[7px] transition-[background-color,color,box-shadow] duration-150 ease-out whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563EB] ${
              fullWidth ? 'flex-1' : 'shrink-0'
            } ${
              active
                ? 'bg-white text-[#0B0F19] font-semibold shadow-[0_1px_2px_rgba(11,15,25,0.08)]'
                : 'text-[#475467] font-medium hover:text-[#0B0F19]'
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
