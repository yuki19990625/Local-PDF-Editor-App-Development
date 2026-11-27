import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { FitMode } from './TopToolbar';
import type {
  DrawingSettings,
  MaskAnnotation,
  PageItem,
  SourcePdf,
  Stroke,
  StrokePoint,
  TextAnnotation,
} from '../types/pdf';
import {
  createId,
  displayToCanonical,
  getDisplayDimensions,
  normalizeRotation,
} from '../utils/coordinates';
import { drawStrokeOnCanvas, hitTestStroke } from '../utils/strokeRender';
import { MaskAnnotationItem } from './MaskAnnotationItem';
import { TextAnnotationItem } from './TextAnnotationItem';

interface SinglePageStageProps {
  page: PageItem;
  source: SourcePdf | undefined;
  pageNumber: number;
  zoom: number;
  shouldRender: boolean;
  drawingSettings: DrawingSettings;
  selectedTextId: string | null;
  editingTextId: string | null;
  selectedMaskId: string | null;
  onActivatePage: (pageId: string) => void;
  onSelectText: (id: string | null) => void;
  onStartEditText: (id: string) => void;
  onEndEditText: (pageId: string, id: string, finalText?: string) => void;
  onSelectMask: (id: string | null) => void;
  onAddMask: (pageId: string, mask: MaskAnnotation) => void;
  onUpdateMask: (
    pageId: string,
    maskId: string,
    patch: Partial<Omit<MaskAnnotation, 'id'>>,
    recordHistory?: boolean,
  ) => void;
  onDeleteMask: (pageId: string, maskId: string) => void;
  onAddStroke: (pageId: string, stroke: Stroke) => void;
  onEraseStrokes: (pageId: string, strokeIds: string[]) => void;
  onAddText: (pageId: string, annotation: TextAnnotation) => void;
  onUpdateText: (
    pageId: string,
    textId: string,
    patch: Partial<Omit<TextAnnotation, 'id'>>,
    recordHistory?: boolean,
  ) => void;
  onDeleteText: (pageId: string, textId: string) => void;
  registerPageElement: (pageId: string, el: HTMLDivElement | null) => void;
}

