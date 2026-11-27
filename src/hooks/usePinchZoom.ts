import { useEffect, useRef } from 'react';

interface UsePinchZoomOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  enabled: boolean;
  onZoomChange: (nextZoom: number) => void;
}

/**
 * Supports two-finger pinch-to-zoom on iPad / touchscreens
 * as well as Ctrl/Cmd + mouse wheel zoom on PC, while preventing
 * iPadOS Safari's browser-level gesture zoom from fighting PDF zoom.
 */
export function usePinchZoom({
  containerRef,
  zoom,
  minZoom,
  maxZoom,
  enabled,
  onZoomChange,
}: UsePinchZoomOptions): void {
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const pinchRef = useRef<{ initialDistance: number; initialZoom: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled) return;

    const clampZoom = (value: number) =>
      Number(Math.min(maxZoom, Math.max(minZoom, value)).toFixed(3));

    const getTouchDistance = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      onZoomChange(clampZoom(zoomRef.current * factor));
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        if (dist > 10) {
          pinchRef.current = {
            initialDistance: dist,
            initialZoom: zoomRef.current,
          };
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current) {
        e.preventDefault();
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const ratio = dist / pinchRef.current.initialDistance;
        onZoomChange(clampZoom(pinchRef.current.initialZoom * ratio));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchRef.current = null;
      }
    };

    // Prevent iPadOS Safari's native gesture zoom on the PDF viewport so only PDF zoom runs
    const onSafariGesture = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('gesturestart', onSafariGesture, { passive: false });
    el.addEventListener('gesturechange', onSafariGesture, { passive: false });

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('gesturestart', onSafariGesture);
      el.removeEventListener('gesturechange', onSafariGesture);
    };
  }, [containerRef, enabled, minZoom, maxZoom, onZoomChange]);
}
