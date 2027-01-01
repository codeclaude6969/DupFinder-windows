import {
  RiArrowLeftSLine as ChevronLeft,
  RiArrowRightSLine as ChevronRight,
  RiDeleteBinLine as Trash,
  RiFolderLine as Folder,
} from '@remixicon/react';
import { CSSProperties, MouseEvent, RefObject, WheelEvent } from 'react';
import { ImageMember } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { SafeImage } from '../common';

interface CompareZoomPaneProps {
  member: ImageMember;
  role: 'keep' | 'remove';
  resTone: number;
  sizeTone: number;
  isFit: boolean;
  zoomPct: number;
  useCrisp: boolean;
  isDraggingPan: boolean;
  imgTransformStyle?: CSSProperties;
  onSelect: () => void;
  onRevealFolder: () => void;
  onDelete: () => void;
  onWheelZoom: (e: WheelEvent<HTMLElement>) => void;
  onDoubleClickZoom: (e: MouseEvent<HTMLElement>) => void;
  onStartPan: (e: MouseEvent<HTMLElement>) => void;
}

export function CompareZoomPane({
  member,
  role,
  isFit,
  zoomPct,
  useCrisp,
  isDraggingPan,
  imgTransformStyle,
  onSelect,
  onRevealFolder,
  onDelete,
  onWheelZoom,
  onDoubleClickZoom,
  onStartPan,
}: CompareZoomPaneProps) {
  const isRemove = role === 'remove';

  return (
    <div className="min-w-0 min-h-0 flex flex-col gap-2">
      <div
        onWheel={onWheelZoom}
        onDoubleClick={onDoubleClickZoom}
        onMouseDown={(e) => {
          onSelect();
          onStartPan(e);
        }}
        className={`relative flex-1 min-h-0 rounded-[12px] border border-black/10 bg-[var(--cf-res-viewer)] overflow-hidden flex items-center justify-center select-none ${
          isFit ? 'cursor-default' : isDraggingPan ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <SafeImage
          src={member.imageUrl}
          alt={member.fileName}
          style={imgTransformStyle}
          className="w-full h-full object-contain pointer-events-none will-change-transform"
        />

        {!isFit && (
          <div className="absolute right-2.5 bottom-2.5 px-2 h-[22px] rounded-[6px] bg-[var(--cf-toast-bg)] text-[11px] font-semibold text-white tabular-nums flex items-center pointer-events-none">
            {useCrisp ? `${zoomPct}% · Crisp` : `${zoomPct}%`}
          </div>
        )}
      </div>

      {/* Elevated white info card beneath each pane with neutral Left/Right badge and explicit red Delete button */}
      <div className="h-[40px] pl-2.5 pr-1.5 rounded-[10px] border border-[var(--cf-res-line)] bg-[var(--cf-res-surface)] flex items-center gap-2 min-w-0 shrink-0">
        <span className="inline-flex items-center justify-center h-[22px] px-2 rounded-[6px] bg-[var(--cf-res-fill)] text-[11px] font-semibold text-[var(--cf-res-text-nav)] shrink-0 leading-none">
          {isRemove ? 'Right' : 'Left'}
        </span>
        <span className="text-[12.5px] font-semibold text-[var(--cf-res-text)] truncate flex-1 min-w-0">
          {member.fileName}
        </span>
        <span className="text-[11.5px] text-[var(--cf-res-text-muted)] tabular-nums whitespace-nowrap shrink-0">
          {member.width}×{member.height} · {formatBytes(member.sizeBytes)}
        </span>
        <button
          type="button"
          onClick={onRevealFolder}
          aria-label={`Reveal ${member.fileName} in folder`}
          className="w-[30px] h-[30px] rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[var(--cf-res-icon)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <Folder className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="h-[30px] px-3 rounded-[8px] bg-[var(--cf-res-remove)] hover:bg-[var(--cf-res-remove-hover)] text-[13px] font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Trash className="w-[13px] h-[13px]" aria-hidden="true" />
          Delete
        </button>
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
      className={`relative flex-1 min-h-0 rounded-[12px] border border-black/10 bg-[var(--cf-res-viewer)] overflow-hidden select-none ${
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
        <div className="w-[2px] h-full bg-[var(--cf-res-accent)]" />
        <div
          className={`absolute w-8 h-8 rounded-full border-2 border-[var(--cf-res-accent)] flex items-center justify-center transition-colors ${
            isDraggingWipe
              ? 'bg-[var(--cf-res-accent)] text-white'
              : 'bg-white text-[var(--cf-res-accent)]'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5 -mr-0.5" aria-hidden="true" />
          <ChevronRight className="w-3.5 h-3.5 -ml-0.5" aria-hidden="true" />
        </div>
      </div>

      <div className="absolute top-3 left-3.5 max-w-[44%] h-7 px-2 rounded-[8px] bg-white/95 flex items-center gap-1.5 pointer-events-none">
        <span className="inline-flex items-center justify-center h-[18px] px-1.5 rounded-[5px] bg-[var(--cf-res-fill)] text-[10px] font-semibold text-[var(--cf-res-text-nav)] uppercase tracking-wide shrink-0 leading-none">
          Left
        </span>
        <span className="text-[11px] text-[var(--cf-res-text)] truncate tabular-nums">
          {keepMember.fileName} · {keepMember.width}×{keepMember.height} · {formatBytes(keepMember.sizeBytes)}
        </span>
      </div>

      <div className="absolute top-3 right-3.5 max-w-[44%] h-7 px-2 rounded-[8px] bg-white/95 flex items-center gap-1.5 pointer-events-none">
        <span className="inline-flex items-center justify-center h-[18px] px-1.5 rounded-[5px] bg-[var(--cf-res-fill)] text-[10px] font-semibold text-[var(--cf-res-text-nav)] uppercase tracking-wide shrink-0 leading-none">
          Right
        </span>
        <span className="text-[11px] text-[var(--cf-res-text)] truncate tabular-nums">
          {candMember.fileName} · {candMember.width}×{candMember.height} · {formatBytes(candMember.sizeBytes)}
        </span>
      </div>

      {!isFit && (
        <div className="absolute right-3 bottom-3 px-2 h-[22px] rounded-[6px] bg-[var(--cf-toast-bg)] text-[11px] font-semibold text-white tabular-nums flex items-center pointer-events-none">
          {useCrisp ? `${zoomPct}% · Crisp` : `${zoomPct}%`}
        </div>
      )}
    </div>
  );
}