const SinglePageStage = memo(function SinglePageStage({
  page,
  source,
  pageNumber,
  zoom,
  shouldRender,
  drawingSettings,
  selectedTextId,
  editingTextId,
  selectedMaskId,
  onActivatePage,
  onSelectText,
  onStartEditText,
  onEndEditText,
  onSelectMask,
  onAddMask,
  onUpdateMask,
  onDeleteMask,
  onAddStroke,
  onEraseStrokes,
  onAddText,
  onUpdateText,
  onDeleteText,
  registerPageElement,
}: SinglePageStageProps) {
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const highlighterCanvasRef = useRef<HTMLCanvasElement>(null);
  const penCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageElRef = useRef<HTMLDivElement | null>(null);

  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pendingEraseIdsRef = useRef<Set<string>>(new Set());

  const maskDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
  } | null>(null);
  const [maskDraft, setMaskDraft] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const { width: baseDisplayW, height: baseDisplayH } = getDisplayDimensions(
    page.baseWidth,
    page.baseHeight,
    page.rotation,
  );
  const cssWidth = Math.round(baseDisplayW * zoom);
  const cssHeight = Math.round(baseDisplayH * zoom);

  const isDrawingTool =
    drawingSettings.tool === 'pen' ||
    drawingSettings.tool === 'highlighter' ||
    drawingSettings.tool === 'eraser';

  const redrawAnnotations = useCallback(() => {
    if (!shouldRender) return;
    const hlCanvas = highlighterCanvasRef.current;
    const penCanvas = penCanvasRef.current;
    if (!hlCanvas || !penCanvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(cssWidth * dpr));
    const targetH = Math.max(1, Math.round(cssHeight * dpr));

    if (hlCanvas.width !== targetW || hlCanvas.height !== targetH) {
      hlCanvas.width = targetW;
      hlCanvas.height = targetH;
    }
    if (penCanvas.width !== targetW || penCanvas.height !== targetH) {
      penCanvas.width = targetW;
      penCanvas.height = targetH;
    }

    const hlCtx = hlCanvas.getContext('2d');
    const penCtx = penCanvas.getContext('2d');
    if (!hlCtx || !penCtx) return;

    hlCtx.clearRect(0, 0, targetW, targetH);
    penCtx.clearRect(0, 0, targetW, targetH);

    const pendingErase = pendingEraseIdsRef.current;
    const renderScale = zoom * dpr;

    for (const s of page.strokes) {
      if (pendingErase.has(s.id)) continue;
      if (s.tool === 'highlighter') {
        drawStrokeOnCanvas(hlCtx, s, targetW, targetH, renderScale, page.rotation);
      } else {
        drawStrokeOnCanvas(penCtx, s, targetW, targetH, renderScale, page.rotation);
      }
    }

    const active = activeStrokeRef.current;
    if (active) {
      if (active.tool === 'highlighter') {
        drawStrokeOnCanvas(hlCtx, active, targetW, targetH, renderScale, page.rotation);
      } else {
        drawStrokeOnCanvas(penCtx, active, targetW, targetH, renderScale, page.rotation);
      }
    }
  }, [shouldRender, cssWidth, cssHeight, zoom, page.strokes, page.rotation]);

  // Render underlying PDF page via PDF.js only while in/near the viewport
  useEffect(() => {
    if (!shouldRender || !source || !pdfCanvasRef.current) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    const canvas = pdfCanvasRef.current;

    const renderPage = async () => {
      try {
        const pdfPage = await source.pdfjsDoc.getPage(page.sourcePageIndex + 1);
        if (cancelled) return;

        const totalRot = normalizeRotation(page.intrinsicRotation + page.rotation);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = pdfPage.getViewport({ scale: zoom * dpr, rotation: totalRot });

        if (!canvas || cancelled) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = pdfPage.render({
          canvasContext: ctx,
          viewport,
        });
        await renderTask.promise;
      } catch (err) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          console.error('Page render failed:', err);
        }
      }
    };

    renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [shouldRender, source, page.sourcePageIndex, page.intrinsicRotation, page.rotation, zoom]);

  // Release GPU canvas backing store when page scrolls far off-screen (critical for iPad Safari memory)
  useEffect(() => {
    if (shouldRender) return;
    const canvases = [pdfCanvasRef.current, highlighterCanvasRef.current, penCanvasRef.current];
    for (const c of canvases) {
      if (c) {
        c.width = 0;
        c.height = 0;
      }
    }
  }, [shouldRender]);

  // Redraw ink overlays whenever strokes, zoom, rotation, or visibility changes
  useEffect(() => {
    pendingEraseIdsRef.current.clear();
    activeStrokeRef.current = null;
    redrawAnnotations();
  }, [redrawAnnotations]);

  // iPadOS Safari Palm Rejection:
  // Finger touches remain completely free to continuously swipe/scroll vertically across pages,
  // while Apple Pencil (touchType === 'stylus') draws smoothly without scrolling the viewport.
  useEffect(() => {
    if (!shouldRender) return;
    const canvas = penCanvasRef.current;
    if (!canvas) return;

    const handleTouch = (e: TouchEvent) => {
      if (!isDrawingTool) return;
      if (!drawingSettings.penOnlyMode) {
        if (e.touches.length === 1) {
          e.preventDefault();
        }
        return;
      }
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i] as Touch & { touchType?: string };
        if (t.touchType === 'stylus') {
          e.preventDefault();
          return;
        }
      }
    };

    canvas.addEventListener('touchstart', handleTouch, { passive: false });
    canvas.addEventListener('touchmove', handleTouch, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', handleTouch);
      canvas.removeEventListener('touchmove', handleTouch);
    };
  }, [shouldRender, isDrawingTool, drawingSettings.penOnlyMode]);

  // iPadOS Safari Palm Rejection for the whiteout mask drag tool on stageElRef
  useEffect(() => {
    if (!shouldRender || drawingSettings.tool !== 'mask') return;
    const stage = stageElRef.current;
    if (!stage) return;

    const handleStageTouch = (e: TouchEvent) => {
      if (!drawingSettings.penOnlyMode) {
        if (e.touches.length === 1) {
          e.preventDefault();
        }
        return;
      }
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i] as Touch & { touchType?: string };
        if (t.touchType === 'stylus') {
          e.preventDefault();
          return;
        }
      }
    };

    stage.addEventListener('touchstart', handleStageTouch, { passive: false });
    stage.addEventListener('touchmove', handleStageTouch, { passive: false });
    return () => {
      stage.removeEventListener('touchstart', handleStageTouch);
      stage.removeEventListener('touchmove', handleStageTouch);
    };
  }, [shouldRender, drawingSettings.tool, drawingSettings.penOnlyMode]);

  const getCanonicalPoint = (
    clientX: number,
    clientY: number,
    pressure?: number,
  ): StrokePoint | null => {
    const canvas = penCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const dx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const dy = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const { nx, ny } = displayToCanonical(dx, dy, page.rotation);
    return { nx, ny, pressure };
  };

  const shouldAcceptDrawingPointer = (e: React.PointerEvent<HTMLElement>): boolean => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.buttons !== 1) return false;
    if (drawingSettings.penOnlyMode && e.pointerType === 'touch') {
      return false;
    }
    return e.pointerType === 'pen' || e.pointerType === 'mouse' || e.pointerType === 'touch';
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drawingSettings.tool === 'select') {
      onActivatePage(page.id);
      onSelectText(null);
      onSelectMask(null);
      return;
    }

    if (drawingSettings.tool !== 'mask') return;
    if (!shouldAcceptDrawingPointer(e)) return;

    const stage = stageElRef.current;
    if (!stage) return;
    e.preventDefault();
    onActivatePage(page.id);
    onSelectText(null);
    onSelectMask(null);

    const rect = stage.getBoundingClientRect();
    const startX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const startY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    maskDragRef.current = { pointerId: e.pointerId, startX, startY };
    setMaskDraft({ left: startX, top: startY, width: 0, height: 0 });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = maskDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const stage = stageElRef.current;
    if (!stage) return;
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    setMaskDraft({
      left: Math.min(drag.startX, curX),
      top: Math.min(drag.startY, curY),
      width: Math.abs(curX - drag.startX),
      height: Math.abs(curY - drag.startY),
    });
  };

  const finishMaskDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = maskDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    maskDragRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    const draft = maskDraft;
    setMaskDraft(null);
    if (!draft || draft.width < 6 || draft.height < 6) return;

    const dx1 = Math.max(0, Math.min(1, draft.left / cssWidth));
    const dy1 = Math.max(0, Math.min(1, draft.top / cssHeight));
    const dx2 = Math.max(0, Math.min(1, (draft.left + draft.width) / cssWidth));
    const dy2 = Math.max(0, Math.min(1, (draft.top + draft.height) / cssHeight));

    const c1 = displayToCanonical(dx1, dy1, page.rotation);
    const c2 = displayToCanonical(dx2, dy2, page.rotation);

    const newMask: MaskAnnotation = {
      id: createId(),
      nx: Math.min(c1.nx, c2.nx),
      ny: Math.min(c1.ny, c2.ny),
      nw: Math.max(0.01, Math.abs(c2.nx - c1.nx)),
      nh: Math.max(0.01, Math.abs(c2.ny - c1.ny)),
      color: drawingSettings.maskColor,
    };
    onAddMask(page.id, newMask);
    onSelectMask(newMask.id);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    onActivatePage(page.id);

    if (drawingSettings.tool === 'select') {
      onSelectText(null);
      onSelectMask(null);
      return;
    }

    if (drawingSettings.tool === 'text') {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      onSelectMask(null);

      if (editingTextId !== null) {
        const editingAnn = page.texts.find((t) => t.id === editingTextId);
        if (editingAnn) {
          onEndEditText(page.id, editingTextId);
        } else {
          onSelectText(null);
        }
        return;
      }

      const pt = getCanonicalPoint(e.clientX, e.clientY);
      if (!pt) return;
      const newAnn: TextAnnotation = {
        id: createId(),
        nx: Math.max(0.02, Math.min(0.92, pt.nx)),
        ny: Math.max(0.02, Math.min(0.92, pt.ny)),
        text: '',
        fontSize: drawingSettings.textSize,
        color: drawingSettings.textColor,
        backgroundColor: drawingSettings.textBackgroundColor,
      };
      onAddText(page.id, newAnn);
      onSelectText(newAnn.id);
      onStartEditText(newAnn.id);
      return;
    }

    if (!shouldAcceptDrawingPointer(e)) return;

    e.preventDefault();
    onSelectText(null);
    onSelectMask(null);
    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    const pt = getCanonicalPoint(e.clientX, e.clientY, e.pressure);
    if (!pt) return;

    if (drawingSettings.tool === 'eraser') {
      pendingEraseIdsRef.current.clear();
      for (const s of page.strokes) {
        if (hitTestStroke(s, pt.nx, pt.ny, page.baseWidth, page.baseHeight)) {
          pendingEraseIdsRef.current.add(s.id);
        }
      }
      if (pendingEraseIdsRef.current.size > 0) {
        redrawAnnotations();
      }
      return;
    }

    const isHighlighter = drawingSettings.tool === 'highlighter';
    activeStrokeRef.current = {
      id: createId(),
      tool: isHighlighter ? 'highlighter' : 'pen',
      color: isHighlighter ? drawingSettings.highlighterColor : drawingSettings.penColor,
      width: isHighlighter ? drawingSettings.highlighterWidth : drawingSettings.penWidth,
      opacity: isHighlighter ? 0.45 : 1,
      points: [pt],
    };
    redrawAnnotations();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (!isDrawingTool) return;
    e.preventDefault();

    const nativeEvent = e.nativeEvent as PointerEvent;
    const events =
      typeof nativeEvent.getCoalescedEvents === 'function'
        ? nativeEvent.getCoalescedEvents()
        : [nativeEvent];
    const samples = events.length > 0 ? events : [nativeEvent];

    if (drawingSettings.tool === 'eraser') {
      let changed = false;
      for (const ev of samples) {
        const pt = getCanonicalPoint(ev.clientX, ev.clientY);
        if (!pt) continue;
        for (const s of page.strokes) {
          if (pendingEraseIdsRef.current.has(s.id)) continue;
          if (hitTestStroke(s, pt.nx, pt.ny, page.baseWidth, page.baseHeight)) {
            pendingEraseIdsRef.current.add(s.id);
            changed = true;
          }
        }
      }
      if (changed) redrawAnnotations();
      return;
    }

    const stroke = activeStrokeRef.current;
    if (!stroke) return;

    for (const ev of samples) {
      const pt = getCanonicalPoint(ev.clientX, ev.clientY, ev.pressure);
      if (!pt) continue;
      const last = stroke.points[stroke.points.length - 1];
      const distSq =
        (pt.nx - last.nx) * (pt.nx - last.nx) * page.baseWidth * page.baseWidth +
        (pt.ny - last.ny) * (pt.ny - last.ny) * page.baseHeight * page.baseHeight;
      if (distSq >= 1.2) {
        stroke.points.push(pt);
      }
    }
    redrawAnnotations();
  };

  const finishPointerGesture = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    }

    if (drawingSettings.tool === 'eraser') {
      const erased = Array.from(pendingEraseIdsRef.current);
      pendingEraseIdsRef.current.clear();
      if (erased.length > 0) {
        onEraseStrokes(page.id, erased);
      }
      return;
    }

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length > 0) {
      onAddStroke(page.id, finished);
    }
  };

  const canvasCursorClass =
    drawingSettings.tool === 'pen' || drawingSettings.tool === 'highlighter'
      ? 'cursor-crosshair'
      : drawingSettings.tool === 'eraser'
        ? 'cursor-cell'
        : drawingSettings.tool === 'text'
          ? 'cursor-text'
          : 'cursor-default';

  const overlayTouchAction = isDrawingTool
    ? drawingSettings.penOnlyMode
      ? 'pan-x pan-y pinch-zoom'
      : 'none'
    : 'pan-x pan-y pinch-zoom';

  const textInteractive = drawingSettings.tool === 'select' || drawingSettings.tool === 'text';
  const maskInteractive = drawingSettings.tool === 'select' || drawingSettings.tool === 'mask';
  const penCanvasInteractive = isDrawingTool || drawingSettings.tool === 'text';

  const setStageRef = useCallback(
    (el: HTMLDivElement | null) => {
      stageElRef.current = el;
      registerPageElement(page.id, el);
    },
    [page.id, registerPageElement],
  );

  return (
    <div
      ref={setStageRef}
      data-page-id={page.id}
      data-page-number={pageNumber}
      data-testid="pdf-page-stage"
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={finishMaskDrag}
      onPointerCancel={finishMaskDrag}
      className={`relative shrink-0 bg-white shadow-xl ring-1 ring-slate-900/10 ${
        drawingSettings.tool === 'mask' ? 'cursor-crosshair' : ''
      }`}
      style={{
        width: `${cssWidth}px`,
        height: `${cssHeight}px`,
        touchAction:
          drawingSettings.tool === 'mask' && !drawingSettings.penOnlyMode
            ? 'none'
            : 'pan-x pan-y pinch-zoom',
      }}
    >
      {shouldRender ? (
        <>
          {/* Layer 1: Underlying PDF rendered by PDF.js */}
          <canvas
            ref={pdfCanvasRef}
            className="pointer-events-none block h-full w-full"
            style={{ width: `${cssWidth}px`, height: `${cssHeight}px` }}
          />

          {/* Layer 2: Whiteout Masks (above original PDF text, visually below ink & inserted text) */}
          <div className="pointer-events-none absolute inset-0 z-[1] overflow-visible">
            {page.masks.map((mask) => (
              <MaskAnnotationItem
                key={mask.id}
                mask={mask}
                canvasWidth={cssWidth}
                canvasHeight={cssHeight}
                userRotation={page.rotation}
                isSelected={selectedMaskId === mask.id}
                interactive={maskInteractive}
                onSelect={() => {
                  onActivatePage(page.id);
                  onSelectText(null);
                  onSelectMask(mask.id);
                }}
                onCommitRect={(rect) => onUpdateMask(page.id, mask.id, rect, true)}
                onChangeColor={(color) => onUpdateMask(page.id, mask.id, { color }, true)}
                onDelete={() => onDeleteMask(page.id, mask.id)}
              />
            ))}

            {maskDraft && (
              <div
                data-testid="mask-draft-preview"
                style={{
                  left: `${maskDraft.left}px`,
                  top: `${maskDraft.top}px`,
                  width: `${maskDraft.width}px`,
                  height: `${maskDraft.height}px`,
                  backgroundColor: drawingSettings.maskColor,
                }}
                className="pointer-events-none absolute z-20 border-2 border-dashed border-blue-500/90 opacity-90"
              />
            )}
          </div>

          {/* Layer 3: Highlighter strokes with Multiply blend */}
          <canvas
            ref={highlighterCanvasRef}
            className="pointer-events-none absolute inset-0 z-[2] block h-full w-full"
            style={{
              width: `${cssWidth}px`,
              height: `${cssHeight}px`,
              mixBlendMode: 'multiply',
            }}
          />

          {/* Layer 4: Opaque Pen strokes & Pointer Events interaction layer */}
          <canvas
            ref={penCanvasRef}
            data-testid="annotation-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointerGesture}
            onPointerCancel={finishPointerGesture}
            className={`pdf-drawing-surface absolute inset-0 z-[3] block h-full w-full ${canvasCursorClass}`}
            style={{
              width: `${cssWidth}px`,
              height: `${cssHeight}px`,
              touchAction: overlayTouchAction,
              pointerEvents: penCanvasInteractive ? 'auto' : 'none',
            }}
          />

          {/* Layer 5: Japanese Text Annotations */}
          <div className="pointer-events-none absolute inset-0 z-[4] overflow-visible">
            {page.texts.map((ann) => (
              <TextAnnotationItem
                key={ann.id}
                annotation={ann}
                canvasWidth={cssWidth}
                canvasHeight={cssHeight}
                zoom={zoom}
                userRotation={page.rotation}
                isSelected={selectedTextId === ann.id}
                isEditing={editingTextId === ann.id}
                interactive={textInteractive}
                onSelect={() => {
                  onActivatePage(page.id);
                  onSelectMask(null);
                  onSelectText(ann.id);
                }}
                onStartEdit={() => {
                  onActivatePage(page.id);
                  onSelectMask(null);
                  onStartEditText(ann.id);
                }}
                onEndEdit={(finalText) => onEndEditText(page.id, ann.id, finalText)}
                onChangeText={(text) => onUpdateText(page.id, ann.id, { text }, false)}
                onToggleBackground={() =>
                  onUpdateText(
                    page.id,
                    ann.id,
                    {
                      backgroundColor:
                        ann.backgroundColor && ann.backgroundColor !== 'transparent'
                          ? 'transparent'
                          : '#ffffff',
                    },
                    true,
                  )
                }
                onCommitMove={(nx, ny) => onUpdateText(page.id, ann.id, { nx, ny }, true)}
                onDelete={() => onDeleteText(page.id, ann.id)}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs font-medium text-slate-400">
          ページ {pageNumber}
        </div>
      )}
    </div>
  );
});

export interface ScrollRequest {
  pageId: string;
  nonce: number;
  behavior?: ScrollBehavior;
}

interface PageCanvasProps {
  pages: PageItem[];
  sources: Record<string, SourcePdf>;
  activePageId: string | null;
  activePageIndex: number;
  scrollRequest: ScrollRequest | null;
  zoom: number;
  fitMode: FitMode;
  compactPadding?: boolean;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  drawingSettings: DrawingSettings;
  selectedTextId: string | null;
  editingTextId: string | null;
  selectedMaskId: string | null;
  onActivePageChange: (pageId: string) => void;
  onSelectText: (id: string | null) => void;
  onStartEditText: (id: string) => void;
  onEndEditText: (pageId: string, id: string, finalText?: string) => void;
  onSelectMask: (id: string | null) => void;
  onAddMask: (pageId: string, mask: MaskAnnotation) => void;
  onUpdateMask: (
    pageId: string,
    maskId: string,
    patch: Partial<Omit<MaskAnnotation, 'id'>>,
    recordHistory?: boolean,
  ) => void;
  onDeleteMask: (pageId: string, maskId: string) => void;
  onAddStroke: (pageId: string, stroke: Stroke) => void;
  onEraseStrokes: (pageId: string, strokeIds: string[]) => void;
  onAddText: (pageId: string, annotation: TextAnnotation) => void;
  onUpdateText: (
    pageId: string,
    textId: string,
    patch: Partial<Omit<TextAnnotation, 'id'>>,
    recordHistory?: boolean,
  ) => void;
  onDeleteText: (pageId: string, textId: string) => void;
  onPrevPage: () => void;
  onNextPage: () => void;
}

interface ZoomAnchor {
  pageId: string;
  relX: number;
  relY: number;
  focalX: number;
  focalY: number;
}

export function PageCanvas({
  pages,
  sources,
  activePageId,
  activePageIndex,
  scrollRequest,
  zoom,
  fitMode,
  compactPadding = false,
  viewportRef,
  drawingSettings,
  selectedTextId,
  editingTextId,
  selectedMaskId,
  onActivePageChange,
  onSelectText,
  onStartEditText,
  onEndEditText,
  onSelectMask,
  onAddMask,
  onUpdateMask,
  onDeleteMask,
  onAddStroke,
  onEraseStrokes,
  onAddText,
  onUpdateText,
  onDeleteText,
  onPrevPage,
  onNextPage,
}: PageCanvasProps) {
  const pageElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const programmaticScrollUntilRef = useRef<number>(0);
  const programmaticTargetTopRef = useRef<number | null>(null);
  const zoomAdjustingUntilRef = useRef<number>(0);
  const isPinchingRef = useRef<boolean>(false);
  const prevZoomRef = useRef<number>(zoom);
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null);
  const activePageIdRef = useRef(activePageId);
  activePageIdRef.current = activePageId;
  const pagesRef = useRef(pages);
  pagesRef.current = pages;

  const [nearPageIds, setNearPageIds] = useState<Set<string>>(() => new Set());

  const captureZoomAnchor = useCallback(
    (focalClientX?: number, focalClientY?: number) => {
      const viewport = viewportRef.current;
      if (!viewport) return;

      const rect = viewport.getBoundingClientRect();
      const focalX =
        focalClientX !== undefined
          ? Math.max(0, Math.min(viewport.clientWidth, focalClientX - rect.left))
          : viewport.clientWidth / 2;
      const focalY =
        focalClientY !== undefined
          ? Math.max(0, Math.min(viewport.clientHeight, focalClientY - rect.top))
          : viewport.clientHeight / 2;

      const contentX = viewport.scrollLeft + focalX;
      const contentY = viewport.scrollTop + focalY;

      let targetId: string | null = null;
      let targetEl: HTMLDivElement | null = null;
      let bestDist = Infinity;

      for (const p of pagesRef.current) {
        const el = pageElementsRef.current.get(p.id);
        if (!el) continue;
        const top = el.offsetTop;
        const bottom = top + el.offsetHeight;
        if (contentY >= top && contentY <= bottom) {
          targetId = p.id;
          targetEl = el;
          break;
        }
        const dist = Math.min(Math.abs(contentY - top), Math.abs(contentY - bottom));
        if (dist < bestDist) {
          bestDist = dist;
          targetId = p.id;
          targetEl = el;
        }
      }

      if (!targetId || !targetEl) return;
      const relX =
        targetEl.offsetWidth > 0
          ? Math.max(0, Math.min(1, (contentX - targetEl.offsetLeft) / targetEl.offsetWidth))
          : 0.5;
      const relY =
        targetEl.offsetHeight > 0
          ? Math.max(0, Math.min(1, (contentY - targetEl.offsetTop) / targetEl.offsetHeight))
          : 0.5;

      zoomAnchorRef.current = {
        pageId: targetId,
        relX,
        relY,
        focalX,
        focalY,
      };
    },
    [viewportRef],
  );

  // Capture pinch / Ctrl+Wheel focal point BEFORE usePinchZoom updates zoom
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const onTouchStartCapture = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        isPinchingRef.current = true;
        captureZoomAnchor(midX, midY);
      }
    };

    const onTouchMoveCapture = (e: TouchEvent) => {
      if (e.touches.length === 2 && isPinchingRef.current && zoomAnchorRef.current) {
        const rect = viewport.getBoundingClientRect();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        zoomAnchorRef.current.focalX = Math.max(
          0,
          Math.min(viewport.clientWidth, midX - rect.left),
        );
        zoomAnchorRef.current.focalY = Math.max(
          0,
          Math.min(viewport.clientHeight, midY - rect.top),
        );
      }
    };

    const onTouchEndCapture = (e: TouchEvent) => {
      if (e.touches.length < 2 && isPinchingRef.current) {
        isPinchingRef.current = false;
        zoomAdjustingUntilRef.current = Date.now() + 180;
        requestAnimationFrame(() => captureZoomAnchor());
      }
    };

    const onWheelCapture = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        captureZoomAnchor(e.clientX, e.clientY);
      }
    };

    viewport.addEventListener('touchstart', onTouchStartCapture, { capture: true, passive: true });
    viewport.addEventListener('touchmove', onTouchMoveCapture, { capture: true, passive: true });
    viewport.addEventListener('touchend', onTouchEndCapture, { capture: true, passive: true });
    viewport.addEventListener('touchcancel', onTouchEndCapture, { capture: true, passive: true });
    viewport.addEventListener('wheel', onWheelCapture, { capture: true, passive: true });

    return () => {
      viewport.removeEventListener('touchstart', onTouchStartCapture, true);
      viewport.removeEventListener('touchmove', onTouchMoveCapture, true);
      viewport.removeEventListener('touchend', onTouchEndCapture, true);
      viewport.removeEventListener('touchcancel', onTouchEndCapture, true);
      viewport.removeEventListener('wheel', onWheelCapture, true);
    };
  }, [viewportRef, captureZoomAnchor]);

  // Synchronously restore scroll position right after zoom updates page dimensions (before paint!)
  // so zooming in or out NEVER jumps to a different page on iPad or PC.
  useLayoutEffect(() => {
    if (prevZoomRef.current === zoom) return;
    prevZoomRef.current = zoom;

    const viewport = viewportRef.current;
    if (!viewport) return;

    const anchor = zoomAnchorRef.current;
    const anchorPageId =
      anchor && pageElementsRef.current.has(anchor.pageId)
        ? anchor.pageId
        : activePageIdRef.current ?? pagesRef.current[0]?.id ?? null;
    if (!anchorPageId) return;

    const targetEl = pageElementsRef.current.get(anchorPageId);
    if (!targetEl) return;

    const centerInFitPage = fitMode === 'page' && !isPinchingRef.current;
    const relX = centerInFitPage ? 0.5 : (anchor?.relX ?? 0.5);
    const relY = centerInFitPage ? 0.5 : (anchor?.relY ?? 0.5);
    const focalX = centerInFitPage
      ? viewport.clientWidth / 2
      : (anchor?.focalX ?? viewport.clientWidth / 2);
    const focalY = centerInFitPage
      ? viewport.clientHeight / 2
      : (anchor?.focalY ?? viewport.clientHeight / 2);

    const maxScrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);

    const nextTop = Math.max(
      0,
      Math.min(maxScrollTop, targetEl.offsetTop + relY * targetEl.offsetHeight - focalY),
    );
    const nextLeft = Math.max(
      0,
      Math.min(maxScrollLeft, targetEl.offsetLeft + relX * targetEl.offsetWidth - focalX),
    );

    zoomAdjustingUntilRef.current = Date.now() + 200;
    programmaticTargetTopRef.current = null;
    viewport.scrollTop = nextTop;
    viewport.scrollLeft = nextLeft;

    if (centerInFitPage) {
      zoomAnchorRef.current = {
        pageId: anchorPageId,
        relX: 0.5,
        relY: 0.5,
        focalX: viewport.clientWidth / 2,
        focalY: viewport.clientHeight / 2,
      };
    }
  }, [zoom, fitMode, viewportRef]);

  const registerPageElement = useCallback((pageId: string, el: HTMLDivElement | null) => {
    const map = pageElementsRef.current;
    const prev = map.get(pageId);
    if (prev && prev !== el && observerRef.current) {
      observerRef.current.unobserve(prev);
    }
    if (el) {
      map.set(pageId, el);
      observerRef.current?.observe(el);
    } else {
      map.delete(pageId);
    }
  }, []);

  // Virtualize canvas rendering: keep viewport + ~1.5 screen heights above & below mounted
  useEffect(() => {
    const root = viewportRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        setNearPageIds((prev) => {
          let changed = false;
          const next = new Set(prev);
          for (const entry of entries) {
            const pageId = (entry.target as HTMLElement).dataset.pageId;
            if (!pageId) continue;
            if (entry.isIntersecting) {
              if (!next.has(pageId)) {
                next.add(pageId);
                changed = true;
              }
            } else if (next.has(pageId)) {
              next.delete(pageId);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      },
      {
        root,
        rootMargin: '140% 0px 140% 0px',
        threshold: 0,
      },
    );

    observerRef.current = observer;
    for (const el of pageElementsRef.current.values()) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, [viewportRef, pages.length]);

  // Imperatively scroll to requested page (sidebar click, prev/next pill, wheel, arrow keys, or insert)
  useEffect(() => {
    if (!scrollRequest) return;
    const viewport = viewportRef.current;
    const targetEl = pageElementsRef.current.get(scrollRequest.pageId);
    if (!viewport || !targetEl) return;

    const behavior = scrollRequest.behavior ?? 'smooth';
    const maxScrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    const rawTargetTop = Math.max(
      0,
      targetEl.offsetTop - Math.max(0, (viewport.clientHeight - targetEl.offsetHeight) / 2),
    );
    const targetTop = Math.min(maxScrollTop, rawTargetTop);

    programmaticTargetTopRef.current = targetTop;
    programmaticScrollUntilRef.current = Date.now() + (behavior === 'smooth' ? 900 : 120);
    zoomAnchorRef.current = {
      pageId: scrollRequest.pageId,
      relX: 0.5,
      relY: 0.5,
      focalX: viewport.clientWidth / 2,
      focalY: viewport.clientHeight / 2,
    };

    viewport.scrollTo({ top: targetTop, behavior });
  }, [scrollRequest, viewportRef]);

  // Continuously update activePageId as user swipes/scrolls vertically through pages
  const handleViewportScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const viewport = viewportRef.current;
      if (!viewport) return;

      // Ignore synthetic scroll events triggered by zoom anchoring or active pinch gestures
      if (isPinchingRef.current || Date.now() < zoomAdjustingUntilRef.current) {
        return;
      }

      if (programmaticTargetTopRef.current !== null) {
        const arrived = Math.abs(viewport.scrollTop - programmaticTargetTopRef.current) <= 4;
        if (arrived || Date.now() >= programmaticScrollUntilRef.current) {
          programmaticTargetTopRef.current = null;
        } else {
          return;
        }
      }

      // Keep center anchor fresh for toolbar (+/- / fit) zoom actions
      captureZoomAnchor();

      if (pages.length <= 1) return;

      const viewportCenterY = viewport.scrollTop + viewport.clientHeight / 2;
      let closestId: string | null = null;
      let closestDist = Infinity;

      for (const p of pages) {
        const el = pageElementsRef.current.get(p.id);
        if (!el) continue;
        const pageCenterY = el.offsetTop + el.offsetHeight / 2;
        const dist = Math.abs(pageCenterY - viewportCenterY);
        if (dist < closestDist) {
          closestDist = dist;
          closestId = p.id;
        }
      }

      if (closestId && closestId !== activePageIdRef.current) {
        onActivePageChange(closestId);
      }
    });
  }, [viewportRef, pages, onActivePageChange, captureZoomAnchor]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const totalPages = pages.length;

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-slate-200/80">
      <div
        ref={viewportRef}
        data-testid="continuous-scroll-viewport"
        onScroll={handleViewportScroll}
        onTouchStart={() => {
          programmaticTargetTopRef.current = null;
        }}
        className={`touch-scroll-viewport relative flex-1 overflow-auto ${
          compactPadding ? 'px-2 py-2' : 'px-3 py-3 sm:px-4 sm:py-4'
        }`}
      >
        <div
          className={`mx-auto flex flex-col items-center gap-3 sm:gap-4 ${
            totalPages === 1 ? 'min-h-full justify-center' : ''
          }`}
        >
          {pages.map((page, idx) => {
            const shouldRender =
              nearPageIds.has(page.id) ||
              Math.abs(idx - activePageIndex) <= 1;

            return (
              <SinglePageStage
                key={page.id}
                page={page}
                source={sources[page.sourceId]}
                pageNumber={idx + 1}
                zoom={zoom}
                shouldRender={shouldRender}
                drawingSettings={drawingSettings}
                selectedTextId={selectedTextId}
                editingTextId={editingTextId}
                selectedMaskId={selectedMaskId}
                onActivatePage={onActivePageChange}
                onSelectText={onSelectText}
                onStartEditText={onStartEditText}
                onEndEditText={onEndEditText}
                onSelectMask={onSelectMask}
                onAddMask={onAddMask}
                onUpdateMask={onUpdateMask}
                onDeleteMask={onDeleteMask}
                onAddStroke={onAddStroke}
                onEraseStrokes={onEraseStrokes}
                onAddText={onAddText}
                onUpdateText={onUpdateText}
                onDeleteText={onDeleteText}
                registerPageElement={registerPageElement}
              />
            );
          })}
        </div>
      </div>

      {/* Bottom Floating Page Navigation Pill (shows current scrolled page + quick jump) */}
      {totalPages > 1 && (
        <div className="safe-bottom pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex justify-center">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-slate-300/80 bg-white/85 px-2 py-0.5 shadow-md backdrop-blur-xs transition-opacity hover:bg-white">
            <button
              type="button"
              onClick={onPrevPage}
              disabled={activePageIndex <= 0}
              aria-label="前のページ"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-30"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <span
              data-testid="page-indicator"
              className="px-2 text-xs font-semibold tabular-nums text-slate-700"
            >
              {activePageIndex + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={onNextPage}
              disabled={activePageIndex >= totalPages - 1}
              aria-label="次のページ"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-30"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
