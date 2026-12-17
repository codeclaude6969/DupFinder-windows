import { ExternalLink, FolderOpen, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { CSSProperties, MouseEvent as ReactMouseEvent, useEffect, useRef, useState } from 'react';
import { useSmoothZoom } from '../../hooks/useSmoothZoom';
import { SURFACE_CARD } from '../../theme/tokens';
import { DuplicateGroup, ImageMember } from '../../types/simulator';
import { Button, IconButton, SegmentedTabs } from '../common';
import { CompareWipeCanvas, CompareZoomPane } from './ResultsCompareCanvas';

type CompareLightboxMode = 'side-by-side' | 'drag-wipe' | 'keep' | 'remove';

interface ResultsCompareLightboxProps {
  group: DuplicateGroup | null;
  focusedMember: ImageMember | null;
  onClose: () => void;
  onToggleMemberSelection: (groupId: string, memberId: string) => void;
}

const COMPARE_MODE_TABS: { id: CompareLightboxMode; label: string }[] = [
  { id: 'side-by-side', label: 'Side by Side' },
  { id: 'drag-wipe', label: 'Drag Wipe' },
  { id: 'keep', label: 'Keep' },
  { id: 'remove', label: 'Remove' },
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
      } else if (e.key === '3') {
        setMode('keep');
        setTargetSide('keep');
      } else if (e.key === '4') {
        setMode('remove');
        setTargetSide('remove');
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

  const activeSide: 'keep' | 'remove' =
    mode === 'keep' ? 'keep' : mode === 'remove' ? 'remove' : targetSide;
  const activeMember = activeSide === 'keep' ? keepMember : candMember;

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
      <div className="h-[46px] px-4 border-b border-[var(--cf-hairline)] bg-[var(--cf-surface)] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <SegmentedTabs
            items={COMPARE_MODE_TABS}
            value={mode}
            onChange={(next) => {
              setMode(next);
              if (next === 'keep') setTargetSide('keep');
              if (next === 'remove') setTargetSide('remove');
            }}
          />

          <span className="text-[12px] font-semibold text-[var(--cf-accent)] tabular-nums whitespace-nowrap">
            {group.kind === 'exact' ? '100% match' : `${candMember.similarityPct}% match`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <IconButton size="sm" aria-label="Zoom out" onClick={zoom.zoomOut}>
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>

          <span className="w-10 text-center text-[12px] font-semibold tabular-nums text-[var(--cf-accent)]">
            {zoom.isFit ? 'Fit' : `${zoom.displayZoomPct}%`}
          </span>

          <IconButton size="sm" aria-label="Zoom in" onClick={zoom.zoomIn}>
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>

          <Button
            size="sm"
            variant={zoom.isFit ? 'primary' : 'secondary'}
            onClick={() => zoom.setZoomPreset(1.0)}
          >
            Fit
          </Button>

          <Button
            size="sm"
            variant={!zoom.isFit && zoom.displayZoomPct === 200 ? 'primary' : 'secondary'}
            onClick={() => zoom.setZoomPreset(2.0)}
          >
            200%
          </Button>

          <Button
            size="sm"
            variant={!zoom.isFit && zoom.displayZoomPct === 400 ? 'primary' : 'secondary'}
            onClick={() => zoom.setZoomPreset(4.0)}
          >
            400%
          </Button>

          <Button
            size="sm"
            variant={zoom.crispPixels ? 'primary' : 'secondary'}
            onClick={zoom.toggleCrisp}
            title="Toggle sharp pixel rendering (C)"
          >
            Crisp
          </Button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onToggleMemberSelection(group.id, activeMember.id)}
            icon={<ExternalLink className="w-3 h-3 text-[var(--cf-accent)]" aria-hidden="true" />}
          >
            {activeMember.selectedForRemoval ? 'Mark Keep' : 'Mark Remove'}
          </Button>

          <Button
            size="sm"
            variant="secondary"
            onClick={onClose}
            icon={<FolderOpen className="w-3 h-3 text-[var(--cf-text-muted)]" aria-hidden="true" />}
          >
            Folder
          </Button>

          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              if (!activeMember.selectedForRemoval) {
                onToggleMemberSelection(group.id, activeMember.id);
              }
              onClose();
            }}
            icon={<Trash2 className="w-3 h-3" aria-hidden="true" />}
          >
            Delete
          </Button>

          <IconButton size="sm" aria-label="Close compare viewer" onClick={onClose}>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <div className="flex-1 min-h-0 px-4 py-3 flex flex-col gap-2.5">
        {mode === 'side-by-side' && (
          <div className="flex-1 min-h-0 flex gap-3">
            <CompareZoomPane
              member={keepMember}
              role="keep"
              resTone={keepResTone}
              sizeTone={keepSizeTone}
              isSelected={activeSide === 'keep'}
              isFit={zoom.isFit}
              zoomPct={zoom.displayZoomPct}
              useCrisp={useCrisp}
              isDraggingPan={zoom.isDraggingPan}
              imgTransformStyle={imgTransformStyle}
              onSelect={() => setTargetSide('keep')}
              onWheelZoom={zoom.handleWheelZoom}
              onDoubleClickZoom={zoom.handleDoubleClickZoom}
              onStartPan={zoom.startPan}
            />
            <CompareZoomPane
              member={candMember}
              role="remove"
              resTone={candResTone}
              sizeTone={candSizeTone}
              isSelected={activeSide === 'remove'}
              isFit={zoom.isFit}
              zoomPct={zoom.displayZoomPct}
              useCrisp={useCrisp}
              isDraggingPan={zoom.isDraggingPan}
              imgTransformStyle={imgTransformStyle}
              onSelect={() => setTargetSide('remove')}
              onWheelZoom={zoom.handleWheelZoom}
              onDoubleClickZoom={zoom.handleDoubleClickZoom}
              onStartPan={zoom.startPan}
            />
          </div>
        )}

        {mode === 'drag-wipe' && (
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

        {mode === 'keep' && (
          <CompareZoomPane
            member={keepMember}
            role="keep"
            resTone={keepResTone}
            sizeTone={keepSizeTone}
            isSelected
            isFit={zoom.isFit}
            zoomPct={zoom.displayZoomPct}
            useCrisp={useCrisp}
            isDraggingPan={zoom.isDraggingPan}
            imgTransformStyle={imgTransformStyle}
            onSelect={() => setTargetSide('keep')}
            onWheelZoom={zoom.handleWheelZoom}
            onDoubleClickZoom={zoom.handleDoubleClickZoom}
            onStartPan={zoom.startPan}
          />
        )}

        {mode === 'remove' && (
          <CompareZoomPane
            member={candMember}
            role="remove"
            resTone={candResTone}
            sizeTone={candSizeTone}
            isSelected
            isFit={zoom.isFit}
            zoomPct={zoom.displayZoomPct}
            useCrisp={useCrisp}
            isDraggingPan={zoom.isDraggingPan}
            imgTransformStyle={imgTransformStyle}
            onSelect={() => setTargetSide('remove')}
            onWheelZoom={zoom.handleWheelZoom}
            onDoubleClickZoom={zoom.handleDoubleClickZoom}
            onStartPan={zoom.startPan}
          />
        )}

        <div className={`h-10 px-4 ${SURFACE_CARD} flex items-center justify-between gap-4 shrink-0 text-[12px]`}>
          {mode === 'drag-wipe' ? (
            <div className="flex items-center gap-3 flex-1 max-w-sm">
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
                className="cf-slider flex-1 cursor-ew-resize"
              />
              <Button size="xs" variant="subtle" onClick={() => setWipePercent(50)} title="Reset split to 50%">
                <span className="text-[var(--cf-accent)] font-semibold tabular-nums">
                  {wipePercent}%
                </span>
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span
                className={`text-[11px] font-bold tracking-wider shrink-0 ${
                  activeSide === 'keep' ? 'text-[var(--cf-accent)]' : 'text-[var(--cf-danger)]'
                }`}
              >
                {activeSide === 'keep' ? 'KEEP' : 'REMOVE'}
              </span>
              <span className="text-[var(--cf-text-muted)] truncate tabular-nums">
                {activeMember.fullPath} · {activeMember.modifiedIso} · BLAKE3{' '}
                {activeMember.blake3Prefix}
              </span>
            </div>
          )}

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-[var(--cf-text-muted)] font-medium">Zoom</span>
              <input
                type="range"
                min={100}
                max={800}
                step={5}
                value={zoom.displayZoomPct}
                onChange={(e) => zoom.setZoomSlider(Number(e.target.value) / 100)}
                aria-label="Zoom level"
                className="cf-slider w-28 cursor-ew-resize"
              />
            </div>

            <span className="text-[var(--cf-text-muted)] whitespace-nowrap hidden xl:inline">
              Scroll cursor-zoom · Double-click 250% · Esc
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
