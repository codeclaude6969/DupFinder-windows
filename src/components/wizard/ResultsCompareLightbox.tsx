import { RiDeleteBinLine as Trash2, RiCloseLine as X, RiZoomInLine as ZoomIn, RiZoomOutLine as ZoomOut } from '@remixicon/react';
import { CSSProperties, MouseEvent as ReactMouseEvent, useEffect, useRef, useState } from 'react';
import { useSmoothZoom } from '../../hooks/useSmoothZoom';
import { DuplicateGroup, ImageMember } from '../../types/simulator';
import { Button, IconButton, SegmentedTabs } from '../common';
import { CompareWipeCanvas, CompareZoomPane } from './ResultsCompareCanvas';

type CompareLightboxMode = 'side-by-side' | 'drag-wipe';

interface ResultsCompareLightboxProps {
  group: DuplicateGroup | null;
  focusedMember: ImageMember | null;
  onClose: () => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
}

const COMPARE_MODE_TABS: { id: CompareLightboxMode; label: string }[] = [
  { id: 'side-by-side', label: 'Side by Side' },
  { id: 'drag-wipe', label: 'Drag Wipe' },
];

export function ResultsCompareLightbox({
  group,
  focusedMember,
  onClose,
  onToggleMemberSelection,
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

  const keepPx = keepMember.width * keepMember.height;
  const candPx = candMember.width * candMember.height;
  const keepResTone = keepPx > candPx ? 1 : keepPx < candPx ? -1 : 0;
  const candResTone = candPx > keepPx ? 1 : candPx < keepPx ? -1 : 0;
  const keepSizeTone =
    keepMember.sizeBytes > candMember.sizeBytes
      ? 1
      : keepMember.sizeBytes < candMember.sizeBytes
        ? -1
        : 0;
  const candSizeTone =
    candMember.sizeBytes > keepMember.sizeBytes
      ? 1
      : candMember.sizeBytes < keepMember.sizeBytes
        ? -1
        : 0;

  const handleDeleteMember = (member: ImageMember) => {
    if (!member.selectedForRemoval) {
      onToggleMemberSelection(group.id, member.id);
    }
    onClose();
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
    <div className="fixed inset-0 z-50 bg-[var(--cf-canvas)] flex flex-col">
      {/* Minimal flat top toolbar */}
      <div className="h-[44px] px-4 border-b border-[var(--cf-hairline)] bg-[var(--cf-surface)] grid grid-cols-3 items-center gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 justify-self-start">
          <SegmentedTabs
            items={COMPARE_MODE_TABS}
            value={mode}
            onChange={setMode}
          />

          <span className="text-[12px] font-semibold text-[var(--cf-accent)] tabular-nums whitespace-nowrap">
            {group.kind === 'exact' ? '100% match' : `${candMember.similarityPct}% match`}
          </span>
        </div>

        <div className="flex items-center gap-1 justify-self-center">
          <IconButton size="sm" aria-label="Zoom out" onClick={zoom.zoomOut}>
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>

          <Button
            size="sm"
            variant={zoom.isFit ? 'secondary' : 'primary'}
            onClick={() => zoom.setZoomPreset(1.0)}
          >
            <span className="tabular-nums">{zoom.isFit ? 'Fit' : `${zoom.displayZoomPct}%`}</span>
          </Button>

          <IconButton size="sm" aria-label="Zoom in" onClick={zoom.zoomIn}>
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>

          <Button
            size="sm"
            variant={zoom.crispPixels ? 'primary' : 'secondary'}
            onClick={zoom.toggleCrisp}
            title="Toggle sharp pixel rendering (C)"
          >
            Crisp
          </Button>
        </div>

        <div className="flex items-center justify-self-end">
          <IconButton size="sm" aria-label="Close compare viewer" onClick={onClose}>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <div className="flex-1 min-h-0 px-4 py-3 flex flex-col gap-2.5">
        {mode === 'side-by-side' ? (
          <div className="flex-1 min-h-0 grid grid-cols-2 gap-3">
            <CompareZoomPane
              member={keepMember}
              role="keep"
              resTone={keepResTone}
              sizeTone={keepSizeTone}
              isFit={zoom.isFit}
              zoomPct={zoom.displayZoomPct}
              useCrisp={useCrisp}
              isDraggingPan={zoom.isDraggingPan}
              imgTransformStyle={imgTransformStyle}
              onSelect={() => setTargetSide('keep')}
              onRevealFolder={onClose}
              onDelete={() => handleDeleteMember(keepMember)}
              onWheelZoom={zoom.handleWheelZoom}
              onDoubleClickZoom={zoom.handleDoubleClickZoom}
              onStartPan={zoom.startPan}
            />
            <CompareZoomPane
              member={candMember}
              role="remove"
              resTone={candResTone}
              sizeTone={candSizeTone}
              isFit={zoom.isFit}
              zoomPct={zoom.displayZoomPct}
              useCrisp={useCrisp}
              isDraggingPan={zoom.isDraggingPan}
              imgTransformStyle={imgTransformStyle}
              onSelect={() => setTargetSide('remove')}
              onRevealFolder={onClose}
              onDelete={() => handleDeleteMember(candMember)}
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

        {/* Clean minimal HUD bar */}
        <div className="h-10 px-3.5 rounded-[var(--cf-radius-btn)] bg-[var(--cf-surface)] border-0 shadow-none flex items-center justify-between gap-4 shrink-0 text-[12px]">
          {mode === 'drag-wipe' ? (
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <span className="text-[var(--cf-text-muted)] font-medium whitespace-nowrap">
                Split
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={wipePercent}
                onChange={(e) => setWipePercent(Number(e.target.value))}
                aria-label="Drag compare split position"
                className="cf-slider flex-1 max-w-[190px] cursor-ew-resize"
              />
              <Button size="xs" variant="subtle" onClick={() => setWipePercent(50)} title="Reset split to 50%">
                <span className="text-[var(--cf-accent)] font-semibold tabular-nums">
                  {wipePercent}%
                </span>
              </Button>
              <Button
                size="xs"
                variant="soft-danger"
                onClick={() => handleDeleteMember(keepMember)}
                icon={<Trash2 className="w-3 h-3" aria-hidden="true" />}
              >
                Delete Keep
              </Button>
              <Button
                size="xs"
                variant="danger"
                onClick={() => handleDeleteMember(candMember)}
                icon={<Trash2 className="w-3 h-3" aria-hidden="true" />}
              >
                Delete Remove
              </Button>
            </div>
          ) : (
            <span className="text-[var(--cf-text-muted)] truncate tabular-nums flex-1 min-w-0">
              {activeMember.fullPath} · {activeMember.modifiedIso}
            </span>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[var(--cf-text-muted)] font-medium">Zoom</span>
            <input
              type="range"
              min={100}
              max={800}
              step={5}
              value={zoom.displayZoomPct}
              onChange={(e) => zoom.setZoomSlider(Number(e.target.value) / 100)}
              aria-label="Zoom level"
              className="cf-slider w-[120px] cursor-ew-resize"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
