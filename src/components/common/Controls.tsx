import { RiCheckLine as Check } from '@remixicon/react';
import { ChangeEvent } from 'react';

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  danger?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function Checkbox({
  checked,
  onChange,
  label,
  danger = false,
  disabled = false,
  ariaLabel,
  className = '',
}: CheckboxProps) {
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (!disabled) onChange(e.target.checked);
  };

  return (
    <label
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-2 select-none ${
        disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer'
      } ${className}`}
    >
      <span className="relative inline-flex items-center justify-center shrink-0">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={handleChange}
          aria-label={ariaLabel ?? label}
          className="peer sr-only"
        />
        <span
          className={`w-[var(--cf-checkbox-size)] h-[var(--cf-checkbox-size)] rounded-[var(--cf-checkbox-radius)] inline-flex items-center justify-center border-0 shadow-none transition-colors duration-100 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-[var(--cf-accent)] ${
            checked
              ? danger
                ? 'bg-[var(--cf-danger)] text-white'
                : 'bg-[var(--cf-accent)] text-white'
              : 'bg-[var(--cf-ctrl-fill)] hover:bg-[var(--cf-ctrl-fill-hover)]'
          }`}
        >
          {checked && <Check className="w-2.5 h-2.5" aria-hidden="true" />}
        </span>
      </span>
      {label && (
        <span className="text-[13px] leading-snug text-[var(--cf-modal-text)]">
          {label}
        </span>
      )}
    </label>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  sublabel?: string;
  danger?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  sublabel,
  danger = false,
  disabled = false,
  ariaLabel,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? label}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`group flex items-start gap-2.5 text-left border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cf-accent)] rounded-[var(--cf-radius-xs)] ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
    >
      <span
        className={`relative shrink-0 mt-[1px] w-[var(--cf-switch-w)] h-[var(--cf-switch-h)] rounded-full border-0 shadow-none transition-colors duration-150 ${
          checked
            ? danger
              ? 'bg-[var(--cf-danger)]'
              : 'bg-[var(--cf-accent)]'
            : 'bg-[var(--cf-modal-switch-off)]'
        }`}
      >
        <span
          className={`absolute top-[2px] left-[2px] w-[var(--cf-switch-knob)] h-[var(--cf-switch-knob)] rounded-full bg-[var(--cf-surface)] border-0 shadow-none transition-transform duration-[var(--cf-dur-std)] ease-[var(--cf-ease-out)] ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>

      {(label || sublabel) && (
        <span className="flex flex-col min-w-0">
          {label && (
            <span className="text-[13px] leading-snug text-[var(--cf-modal-text)]">
              {label}
            </span>
          )}
          {sublabel && (
            <span className="text-[12px] leading-snug text-[var(--cf-modal-text-muted)]">
              {sublabel}
            </span>
          )}
        </span>
      )}
    </button>
  );
}
