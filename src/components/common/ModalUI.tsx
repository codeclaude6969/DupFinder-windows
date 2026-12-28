import { ReactNode } from 'react';
import { X } from 'lucide-react';
import { MODAL_DIVIDER, MODAL_FIELD, MODAL_MEDIA, MODAL_SCRIM, MODAL_SURFACE } from '../../theme/tokens';

interface FlatModalProps {
  isOpen: boolean;
  title: string;
  titleId: string;
  onClose: () => void;
  maxWidthClass?: string;
  showCloseButton?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export function FlatModal({
  isOpen,
  title,
  titleId,
  onClose,
  maxWidthClass = 'max-w-[740px]',
  showCloseButton = false,
  children,
  footer,
}: FlatModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={MODAL_SCRIM}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} ${MODAL_SURFACE} p-6 flex flex-col max-h-[90vh] overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative flex items-center justify-center mb-5 shrink-0 min-h-[32px]">
          <h2
            id={titleId}
            className="text-[18px] font-bold tracking-tight text-[var(--cf-modal-text)] text-center font-[var(--font-display)]"
          >
            {title}
          </h2>
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="absolute right-0 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-0 bg-transparent text-[var(--cf-modal-text-muted)] hover:text-[var(--cf-modal-text)] hover:bg-[var(--cf-ctrl-fill)] inline-flex items-center justify-center cursor-pointer transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cf-accent)]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>

        {footer && (
          <div className="pt-5 flex items-center justify-between gap-3 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

interface ModalFormRowProps {
  label: string;
  alignTop?: boolean;
  children: ReactNode;
}

export function ModalFormRow({ label, alignTop = false, children }: ModalFormRowProps) {
  return (
    <div
      className={`flex flex-col sm:flex-row gap-2 sm:gap-5 ${
        alignTop ? 'sm:items-start' : 'sm:items-center'
      }`}
    >
      <div
        className={`sm:w-[148px] shrink-0 text-[13px] font-medium text-[var(--cf-modal-text)] ${
          alignTop ? 'sm:pt-1.5' : ''
        }`}
      >
        {label}
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

interface ModalFieldProps {
  children: ReactNode;
  className?: string;
}

export function ModalField({ children, className = '' }: ModalFieldProps) {
  return (
    <div className={`${MODAL_FIELD} flex items-center justify-between gap-3 ${className}`}>
      {children}
    </div>
  );
}

export function ModalDivider() {
  return <div className={MODAL_DIVIDER} />;
}

export type ModalButtonTone = 'neutral' | 'primary' | 'danger';

interface ModalButtonProps {
  tone?: ModalButtonTone;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

const MODAL_BTN_CLASSES: Record<ModalButtonTone, string> = {
  neutral:
    'bg-[var(--cf-modal-ctrl)] text-[var(--cf-modal-text)] hover:bg-[var(--cf-modal-ctrl-hover)] active:bg-[var(--cf-modal-ctrl-pressed)]',
  primary:
    'bg-[var(--cf-accent)] text-white hover:bg-[var(--cf-accent-hover)] active:bg-[var(--cf-accent-pressed)]',
  danger:
    'bg-[var(--cf-danger)] text-white hover:bg-[var(--cf-danger-hover)] active:bg-[var(--cf-danger-pressed)]',
};

export function ModalButton({
  tone = 'neutral',
  disabled = false,
  onClick,
  children,
}: ModalButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`h-[var(--cf-modal-btn-h)] px-[18px] rounded-[var(--cf-radius-modal-ctrl)] border-0 shadow-none text-[13px] font-semibold inline-flex items-center justify-center whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cf-accent)] ${MODAL_BTN_CLASSES[tone]}`}
    >
      {children}
    </button>
  );
}

interface ModalMediaPreviewProps {
  src?: string;
  alt: string;
  caption?: string;
}

export function ModalMediaPreview({ src, alt, caption }: ModalMediaPreviewProps) {
  return (
    <div className="w-[196px] shrink-0 hidden sm:flex flex-col gap-2">
      <div className={`w-full h-[244px] ${MODAL_MEDIA} flex items-center justify-center`}>
        {src ? (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="text-[12px] text-[var(--cf-modal-text-muted)]">Preview</span>
        )}
      </div>
      {caption && (
        <div className="text-[11px] text-[var(--cf-modal-text-muted)] text-center truncate tabular-nums">
          {caption}
        </div>
      )}
    </div>
  );
}

interface ModalSectionGroupProps {
  label?: string;
  children: ReactNode;
}

export function ModalSectionGroup({ label, children }: ModalSectionGroupProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <div className="text-[11px] font-semibold tracking-[0.05em] text-[var(--cf-modal-text-muted)] uppercase px-0.5">
          {label}
        </div>
      )}
      <div className="rounded-[14px] bg-[#FAFAFB] px-3.5 flex flex-col">
        {children}
      </div>
    </div>
  );
}

interface ModalSettingRowProps {
  title: string;
  description?: string;
  dividerBottom?: boolean;
  disabled?: boolean;
  indented?: boolean;
  children: ReactNode;
}

export function ModalSettingRow({
  title,
  description,
  dividerBottom = true,
  disabled = false,
  indented = false,
  children,
}: ModalSettingRowProps) {
  return (
    <div
      className={`relative flex items-center justify-between gap-4 py-2.5 ${
        description ? 'min-h-[48px]' : 'min-h-[40px]'
      } ${indented ? 'pl-4' : ''}`}
    >
      <div className="min-w-0 flex flex-col gap-0.5">
        <span
          className={`text-[12.5px] font-medium leading-snug ${
            disabled ? 'text-[var(--cf-modal-text-muted)]' : 'text-[var(--cf-modal-text)]'
          }`}
        >
          {title}
        </span>
        {description && (
          <span className="text-[11px] text-[var(--cf-modal-text-muted)] leading-snug">
            {description}
          </span>
        )}
      </div>
      <div className="shrink-0 flex items-center">{children}</div>
      {dividerBottom && (
        <div
          className={`absolute bottom-0 right-0 h-px bg-[var(--cf-modal-divider)] ${
            indented ? 'left-4' : 'left-0'
          }`}
        />
      )}
    </div>
  );
}

interface ModalInlineSliderProps {
  label: string;
  min?: number;
  max?: number;
  value: number;
  disabled?: boolean;
  dividerBottom?: boolean;
  ariaLabel?: string;
  onChange: (value: number) => void;
}

export function ModalInlineSlider({
  label,
  min = 1,
  max = 100,
  value,
  disabled = false,
  dividerBottom = false,
  ariaLabel,
  onChange,
}: ModalInlineSliderProps) {
  return (
    <div
      className={`relative py-2.5 flex flex-col gap-2 transition-opacity duration-150 ${
        disabled ? 'opacity-45 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-[var(--cf-modal-text)]">
          {label}
        </span>
        <span className="font-mono text-[12px] font-semibold text-[var(--cf-accent)] tabular-nums">
          {value}%
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="cf-slider w-full"
      />
      {dividerBottom && (
        <div className="absolute bottom-0 left-0 right-0 h-px bg-[var(--cf-modal-divider)]" />
      )}
    </div>
  );
}
