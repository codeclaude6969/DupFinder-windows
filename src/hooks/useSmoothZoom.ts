import { MouseEvent as ReactMouseEvent, WheelEvent as ReactWheelEvent, useCallback, useEffect, useRef, useState } from 'react';

export interface PanPoint {
  x: number;
  y: number;
}

const MIN_ZOOM = 1.0;
const MAX_ZOOM = 8.0;
const FIT_EPSILON = 1.02;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function clampPan(pan: PanPoint, scale: number, width: number, height: number): PanPoint {
  if (scale <= FIT_EPSILON || width <= 0 || height <= 0) {
    return { x: 0, y: 0 };
  }
  const maxX = Math.max(0, (width * scale - width) / 2);
  const maxY = Math.max(0, (height * scale - height) / 2);
  return {
    x: clamp(pan.x, -maxX, maxX),
    y: clamp(pan.y, -maxY, maxY),
  };
}

export function useSmoothZoom() {
  const [zoomScale, setZoomScale] = useState(1.0);
  const [pan, setPan] = useState<PanPoint>({ x: 0, y: 0 });
  const [crispPixels, setCrispPixels] = useState(false);
  const [isDraggingPan, setIsDraggingPan] = useState(false);

  const currentRef = useRef({ scale: 1.0, x: 0, y: 0 });
  const targetRef = useRef({ scale: 1.0, x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const lastRectRef = useRef({ width: 800, height: 600 });
  const panStartRef = useRef({ mouseX: 0, mouseY: 0, panX: 0, panY: 0, width: 800, height: 600 });

  const stopAnim = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const animateToTarget = useCallback(() => {
    if (rafRef.current !== null) return;
    const step = () => {
      const cur = currentRef.current;
      const tgt = targetRef.current;
      const ds = tgt.scale - cur.scale;
      const dx = tgt.x - cur.x;
      const dy = tgt.y - cur.y;
      if (Math.abs(ds) < 0.002 && Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
        currentRef.current = { ...tgt };
        setZoomScale(tgt.scale);
        setPan({ x: tgt.x, y: tgt.y });
        rafRef.current = null;
        return;
      }
      const next = {
        scale: cur.scale + ds * 0.28,
        x: cur.x + dx * 0.28,
        y: cur.y + dy * 0.28,
      };
      currentRef.current = next;
      setZoomScale(next.scale);
      setPan({ x: next.x, y: next.y });
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);

  const commitImmediate = useCallback(
    (scale: number, nextPan: PanPoint) => {
      stopAnim();
      const clampedScale = scale <= FIT_EPSILON ? MIN_ZOOM : clamp(scale, MIN_ZOOM, MAX_ZOOM);
      const finalPan =
        clampedScale <= FIT_EPSILON
          ? { x: 0, y: 0 }
          : clampPan(nextPan, clampedScale, lastRectRef.current.width, lastRectRef.current.height);
      currentRef.current = { scale: clampedScale, x: finalPan.x, y: finalPan.y };
      targetRef.current = { scale: clampedScale, x: finalPan.x, y: finalPan.y };
      setZoomScale(clampedScale);
      setPan(finalPan);
    },
    [stopAnim]
  );

  const setTarget = useCallback(
    (scale: number, nextPan: PanPoint, width?: number, height?: number) => {
      const w = width ?? lastRectRef.current.width;
      const h = height ?? lastRectRef.current.height;
      const clampedScale = scale <= FIT_EPSILON ? MIN_ZOOM : clamp(scale, MIN_ZOOM, MAX_ZOOM);
      const finalPan = clampedScale <= FIT_EPSILON ? { x: 0, y: 0 } : clampPan(nextPan, clampedScale, w, h);
      targetRef.current = { scale: clampedScale, x: finalPan.x, y: finalPan.y };
      animateToTarget();
    },
    [animateToTarget]
  );

  const reset = useCallback(() => {
    commitImmediate(MIN_ZOOM, { x: 0, y: 0 });
    setCrispPixels(false);
  }, [commitImmediate]);

  const setZoomPreset = useCallback(
    (scale: number) => {
      setTarget(scale, { x: 0, y: 0 });
    },
    [setTarget]
  );

  const setZoomSlider = useCallback(
    (scale: number) => {
      const prev = Math.max(MIN_ZOOM, currentRef.current.scale);
      const next = scale <= FIT_EPSILON ? MIN_ZOOM : clamp(scale, MIN_ZOOM, MAX_ZOOM);
      const ratio = next / prev;
      commitImmediate(next, {
        x: currentRef.current.x * ratio,
        y: currentRef.current.y * ratio,
      });
    },
    [commitImmediate]
  );

  const zoomIn = useCallback(() => {
    const prev = Math.max(MIN_ZOOM, targetRef.current.scale);
    const next = clamp(prev * 1.25, MIN_ZOOM, MAX_ZOOM);
    const ratio = next / prev;
    setTarget(next, {
      x: targetRef.current.x * ratio,
      y: targetRef.current.y * ratio,
    });
  }, [setTarget]);

  const zoomOut = useCallback(() => {
    const prev = Math.max(MIN_ZOOM, targetRef.current.scale);
    if (prev <= 1.15) {
      setTarget(MIN_ZOOM, { x: 0, y: 0 });
      return;
    }
    const next = Math.max(MIN_ZOOM, prev / 1.25);
    const ratio = next / prev;
    setTarget(next, {
      x: targetRef.current.x * ratio,
      y: targetRef.current.y * ratio,
    });
  }, [setTarget]);

  const handleWheelZoom = useCallback(
    (e: ReactWheelEvent<HTMLElement>) => {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      lastRectRef.current = { width: rect.width, height: rect.height };
      const prev = Math.max(MIN_ZOOM, targetRef.current.scale);
      const factor = clamp(Math.exp(-e.deltaY * 0.0022), 0.72, 1.38);
      const next = clamp(prev * factor, MIN_ZOOM, MAX_ZOOM);
      if (next <= FIT_EPSILON) {
        setTarget(MIN_ZOOM, { x: 0, y: 0 }, rect.width, rect.height);
        return;
      }
      const ratio = next / prev;
      const cursorDx = e.clientX - (rect.left + rect.width / 2);
      const cursorDy = e.clientY - (rect.top + rect.height / 2);
      const nextPan = {
        x: cursorDx - (cursorDx - targetRef.current.x) * ratio,
        y: cursorDy - (cursorDy - targetRef.current.y) * ratio,
      };
      setTarget(next, nextPan, rect.width, rect.height);
    },
    [setTarget]
  );

  const handleDoubleClickZoom = useCallback(
    (e: ReactMouseEvent<HTMLElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      lastRectRef.current = { width: rect.width, height: rect.height };
      if (targetRef.current.scale <= FIT_EPSILON) {
        const next = 2.5;
        const cursorDx = e.clientX - (rect.left + rect.width / 2);
        const cursorDy = e.clientY - (rect.top + rect.height / 2);
        setTarget(
          next,
          {
            x: cursorDx - cursorDx * next,
            y: cursorDy - cursorDy * next,
          },
          rect.width,
          rect.height
        );
      } else {
        setTarget(MIN_ZOOM, { x: 0, y: 0 }, rect.width, rect.height);
      }
    },
    [setTarget]
  );

  const startPan = useCallback(
    (e: ReactMouseEvent<HTMLElement>) => {
      if (currentRef.current.scale <= FIT_EPSILON || e.button !== 0) return;
      e.preventDefault();
      stopAnim();
      const rect = e.currentTarget.getBoundingClientRect();
      lastRectRef.current = { width: rect.width, height: rect.height };
      targetRef.current = { ...currentRef.current };
      panStartRef.current = {
        mouseX: e.clientX,
        mouseY: e.clientY,
        panX: currentRef.current.x,
        panY: currentRef.current.y,
        width: rect.width,
        height: rect.height,
      };
      setIsDraggingPan(true);
    },
    [stopAnim]
  );

  useEffect(() => {
    if (!isDraggingPan) return;
    const onMove = (e: MouseEvent) => {
      const start = panStartRef.current;
      const clamped = clampPan(
        {
          x: start.panX + (e.clientX - start.mouseX),
          y: start.panY + (e.clientY - start.mouseY),
        },
        currentRef.current.scale,
        start.width,
        start.height
      );
      currentRef.current = { ...currentRef.current, x: clamped.x, y: clamped.y };
      targetRef.current = { ...currentRef.current };
      setPan(clamped);
    };
    const onUp = () => setIsDraggingPan(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDraggingPan]);

  useEffect(() => stopAnim, [stopAnim]);

  return {
    zoomScale,
    isFit: zoomScale <= FIT_EPSILON,
    displayZoomPct: Math.round(zoomScale * 100),
    pan,
    crispPixels,
    isDraggingPan,
    toggleCrisp: () => setCrispPixels((v) => !v),
    reset,
    zoomIn,
    zoomOut,
    setZoomPreset,
    setZoomSlider,
    handleWheelZoom,
    handleDoubleClickZoom,
    startPan,
  };
}
