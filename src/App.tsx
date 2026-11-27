import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, FileUp, X } from 'lucide-react';
import { DrawingToolbar } from './components/DrawingToolbar';
import { EmptyDropZone } from './components/EmptyDropZone';
import { ExportModal } from './components/ExportModal';
import { InsertPdfModal } from './components/InsertPdfModal';
import { PageCanvas } from './components/PageCanvas';
import type { ScrollRequest } from './components/PageCanvas';
import { SplitModal } from './components/SplitModal';
import { ThumbnailSidebar } from './components/ThumbnailSidebar';
import type { SidebarFollowRequest } from './components/ThumbnailSidebar';
import { TopToolbar } from './components/TopToolbar';
import type { FitMode } from './components/TopToolbar';
import { usePdfDocument } from './hooks/usePdfDocument';
import { usePinchZoom } from './hooks/usePinchZoom';
import type { DrawingSettings } from './types/pdf';
import { getDisplayDimensions } from './utils/coordinates';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3.5;

const DEFAULT_DRAWING_SETTINGS: DrawingSettings = {
  tool: 'select',
  penColor: '#111827',
  penWidth: 3.2,
  highlighterColor: '#fde047',
  highlighterWidth: 18,
  maskColor: '#ffffff',
  textColor: '#111827',
  textBackgroundColor: 'transparent',
  textSize: 16,
  penOnlyMode: true,
};

