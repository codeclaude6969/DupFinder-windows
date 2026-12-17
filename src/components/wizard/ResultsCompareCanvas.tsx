import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CSSProperties, MouseEvent, RefObject, WheelEvent } from 'react';
import { ImageMember } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { SafeImage } from '../common';

interface CompareZoomPaneProps {
  member: ImageMember;
  role: 'keep' | 'remove';
  resTone: number;
  sizeTone: number;
  isSelected: boolean;
  isFit: boolean;
  zoomPct: number;
  useCrisp: boolean;
  isDraggingPan: boolean;
  imgTransformStyle?: CSSProperties;
  onSelect: () => void;
  onWheelZoom: (e: WheelEvent<HTMLElement>) => void;
  onDoubleClickZoom: (e: MouseEvent<HTMLElement>) => void;
  onStartPan: (e: MouseEvent<HTMLElement>) => void;
}

export function CompareZoomPane({
  member,
  role,
  resTone,
  sizeTone,
  isSelected,
  isFit,
  zoomPct,
  useCrisp,
  isDraggingPan,
  imgTransformStyle,
  onSelect,
  onWheelZoom,
  onDoubleClickZoom,
  onStartPan,
}: CompareZoomPaneProps) {
  const isKeep = role === 'keep';
  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-1.5">
      <button
        type="button"
        onClick={onSelect}
        className={`h-8 px-3 rounded-[7px] border bg-[var(--cf-surface)] flex items-center gap-2 text-left cursor-pointer transition-colors ${
          isSelected
            ? isKeep
              ? 'border-[var(--cf-accent)] shadow-xs'
              : 'border-[var(--cf-danger)] shadow-xs'
            : 'border-[var(--cf-border)] hover:border-[var(--cf-border-strong)]'
        }`}
      >
        <span
          className={`text-[11px] font-bold tracking-wider shrink-0 ${
            isKeep ? 'text-[var(--cf-accent)]' : 'text-[var(--cf-danger)]'
          }`}
        >
          {isKeep ? 'KEEP' : 'REMOVE'}
        </span>
        <span className="text-[12px] font-semibold text-[var(--cf-text)] truncate flex-1">
          {member.fileName}
        </span>
        <span
          className={`text-[11px] tabular-nums shrink-0 ${
            resTone === 1
              ? 'text-[var(--cf-accent)] font-semibold'
              : resTone === -1
                ? 'text-[var(--cf-danger)] font-semibold'
                : 'text-[var(--cf-text-muted)]'
          }`}
        >
          {member.width}×{member.height}
        </span>
        <span className="text-[var(--cf-border-strong)]">·</span>
        <span
          className={`text-[11px] tabular-nums shrink-0 ${
            sizeTone === 1
              ? 'text-[var(--cf-accent)] font-semibold'
              : sizeTone === -1
                ? 'text-[var(--cf-danger)] font-semibold'
                : 'text-[var(--cf-text-muted)]'
          }`}
        >
          {formatBytes(member.sizeBytes)}
        </span>
      </button>

      <div
        onWheel={onWheelZoom}
        onDoubleClick={onDoubleClickZoom}
        onMouseDown={(e) => {
          onSelect();
          onStartPan(e);
        }}
        className={`relative flex-1 min-h-0 rounded-[12px] border bg-[var(--cf-preview-bg)] overflow-hidden flex items-center justify-center select-none ${
          isSelected
            ? isKeep
              ? 'border-[var(--cf-accent)]'
              : 'border-[var(--cf-danger)]'
            : 'border-[#262A33]'
        } ${isFit ? 'cursor-pointer' : isDraggingPan ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <SafeImage
          src={member.imageUrl}
          alt={member.fileName}
          style={imgTransformStyle}
          className="w-full h-full object-contain pointer-events-none will-change-transform"
        />

        {!isFit && (
          <div className="absolute right-2.5 bottom-2.5 px-2 h-[22px] rounded-[5px] bg-slate-950/80 border border-white/15 text-[11px] font-semibold text-slate-50 tabular-nums flex items-center pointer-events-none">
            {useCrisp ? `${zoomPct}% · Crisp` : `${zoomPct}%`}
          </div>
        )}
      </div>
    </div>
  );
}

interface CompareWipeCanvasProps {
  keepMember: ImageMember;
  candMember: ImageMember;
  wipePercent: number;
  isFit: boolean;
  zoomPct: number;
  useCrisp: boolean;
  isDraggingPan: boolean;
  isDraggingWipe: boolean;
  imgTransformStyle?: CSSProperties;
  containerRef: RefObject<HTMLDivElement | null>;
  onWheelZoom: (e: WheelEvent<HTMLElement>) => void;
  onDoubleClickZoom: (e: MouseEvent<HTMLElement>) => void;
  onStartPan: (e: MouseEvent<HTMLElement>) => void;
  onStartWipeDrag: (e: MouseEvent<HTMLElement>, jumpToCursor: boolean) => void;
}

export function CompareWipeCanvas({
  keepMember,
  candMember,
  wipePercent,
  isFit,
  zoomPct,
  useCrisp,
  isDraggingPan,
  isDraggingWipe,
  imgTransformStyle,
  containerRef,
  onWheelZoom,
  onDoubleClickZoom,
  onStartPan,
  onStartWipeDrag,
}: CompareWipeCanvasProps) {
  return (
    <div
      ref={containerRef}
      onWheel={onWheelZoom}
      onDoubleClick={onDoubleClickZoom}
      onMouseDown={(e) => {
        if (isFit) {
          onStartWipeDrag(e, true);
        } else {
          onStartPan(e);
        }
      }}
      className={`relative flex-1 min-h-0 rounded-[12px] border border-[#262A33] bg-[var(--cf-preview-bg)] overflow-hidden select-none shadow-[0_8px_24px_rgba(15,23,42,0.12)] ${
        isFit ? 'cursor-ew-resize' : isDraggingPan ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      <SafeImage
        src={candMember.imageUrl}
        alt={candMember.fileName}
        style={imgTransformStyle}
        className="absolute inset-0 w-full h-full object-contain pointer-events-none will-change-transform"
      />

      <div
        className="absolute inset-0 pointer-events-none"
        style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
      >
        <SafeImage
          src={keepMember.imageUrl}
          alt={keepMember.fileName}
          style={imgTransformStyle}
          className="w-full h-full object-contain will-change-transform"
        />
      </div>

      <div
        onMouseDown={(e) => onStartWipeDrag(e, false)}
        style={{ left: `${wipePercent}%` }}
        className="absolute top-0 bottom-0 -translate-x-1/2 w-9 flex items-center justify-center cursor-ew-resize z-10"
      >
        <div className="w-[2px] h-full bg-[var(--cf-accent)] shadow-[0_0_8px_rgba(0,0,0,0.5)]" />
        <div
          className={`absolute w-8 h-8 rounded-full border-2 border-[var(--cf-accent)] shadow-md flex items-center justify-center transition-colors ${
            isDraggingWipe
              ? 'bg-[var(--cf-accent)] text-white'
              : 'bg-[var(--cf-surface)] text-[var(--cf-accent)]'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5 -mr-0.5" aria-hidden="true" />
          <ChevronRight className="w-3.5 h-3.5 -ml-0.5" aria-hidden="true" />
        </div>
      </div>

      <div className="absolute top-3 left-3.5 max-w-[44%] h-7 px-2.5 rounded-[6px] bg-white/95 border border-[var(--cf-border)] flex items-center gap-1.5 pointer-events-none">
        <span className="text-[11px] font-bold tracking-wider text-[var(--cf-accent)]">KEEP</span>
        <span className="text-[11px] text-[var(--cf-text)] truncate tabular-nums">
          {keepMember.fileName} · {keepMember.width}×{keepMember.height} ·{' '}
          {formatBytes(keepMember.sizeBytes)}
        </span>
      </div>

      <div className="absolute top-3 right-3.5 max-w-[44%] h-7 px-2.5 rounded-[6px] bg-white/95 border border-[var(--cf-border)] flex items-center gap-1.5 pointer-events-none">
        <span className="text-[11px] font-bold tracking-wider text-[var(--cf-danger)]">REMOVE</span>
        <span className="text-[11px] text-[var(--cf-text)] truncate tabular-nums">
          {candMember.fileName} · {candMember.width}×{candMember.height} ·{' '}
          {formatBytes(candMember.sizeBytes)}
        </span>
      </div>

      {!isFit && (
        <div className="absolute right-3 bottom-3 px-2 h-[22px] rounded-[5px] bg-slate-950/80 border border-white/15 text-[11px] font-semibold text-slate-50 tabular-nums flex items-center pointer-events-none">
          {useCrisp ? `${zoomPct}% · Crisp` : `${zoomPct}%`}
        </div>
      )}
    </div>
  );
}
