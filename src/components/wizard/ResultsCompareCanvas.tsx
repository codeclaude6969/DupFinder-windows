import { RiArrowLeftSLine as ChevronLeft, RiArrowRightSLine as ChevronRight, RiFolderOpenLine as FolderOpen, RiDeleteBinLine as Trash2 } from '@remixicon/react';
import { CSSProperties, MouseEvent, RefObject, WheelEvent } from 'react';
import { ImageMember } from '../../types/simulator';
import { formatBytes } from '../../utils/format';
import { Button, IconButton, SafeImage } from '../common';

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
  resTone,
  sizeTone,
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
  const isKeep = role === 'keep';
  const hasHighlight = resTone !== 0 || sizeTone !== 0;
  const isBetter = resTone === 1 || sizeTone === 1;
  const isWorse = resTone === -1 || sizeTone === -1;

  return (
    <div className="min-w-0 min-h-0 flex flex-col gap-2">
      <div className="h-9 px-3 rounded-[var(--cf-radius-btn)] bg-[var(--cf-surface)] border-0 shadow-none flex items-center gap-2">
        <span
          className={`text-[10.5px] font-bold tracking-wider shrink-0 ${
            isKeep ? 'text-[var(--cf-accent)]' : 'text-[var(--cf-danger)]'
          }`}
        >
          {isKeep ? 'KEEP' : 'REMOVE'}
        </span>

        <span className="text-[12px] font-semibold text-[var(--cf-text-strong)] truncate flex-1 min-w-0">
          {member.fileName}
        </span>

        <span
          className={`text-[11px] tabular-nums shrink-0 whitespace-nowrap ${
            hasHighlight ? 'font-semibold' : 'font-medium'
          } ${
            isBetter
              ? 'text-[var(--cf-accent)]'
              : isWorse
                ? 'text-[var(--cf-danger)]'
                : 'text-[var(--cf-text-muted)]'
          }`}
        >
          {member.width}×{member.height} · {formatBytes(member.sizeBytes)}
        </span>

        <IconButton
          size="xs"
          aria-label={`Reveal ${member.fileName} in folder`}
          title="Reveal in folder"
          onClick={onRevealFolder}
        >
          <FolderOpen className="w-3.5 h-3.5 text-[var(--cf-text-muted)]" aria-hidden="true" />
        </IconButton>

        <Button
          size="xs"
          variant={isKeep ? 'soft-danger' : 'danger'}
          onClick={onDelete}
          icon={<Trash2 className="w-3 h-3" aria-hidden="true" />}
        >
          Delete
        </Button>
      </div>

      <div
        onWheel={onWheelZoom}
        onDoubleClick={onDoubleClickZoom}
        onMouseDown={(e) => {
          onSelect();
          onStartPan(e);
        }}
        className={`relative flex-1 min-h-0 rounded-[var(--cf-radius-card)] border-0 shadow-none bg-[var(--cf-preview-bg)] overflow-hidden flex items-center justify-center select-none ${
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
          <div className="absolute right-2.5 bottom-2.5 px-2 h-[22px] rounded-[var(--cf-radius-xs)] bg-[var(--cf-toast-bg)] border-0 text-[11px] font-semibold text-[var(--cf-toast-text)] tabular-nums flex items-center pointer-events-none">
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
      className={`relative flex-1 min-h-0 rounded-[var(--cf-radius-card)] border-0 shadow-none bg-[var(--cf-preview-bg)] overflow-hidden select-none ${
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
        <div className="w-[2px] h-full bg-[var(--cf-accent)]" />
        <div
          className={`absolute w-8 h-8 rounded-full border-2 border-[var(--cf-accent)] flex items-center justify-center transition-colors ${
            isDraggingWipe
              ? 'bg-[var(--cf-accent)] text-white'
              : 'bg-[var(--cf-surface)] text-[var(--cf-accent)]'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5 -mr-0.5" aria-hidden="true" />
          <ChevronRight className="w-3.5 h-3.5 -ml-0.5" aria-hidden="true" />
        </div>
      </div>

      <div className="absolute top-3 left-3.5 max-w-[44%] h-7 px-2.5 rounded-[var(--cf-radius-xs)] bg-[var(--cf-surface)] border-0 flex items-center gap-1.5 pointer-events-none">
        <span className="text-[10.5px] font-bold tracking-wider text-[var(--cf-accent)]">KEEP</span>
        <span className="text-[11px] text-[var(--cf-text)] truncate tabular-nums">
          {keepMember.fileName} · {keepMember.width}×{keepMember.height} ·{' '}
          {formatBytes(keepMember.sizeBytes)}
        </span>
      </div>

      <div className="absolute top-3 right-3.5 max-w-[44%] h-7 px-2.5 rounded-[var(--cf-radius-xs)] bg-[var(--cf-surface)] border-0 flex items-center gap-1.5 pointer-events-none">
        <span className="text-[10.5px] font-bold tracking-wider text-[var(--cf-danger)]">REMOVE</span>
        <span className="text-[11px] text-[var(--cf-text)] truncate tabular-nums">
          {candMember.fileName} · {candMember.width}×{candMember.height} ·{' '}
          {formatBytes(candMember.sizeBytes)}
        </span>
      </div>

      {!isFit && (
        <div className="absolute right-3 bottom-3 px-2 h-[22px] rounded-[var(--cf-radius-xs)] bg-[var(--cf-toast-bg)] border-0 text-[11px] font-semibold text-[var(--cf-toast-text)] tabular-nums flex items-center pointer-events-none">
          {useCrisp ? `${zoomPct}% · Crisp` : `${zoomPct}%`}
        </div>
      )}
    </div>
  );
}