export default function App() {
  const {
    sources,
    pages,
    activePage,
    activePageIndex,
    activePageId,
    isLoading,
    error,
    canUndo,
    canRedo,
    setActivePageId,
    addPdfFiles,
    replacePdfFiles,
    clearDocument,
    reorderPages,
    movePage,
    rotatePage,
    deletePage,
    addMaskAnnotation,
    updateMaskAnnotation,
    deleteMaskAnnotation,
    addStroke,
    eraseStrokes,
    addTextAnnotation,
    updateTextAnnotation,
    deleteTextAnnotation,
    togglePageExtract,
    setAllPagesExtract,
    undo,
    redo,
    clearError,
  } = usePdfDocument();

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false,
  );
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<FitMode>('page');
  const [topBarAutoHide, setTopBarAutoHide] = useState(true);
  const [topBarPeeking, setTopBarPeeking] = useState(false);
  const [scrollRequest, setScrollRequest] = useState<ScrollRequest | null>(null);
  const [sidebarFollowRequest, setSidebarFollowRequest] = useState<SidebarFollowRequest | null>(
    null,
  );
  const [drawingSettings, setDrawingSettings] = useState<DrawingSettings>(DEFAULT_DRAWING_SETTINGS);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [insertModalOpen, setInsertModalOpen] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [toast, setToast] = useState<string | null>(null);
  const [isGlobalDragOver, setIsGlobalDragOver] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const topChromeRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const scrollNonceRef = useRef(0);
  const sidebarFollowNonceRef = useRef(0);
  const wheelAccumRef = useRef(0);
  const lastWheelTurnAtRef = useRef(0);
  const wheelResetTimerRef = useRef<number | null>(null);

  // Live refs for instant, continuous wheel & keyboard page navigation without listener teardown
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const activePageIndexRef = useRef(Math.max(0, activePageIndex));
  activePageIndexRef.current = Math.max(0, activePageIndex);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const fitModeRef = useRef(fitMode);
  fitModeRef.current = fitMode;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = splitModalOpen || exportModalOpen || insertModalOpen || closeConfirmOpen;

  const triggerSidebarFollow = useCallback((pageId: string) => {
    setSidebarFollowRequest({
      pageId,
      nonce: ++sidebarFollowNonceRef.current,
    });
  }, []);

  const navigateToPage = useCallback(
    (
      pageId: string,
      behavior: ScrollBehavior = 'smooth',
      options?: { followSidebar?: boolean },
    ) => {
      const idx = pagesRef.current.findIndex((p) => p.id === pageId);
      if (idx >= 0) {
        activePageIndexRef.current = idx;
      }
      setActivePageId(pageId);
      setScrollRequest({
        pageId,
        nonce: ++scrollNonceRef.current,
        behavior,
      });
      if (options?.followSidebar) {
        triggerSidebarFollow(pageId);
      }
    },
    [setActivePageId, triggerSidebarFollow],
  );

  // Called only when the RIGHT page viewport scrolls/slides to a different page
  const handleViewportActivePageChange = useCallback(
    (pageId: string) => {
      const idx = pagesRef.current.findIndex((p) => p.id === pageId);
      if (idx >= 0) {
        activePageIndexRef.current = idx;
      }
      setActivePageId(pageId);
      triggerSidebarFollow(pageId);
    },
    [setActivePageId, triggerSidebarFollow],
  );

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealTopBarPeek = useCallback(() => {
    clearHideTimer();
    setTopBarPeeking(true);
  }, [clearHideTimer]);

  const scheduleTopBarHide = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      setTopBarPeeking(false);
      hideTimerRef.current = null;
    }, 240);
  }, [clearHideTimer]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

  useEffect(() => {
    if (!topBarAutoHide || !topBarPeeking) return;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const chromeHeight = topChromeRef.current?.getBoundingClientRect().height ?? 140;
      if (e.clientY > chromeHeight + 12) {
        scheduleTopBarHide();
      } else {
        clearHideTimer();
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [topBarAutoHide, topBarPeeking, scheduleTopBarHide, clearHideTimer]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleManualZoom = useCallback((nextZoom: number) => {
    setFitMode('manual');
    setZoom(nextZoom);
  }, []);

  usePinchZoom({
    containerRef: viewportRef,
    zoom,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    enabled: pages.length > 0,
    onZoomChange: handleManualZoom,
  });

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 4000);
  }, []);

  // Refit based on viewport resize, sidebar, top-bar state, or active page dimensions/rotation
  const activePageBaseW = activePage?.baseWidth ?? 0;
  const activePageBaseH = activePage?.baseHeight ?? 0;
  const activePageRot = activePage?.rotation ?? 0;

  const computeAndApplyFit = useCallback(
    (mode: 'page' | 'width') => {
      if (!activePageBaseW || !activePageBaseH || !viewportRef.current) return;
      const el = viewportRef.current;
      const { width, height } = getDisplayDimensions(
        activePageBaseW,
        activePageBaseH,
        activePageRot,
      );
      if (width <= 0 || height <= 0) return;

      const pad = topBarAutoHide ? 16 : 32;
      const availW = Math.max(120, el.clientWidth - pad);
      const availH = Math.max(120, el.clientHeight - pad);

      const rawZoom =
        mode === 'page' ? Math.min(availW / width, availH / height) : availW / width;
      const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rawZoom));
      const nextZoom = Math.floor(clamped * 1000) / 1000;
      setZoom(nextZoom);
    },
    [activePageBaseW, activePageBaseH, activePageRot, topBarAutoHide],
  );

  const handleFitPage = useCallback(() => {
    setFitMode('page');
    computeAndApplyFit('page');
  }, [computeAndApplyFit]);

  const handleFitWidth = useCallback(() => {
    setFitMode('width');
    computeAndApplyFit('width');
  }, [computeAndApplyFit]);

  useEffect(() => {
    if (!activePageBaseW || !activePageBaseH || fitMode === 'manual') return;
    const el = viewportRef.current;
    if (!el) return;

    const apply = () => computeAndApplyFit(fitMode);
    const raf = requestAnimationFrame(apply);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        requestAnimationFrame(apply);
      });
      ro.observe(el);
      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
      };
    }

    window.addEventListener('resize', apply);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', apply);
    };
  }, [
    activePageBaseW,
    activePageBaseH,
    activePageRot,
    fitMode,
    sidebarOpen,
    topBarAutoHide,
    computeAndApplyFit,
  ]);

  const handleInsertFilesAt = useCallback(
    async (files: FileList | File[], insertIndex?: number) => {
      setSelectedTextId(null);
      setEditingTextId(null);
      setTopBarPeeking(false);
      const result = await addPdfFiles(files, insertIndex);
      if (!result) return;

      if (result.firstPageId && result.prevLength > 0) {
        requestAnimationFrame(() => {
          navigateToPage(result.firstPageId!, 'smooth', { followSidebar: true });
        });
      }

      const nameLabel =
        result.fileCount > 1
          ? `${result.firstName} 他${result.fileCount - 1}件`
          : result.firstName;
      if (result.prevLength === 0) {
        showToast(`「${nameLabel}」を読み込みました（${result.pageCount}ページ）`);
      } else if (result.insertedAt <= 0) {
        showToast(`先頭に「${nameLabel}」（${result.pageCount}ページ）を挿入しました`);
      } else if (result.insertedAt >= result.prevLength) {
        showToast(`末尾に「${nameLabel}」（${result.pageCount}ページ）を結合しました`);
      } else {
        showToast(
          `ページ ${result.insertedAt} と ${result.insertedAt + 1} の間に「${nameLabel}」（${result.pageCount}ページ）を挿入しました`,
        );
      }
    },
    [addPdfFiles, navigateToPage, showToast],
  );

  const handleReplaceFiles = useCallback(
    async (files: FileList | File[]) => {
      setSelectedTextId(null);
      setEditingTextId(null);
      setTopBarPeeking(false);
      const result = await replacePdfFiles(files);
      if (result) {
        setFitMode('page');
        viewportRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        const label =
          result.fileCount > 1
            ? `${result.firstName} 他${result.fileCount - 1}件`
            : result.firstName;
        showToast(`「${label}」に変更しました（${result.pageCount}ページ）`);
      }
    },
    [replacePdfFiles, showToast],
  );

  const hasAnyAnnotations = pages.some(
    (p) => p.masks.length > 0 || p.strokes.length > 0 || p.texts.length > 0,
  );

  const handleRequestCloseDocument = useCallback(() => {
    setEditingTextId(null);
    setTopBarPeeking(false);
    if (hasAnyAnnotations) {
      setCloseConfirmOpen(true);
    } else {
      clearDocument();
      setSelectedTextId(null);
      showToast('PDFを閉じました。別のファイルを選択できます。');
    }
  }, [hasAnyAnnotations, clearDocument, showToast]);

  const handleConfirmCloseDocument = useCallback(() => {
    setCloseConfirmOpen(false);
    clearDocument();
    setSelectedTextId(null);
    setEditingTextId(null);
    showToast('PDFを閉じました。別のファイルを選択できます。');
  }, [clearDocument, showToast]);

  const selectedTextOwnerPage = selectedTextId
    ? pages.find((p) => p.texts.some((t) => t.id === selectedTextId)) ?? null
    : null;

  const selectedMaskOwnerPage = selectedMaskId
    ? pages.find((p) => p.masks.some((m) => m.id === selectedMaskId)) ?? null
    : null;

  const handleDrawingSettingsChange = useCallback(
    (patch: Partial<DrawingSettings>) => {
      setDrawingSettings((prev) => ({ ...prev, ...patch }));
      if (patch.tool && patch.tool !== 'select' && patch.tool !== 'text') {
        setSelectedTextId(null);
        setEditingTextId(null);
      }
      if (patch.tool && patch.tool !== 'select' && patch.tool !== 'mask') {
        setSelectedMaskId(null);
      }
      if (selectedTextOwnerPage && selectedTextId) {
        if (patch.textColor !== undefined) {
          updateTextAnnotation(
            selectedTextOwnerPage.id,
            selectedTextId,
            { color: patch.textColor },
            true,
          );
        }
        if (patch.textSize !== undefined) {
          updateTextAnnotation(
            selectedTextOwnerPage.id,
            selectedTextId,
            { fontSize: patch.textSize },
            true,
          );
        }
        if (patch.textBackgroundColor !== undefined) {
          updateTextAnnotation(
            selectedTextOwnerPage.id,
            selectedTextId,
            { backgroundColor: patch.textBackgroundColor },
            true,
          );
        }
      }
      if (selectedMaskOwnerPage && selectedMaskId && patch.maskColor !== undefined) {
        updateMaskAnnotation(
          selectedMaskOwnerPage.id,
          selectedMaskId,
          { color: patch.maskColor },
          true,
        );
      }
    },
    [
      selectedTextOwnerPage,
      selectedTextId,
      updateTextAnnotation,
      selectedMaskOwnerPage,
      selectedMaskId,
      updateMaskAnnotation,
    ],
  );

  const handleEndEditText = useCallback(
    (pageId: string, textId: string, finalText?: string) => {
      setEditingTextId((curr) => (curr === textId ? null : curr));
      const targetPage = pages.find((p) => p.id === pageId);
      const ann = targetPage?.texts.find((t) => t.id === textId);
      const effectiveText = finalText !== undefined ? finalText : ann?.text ?? '';
      if (!effectiveText.trim()) {
        deleteTextAnnotation(pageId, textId, false);
        setSelectedTextId((curr) => (curr === textId ? null : curr));
      } else if (finalText !== undefined && ann && ann.text !== finalText) {
        updateTextAnnotation(pageId, textId, { text: finalText }, false);
      }
    },
    [pages, deleteTextAnnotation, updateTextAnnotation],
  );

  const hasMultiplePages = pages.length > 1;

  // PC mouse wheel continuous up/down page turning when 1 page fits vertically in the viewport.
  // Uses live refs so the listener is never torn down mid-scroll, enabling fluid multi-page wheel spinning.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !hasMultiplePages) return;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      if (modalOpenRef.current) return;

      const currentPages = pagesRef.current;
      if (currentPages.length <= 1) return;
      const currIdx = Math.max(0, Math.min(currentPages.length - 1, activePageIndexRef.current));
      const currPage = currentPages[currIdx];
      if (!currPage) return;

      const { height: baseDisplayH } = getDisplayDimensions(
        currPage.baseWidth,
        currPage.baseHeight,
        currPage.rotation,
      );
      const pageCssH = Math.round(baseDisplayH * zoomRef.current);
      const fitsVertically = fitModeRef.current === 'page' || pageCssH <= el.clientHeight + 4;
      if (!fitsVertically) return;

      const dy =
        e.deltaMode === 1
          ? e.deltaY * 32
          : e.deltaMode === 2
            ? e.deltaY * 400
            : e.deltaY;
      if (dy === 0) return;

      e.preventDefault();

      if (
        wheelAccumRef.current !== 0 &&
        Math.sign(dy) !== Math.sign(wheelAccumRef.current)
      ) {
        wheelAccumRef.current = 0;
      }
      wheelAccumRef.current += dy;

      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      wheelResetTimerRef.current = window.setTimeout(() => {
        wheelAccumRef.current = 0;
        wheelResetTimerRef.current = null;
      }, 220);

      // Discrete mouse wheel notches typically emit |dy| >= 50 (e.g., 100/120 on Windows),
      // whereas precision trackpads emit rapid small deltas (< 50).
      const isDiscreteWheel = Math.abs(dy) >= 50;
      const threshold = isDiscreteWheel ? 40 : 75;
      const cooldownMs = isDiscreteWheel ? 55 : 150;
      const now = Date.now();
      const elapsed = now - lastWheelTurnAtRef.current;

      if (Math.abs(wheelAccumRef.current) >= threshold && elapsed >= cooldownMs) {
        const dir = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        lastWheelTurnAtRef.current = now;

        const targetIdx = Math.max(0, Math.min(currentPages.length - 1, currIdx + dir));
        if (targetIdx !== currIdx) {
          // Use instant step during rapid continuous wheel spinning so page turns never stall
          const behavior: ScrollBehavior = elapsed < 260 ? 'auto' : 'smooth';
          navigateToPage(currentPages[targetIdx].id, behavior, { followSidebar: true });
        }
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
        wheelResetTimerRef.current = null;
      }
    };
  }, [hasMultiplePages, navigateToPage]);

  // PC keyboard shortcuts (Undo/Redo, Delete, ArrowUp/ArrowDown/PageUp/PageDown, Tools)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isEditingInput || modalOpenRef.current) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (
        (mod && e.key.toLowerCase() === 'y') ||
        (mod && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        redo();
        return;
      }
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedTextOwnerPage &&
        selectedTextId
      ) {
        e.preventDefault();
        deleteTextAnnotation(selectedTextOwnerPage.id, selectedTextId);
        setSelectedTextId(null);
        setEditingTextId(null);
        return;
      }
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedMaskOwnerPage &&
        selectedMaskId
      ) {
        e.preventDefault();
        deleteMaskAnnotation(selectedMaskOwnerPage.id, selectedMaskId);
        setSelectedMaskId(null);
        return;
      }
      if (!mod && !e.altKey) {
        const currentPages = pagesRef.current;
        if (currentPages.length > 1) {
          const currIdx = Math.max(
            0,
            Math.min(currentPages.length - 1, activePageIndexRef.current),
          );
          const behavior: ScrollBehavior = e.repeat ? 'auto' : 'smooth';
          if (e.key === 'ArrowDown' || e.key === 'PageDown') {
            e.preventDefault();
            const nextIdx = Math.min(currentPages.length - 1, currIdx + 1);
            if (nextIdx !== currIdx) {
              navigateToPage(currentPages[nextIdx].id, behavior, { followSidebar: true });
            }
            return;
          }
          if (e.key === 'ArrowUp' || e.key === 'PageUp') {
            e.preventDefault();
            const prevIdx = Math.max(0, currIdx - 1);
            if (prevIdx !== currIdx) {
              navigateToPage(currentPages[prevIdx].id, behavior, { followSidebar: true });
            }
            return;
          }
          if (e.key === 'Home') {
            e.preventDefault();
            navigateToPage(currentPages[0].id, 'smooth', { followSidebar: true });
            return;
          }
          if (e.key === 'End') {
            e.preventDefault();
            navigateToPage(currentPages[currentPages.length - 1].id, 'smooth', {
              followSidebar: true,
            });
            return;
          }
        }
        const key = e.key.toLowerCase();
        if (key === 'v') handleDrawingSettingsChange({ tool: 'select' });
        else if (key === 'p') handleDrawingSettingsChange({ tool: 'pen' });
        else if (key === 'h') handleDrawingSettingsChange({ tool: 'highlighter' });
        else if (key === 'e') handleDrawingSettingsChange({ tool: 'eraser' });
        else if (key === 'm') handleDrawingSettingsChange({ tool: 'mask' });
        else if (key === 't') handleDrawingSettingsChange({ tool: 'text' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    navigateToPage,
    selectedTextOwnerPage,
    selectedTextId,
    deleteTextAnnotation,
    selectedMaskOwnerPage,
    selectedMaskId,
    deleteMaskAnnotation,
    handleDrawingSettingsChange,
  ]);

  const handleGlobalDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsGlobalDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addPdfFiles(e.dataTransfer.files);
    }
  };

  const hasPages = pages.length > 0;
  const checkedCount = pages.filter((p) => p.selectedForExtract).length;
  const isFloatingOverlayBar = hasPages && topBarAutoHide;
  const isTopBarVisible = !isFloatingOverlayBar || topBarPeeking;

  return (
    <div
      className="relative flex h-full flex-col overflow-hidden bg-slate-100"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsGlobalDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsGlobalDragOver(false);
        }
      }}
      onDrop={handleGlobalDrop}
    >
      {/* Top-edge hover trigger strip (PC) & floating reveal tab (PC & iPad) when auto-hide is ON */}
      {isFloatingOverlayBar && !topBarPeeking && (
        <>
          <div
            data-testid="topbar-hover-zone"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') {
                revealTopBarPeek();
              }
            }}
            className="fixed inset-x-0 top-0 z-30 h-3"
          />
          <div className="safe-top pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-center">
            <button
              type="button"
              data-testid="reveal-topbar-button"
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') {
                  revealTopBarPeek();
                }
              }}
              onClick={() => {
                setTopBarAutoHide(false);
                setTopBarPeeking(false);
              }}
              aria-label="上のツールバーを表示"
              title="クリック／タップでツールバーを表示（PCは上端へカーソル移動でも自動表示）"
              className="pointer-events-auto inline-flex min-h-[30px] items-center gap-1.5 rounded-b-xl border border-t-0 border-slate-700/40 bg-slate-900/75 px-3.5 py-1 text-[11px] font-semibold text-white shadow-md backdrop-blur-xs transition-all hover:bg-slate-900"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              <span>ツールバー</span>
              <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                {activePageIndex + 1}/{pages.length}
              </span>
            </button>
          </div>
        </>
      )}

      {/* Top Toolbar + Drawing Toolbar container */}
      <div
        ref={topChromeRef}
        data-testid="top-chrome-container"
        onPointerEnter={(e) => {
          if (isFloatingOverlayBar && e.pointerType === 'mouse') {
            clearHideTimer();
          }
        }}
        onPointerLeave={(e) => {
          if (isFloatingOverlayBar && e.pointerType === 'mouse') {
            scheduleTopBarHide();
          }
        }}
        className={
          isFloatingOverlayBar
            ? `fixed inset-x-0 top-0 z-30 transition-transform duration-200 ease-out ${
                isTopBarVisible
                  ? 'translate-y-0 shadow-xl'
                  : '-translate-y-full pointer-events-none'
              }`
            : 'relative z-30 shrink-0'
        }
      >
        <TopToolbar
          hasPages={hasPages}
          pageCount={pages.length}
          activePageNumber={activePageIndex + 1}
          checkedCount={checkedCount}
          isOffline={isOffline}
          sidebarOpen={sidebarOpen}
          topBarAutoHide={topBarAutoHide}
          fitMode={fitMode}
          onToggleSidebar={() => setSidebarOpen((o) => !o)}
          onToggleTopBarAutoHide={() => {
            clearHideTimer();
            setTopBarAutoHide((prev) => {
              const next = !prev;
              setTopBarPeeking(false);
              return next;
            });
          }}
          onAddFiles={(files) => {
            handleInsertFilesAt(files);
          }}
          onOpenInsertModal={() => {
            setEditingTextId(null);
            setTopBarPeeking(false);
            setInsertModalOpen(true);
          }}
          onReplaceFiles={handleReplaceFiles}
          onCloseDocument={handleRequestCloseDocument}
          onRotateLeft={() => activePage && rotatePage(activePage.id, -90)}
          onRotateRight={() => activePage && rotatePage(activePage.id, 90)}
          onDeletePage={() => activePage && deletePage(activePage.id)}
          zoom={zoom}
          onZoomIn={() =>
            handleManualZoom(Number(Math.min(MAX_ZOOM, zoom + 0.15).toFixed(2)))
          }
          onZoomOut={() =>
            handleManualZoom(Number(Math.max(MIN_ZOOM, zoom - 0.15).toFixed(2)))
          }
          onFitPage={handleFitPage}
          onFitWidth={handleFitWidth}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={undo}
          onRedo={redo}
          onOpenSplit={() => {
            setEditingTextId(null);
            setTopBarPeeking(false);
            setSplitModalOpen(true);
          }}
          onOpenExport={() => {
            setEditingTextId(null);
            setTopBarPeeking(false);
            setExportModalOpen(true);
          }}
        />

        {hasPages && (
          <DrawingToolbar
            settings={drawingSettings}
            onChange={handleDrawingSettingsChange}
          />
        )}
      </div>

      {error && (
        <div className="z-20 flex items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={clearError}
            aria-label="エラーを閉じる"
            className="rounded-md p-1 hover:bg-rose-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!hasPages ? (
        <EmptyDropZone onFilesSelected={addPdfFiles} isLoading={isLoading} />
      ) : (
        <main className="relative flex flex-1 overflow-hidden">
          <ThumbnailSidebar
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            pages={pages}
            sources={sources}
            activePageId={activePageId}
            followRequest={sidebarFollowRequest}
            onSelectPage={(id) => {
              setSelectedTextId(null);
              setEditingTextId(null);
              // Left sidebar click intentionally does NOT scroll/yank the sidebar itself
              navigateToPage(id, 'smooth', { followSidebar: false });
              if (window.innerWidth < 1024) {
                setSidebarOpen(false);
              }
            }}
            onToggleExtract={togglePageExtract}
            onSetAllExtract={setAllPagesExtract}
            onOpenSplitModal={() => {
              setEditingTextId(null);
              setTopBarPeeking(false);
              setSplitModalOpen(true);
            }}
            onInsertFilesAt={(files, idx) => {
              handleInsertFilesAt(files, idx);
            }}
            onReorder={reorderPages}
            onMovePage={movePage}
            onRotatePage={(id) => rotatePage(id, 90)}
            onDeletePage={deletePage}
          />

          <PageCanvas
            pages={pages}
            sources={sources}
            activePageId={activePageId}
            activePageIndex={Math.max(0, activePageIndex)}
            scrollRequest={scrollRequest}
            zoom={zoom}
            fitMode={fitMode}
            compactPadding={topBarAutoHide}
            viewportRef={viewportRef}
            drawingSettings={drawingSettings}
            selectedTextId={selectedTextId}
            editingTextId={editingTextId}
            selectedMaskId={selectedMaskId}
            onActivePageChange={handleViewportActivePageChange}
            onSelectText={(id) => {
              setSelectedTextId(id);
              if (id === null) {
                setEditingTextId(null);
              }
            }}
            onStartEditText={(id) => {
              setSelectedTextId(id);
              setEditingTextId(id);
            }}
            onEndEditText={handleEndEditText}
            onSelectMask={setSelectedMaskId}
            onAddMask={addMaskAnnotation}
            onUpdateMask={updateMaskAnnotation}
            onDeleteMask={(pageId, maskId) => {
              deleteMaskAnnotation(pageId, maskId);
              setSelectedMaskId(null);
            }}
            onAddStroke={addStroke}
            onEraseStrokes={eraseStrokes}
            onAddText={addTextAnnotation}
            onUpdateText={updateTextAnnotation}
            onDeleteText={(pageId, textId) => {
              deleteTextAnnotation(pageId, textId);
              setSelectedTextId(null);
              setEditingTextId(null);
            }}
            onPrevPage={() => {
              if (activePageIndex > 0) {
                navigateToPage(pages[activePageIndex - 1].id, 'smooth', {
                  followSidebar: true,
                });
              }
            }}
            onNextPage={() => {
              if (activePageIndex < pages.length - 1) {
                navigateToPage(pages[activePageIndex + 1].id, 'smooth', {
                  followSidebar: true,
                });
              }
            }}
          />
        </main>
      )}

      {/* Insert / Merge PDF at arbitrary position Modal */}
      {insertModalOpen && (
        <InsertPdfModal
          isOpen={insertModalOpen}
          onClose={() => setInsertModalOpen(false)}
          pageCount={pages.length}
          activePageIndex={Math.max(0, activePageIndex)}
          isLoading={isLoading}
          onInsertFiles={handleInsertFilesAt}
        />
      )}

      {/* Split & Extract Modal */}
      {splitModalOpen && (
        <SplitModal
          isOpen={splitModalOpen}
          onClose={() => setSplitModalOpen(false)}
          pages={pages}
          sources={sources}
          activePageIndex={Math.max(0, activePageIndex)}
          onExportSuccess={showToast}
        />
      )}

      {/* Export & Compression Modal */}
      {exportModalOpen && (
        <ExportModal
          isOpen={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          pages={pages}
          sources={sources}
          onExportSuccess={showToast}
        />
      )}

      {/* Close document confirmation modal when unsaved annotations exist */}
      {closeConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setCloseConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-confirm-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <h2 id="close-confirm-title" className="text-base font-bold text-slate-900">
              現在のPDFを閉じますか？
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              現在のPDFには手書き・テキストなどの編集が含まれています。閉じると編集内容は破棄され、ファイル選択画面に戻ります。
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmCloseDocument}
                className="min-h-[44px] rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700"
              >
                閉じて選択し直す
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global drag-drop file overlay */}
      {isGlobalDragOver && hasPages && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-900/30 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-blue-500 bg-white px-10 py-8 shadow-2xl">
            <FileUp className="h-10 w-10 text-blue-600" />
            <p className="text-base font-bold text-slate-900">
              ドロップしてPDFを現在のドキュメントに結合
            </p>
          </div>
        </div>
      )}

      {/* Toast notification */}
      {toast && (
        <div className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
