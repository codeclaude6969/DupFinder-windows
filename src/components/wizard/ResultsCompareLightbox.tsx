import { CSSProperties, MouseEvent as ReactMouseEvent, useEffect, useRef, useState } from 'react';
import { useSmoothZoom } from '../../hooks/useSmoothZoom';
import { DuplicateGroup, ImageMember } from '../../types/simulator';
import { CompareWipeCanvas, CompareZoomPane } from './ResultsCompareCanvas';
import { ResultsControlBar } from './ResultsControlBar';

type CompareLightboxMode = 'side-by-side' | 'drag-wipe';

interface ResultsCompareLightboxProps {
  group: DuplicateGroup | null;
  focusedMember: ImageMember | null;
  onClose: () => void;
  onSettings?: () => void;
  onBackToScan?: () => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
  onKeepOnlyMember?: (groupId: string, memberId: string) => void;
}

export function ResultsCompareLightbox({
  group,
  focusedMember,
  onClose,
  onSettings,
  onBackToScan,
  onToggleMemberSelection,
  onKeepOnlyMember,
}: ResultsCompareLightboxProps) {
  const [mode, setMode] = useState<CompareLightboxMode>('side-by-side');
  const [wipePercent, setWipePercent] = useState(50);
  const [targetSide, setTargetSide] = useState<'keep' | 'remove'>('remove');
  const [isDraggingWipe, setIsDraggingWipe] = useState(false);

  const zoom = useSmoothZoom();
  const { reset: resetZoom, zoomIn, zoomOut, setZoomPreset, toggleCrisp } = zoom;
  const wipeContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusedMember) return;
    setMode('side-by-side');
    setWipePercent(50);
    resetZoom();
    setTargetSide(focusedMember.selectedForRemoval ? 'remove' : 'keep');
  }, [focusedMember, resetZoom]);

  useEffect(() => {
    if (!focusedMember) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '1') {
        setMode('side-by-side');
      } else if (e.key === '2') {
        setMode('drag-wipe');
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setMode((m) => (m === 'side-by-side' ? 'drag-wipe' : 'side-by-side'));
      } else if (e.key === 'ArrowLeft' && mode === 'drag-wipe') {
        setWipePercent((v) => Math.max(0, v - 5));
      } else if (e.key === 'ArrowRight' && mode === 'drag-wipe') {
        setWipePercent((v) => Math.min(100, v + 5));
      } else if (e.key === '+' || e.key === '=') {
        zoomIn();
      } else if (e.key === '-') {
        zoomOut();
      } else if (e.key === '0' || e.key === 'f' || e.key === 'F') {
        setZoomPreset(1.0);
      } else if (e.key === 'c' || e.key === 'C') {
        toggleCrisp();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedMember, mode, onClose, zoomIn, zoomOut, setZoomPreset, toggleCrisp]);

  useEffect(() => {
    if (!isDraggingWipe) return;
    const onMove = (e: MouseEvent) => {
      if (!wipeContainerRef.current) return;
      const rect = wipeContainerRef.current.getBoundingClientRect();
      const pct = Math.round(
        Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))) * 100
      );
      setWipePercent(pct);
    };
    const onUp = () => setIsDraggingWipe(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDraggingWipe]);

  if (!group || !focusedMember) return null;

  const keepMember = group.members.find((m) => !m.selectedForRemoval) ?? group.members[0];
  const candMember =
    (focusedMember.id !== keepMember.id ? focusedMember : null) ??
    group.members.find((m) => m.id !== keepMember.id) ??
    keepMember;

  const activeMember = targetSide === 'keep' ? keepMember : candMember;
  const folderDir = activeMember.fullPath.replace(/[\\/][^\\/]+$/, '');

  const handleDeleteKeep = () => {
    if (!keepMember.selectedForRemoval) {
      onToggleMemberSelection(group.id, keepMember.id);
    }
    onClose();
  };

  const handleKeepInstead = () => {
    if (onKeepOnlyMember) {
      onKeepOnlyMember(group.id, candMember.id);
    } else if (candMember.selectedForRemoval) {
      onToggleMemberSelection(group.id, candMember.id);
    }
  };

  const startWipeDrag = (e: ReactMouseEvent<HTMLElement>, jumpToCursor: boolean) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (jumpToCursor && wipeContainerRef.current) {
      const rect = wipeContainerRef.current.getBoundingClientRect();
      const pct = Math.round(
        Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))) * 100
      );
      setWipePercent(pct);
    }
    setIsDraggingWipe(true);
  };

  const useCrisp = zoom.crispPixels || zoom.zoomScale >= 2.5;
  const imgTransformStyle: CSSProperties = {
    transform: zoom.isFit
      ? 'translate3d(0px, 0px, 0) scale(1)'
      : `translate3d(${zoom.pan.x}px, ${zoom.pan.y}px, 0) scale(${zoom.zoomScale})`,
    imageRendering: useCrisp ? 'pixelated' : 'auto',
  };

  return (
    <div className="fixed inset-0 z-50 bg-[var(--cf-res-viewer-bg)] flex flex-col">
      <ResultsControlBar
        activeNav="scan"
        onScan={() => {
          onClose();
          onBackToScan?.();
        }}
        onSettings={onSettings}
        onClose={onClose}
      />

      <div className="flex-1 min-h-0 px-4 py-[14px] flex flex-col gap-3">
        {/* Top control row */}
        <div className="h-[30px] flex items-center gap-3 shrink-0">
          <div className="h-[30px] p-[2px] rounded-[9px] bg-[var(--cf-res-fill)] inline-flex items-center gap-[2px] shrink-0">
            <button
              type="button"
              onClick={() => setMode('side-by-side')}
              className={`h-[26px] px-2.5 rounded-[7px] text-[13px] cursor-pointer transition-colors ${
                mode === 'side-by-side'
                  ? 'bg-white text-[var(--cf-res-text)] font-medium shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
                  : 'text-[var(--cf-res-text-muted)] font-normal hover:bg-[var(--cf-res-fill)]'
              }`}
            >
              Side by side
            </button>
            <button
              type="button"
              onClick={() => setMode('drag-wipe')}
              className={`h-[26px] px-2.5 rounded-[7px] text-[13px] cursor-pointer transition-colors ${
                mode === 'drag-wipe'
                  ? 'bg-white text-[var(--cf-res-text)] font-medium shadow-[0_1px_3px_rgba(0,0,0,0.14)]'
                  : 'text-[var(--cf-res-text-muted)] font-normal hover:bg-[var(--cf-res-fill)]'
              }`}
            >
              Drag wipe
            </button>
          </div>

          <span className="text-[13px] font-semibold text-[var(--cf-res-accent)] tabular-nums flex-1 min-w-0 truncate">
            {group.kind === 'exact' ? '100% match' : `${candMember.similarityPct}% match`}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={zoom.zoomOut}
              aria-label="Zoom out"
              className="h-[30px] min-w-[30px] px-2.5 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[13px] font-medium text-[var(--cf-res-text)] cursor-pointer transition-colors"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => zoom.setZoomPreset(1.0)}
              className={`h-[30px] px-3 rounded-[8px] text-[13px] font-medium text-[var(--cf-res-text)] tabular-nums cursor-pointer transition-colors ${
                zoom.isFit
                  ? 'bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)]'
                  : 'bg-[var(--cf-res-fill-press)]'
              }`}
            >
              {zoom.isFit ? 'Fit' : `${zoom.displayZoomPct}%`}
            </button>
            <button
              type="button"
              onClick={zoom.zoomIn}
              aria-label="Zoom in"
              className="h-[30px] min-w-[30px] px-2.5 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[13px] font-medium text-[var(--cf-res-text)] cursor-pointer transition-colors"
            >
              +
            </button>
            <button
              type="button"
              onClick={zoom.toggleCrisp}
              className={`h-[30px] px-3 rounded-[8px] text-[13px] font-medium text-[var(--cf-res-text)] cursor-pointer transition-colors ${
                zoom.crispPixels
                  ? 'bg-[var(--cf-res-fill-press)]'
                  : 'bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)]'
              }`}
            >
              Crisp
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-[30px] px-3 rounded-[8px] bg-[var(--cf-res-fill)] hover:bg-[var(--cf-res-fill-hover)] text-[13px] font-medium text-[var(--cf-res-text)] cursor-pointer transition-colors"
            >
              Done
            </button>
          </div>
        </div>

        {/* Comparison canvas */}
        {mode === 'side-by-side' ? (
          <div className="flex-1 min-h-0 grid grid-cols-2 gap-3">
            <CompareZoomPane
              member={keepMember}
              role="keep"
              resTone={0}
              sizeTone={0}
              isFit={zoom.isFit}
              zoomPct={zoom.displayZoomPct}
              useCrisp={useCrisp}
              isDraggingPan={zoom.isDraggingPan}
              imgTransformStyle={imgTransformStyle}
              onSelect={() => setTargetSide('keep')}
              onRevealFolder={onClose}
              onDelete={handleDeleteKeep}
              onWheelZoom={zoom.handleWheelZoom}
              onDoubleClickZoom={zoom.handleDoubleClickZoom}
              onStartPan={zoom.startPan}
            />
            <CompareZoomPane
              member={candMember}
              role="remove"
              resTone={0}
              sizeTone={0}
              isFit={zoom.isFit}
              zoomPct={zoom.displayZoomPct}
              useCrisp={useCrisp}
              isDraggingPan={zoom.isDraggingPan}
              imgTransformStyle={imgTransformStyle}
              onSelect={() => setTargetSide('remove')}
              onRevealFolder={onClose}
              onDelete={handleKeepInstead}
              onWheelZoom={zoom.handleWheelZoom}
              onDoubleClickZoom={zoom.handleDoubleClickZoom}
              onStartPan={zoom.startPan}
            />
          </div>
        ) : (
          <CompareWipeCanvas
            keepMember={keepMember}
            candMember={candMember}
            wipePercent={wipePercent}
            isFit={zoom.isFit}
            zoomPct={zoom.displayZoomPct}
            useCrisp={useCrisp}
            isDraggingPan={zoom.isDraggingPan}
            isDraggingWipe={isDraggingWipe}
            imgTransformStyle={imgTransformStyle}
            containerRef={wipeContainerRef}
            onWheelZoom={zoom.handleWheelZoom}
            onDoubleClickZoom={zoom.handleDoubleClickZoom}
            onStartPan={zoom.startPan}
            onStartWipeDrag={startWipeDrag}
          />
        )}

        {/* Footer: path left, Zoom + blue slider right */}
        <div className="h-[24px] flex items-center justify-between gap-4 shrink-0 text-[12px] text-[var(--cf-res-text-muted)]">
          <span className="truncate flex-1 min-w-0 tabular-nums">
            {folderDir}
          </span>

          <div className="flex items-center gap-2.5 shrink-0">
            <span>Zoom</span>
            <input
              type="range"
              min={100}
              max={800}
              step={5}
              value={zoom.displayZoomPct}
              onChange={(e) => zoom.setZoomSlider(Number(e.target.value) / 100)}
              aria-label="Zoom level"
              className="w-[124px] accent-[var(--cf-res-accent)] cursor-ew-resize"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
