import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  FilePlus2,
  GripVertical,
  PenTool,
  RotateCw,
  Scissors,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { PageItem, SourcePdf } from '../types/pdf';
import { normalizeRotation } from '../utils/coordinates';
import {
  drawMaskAnnotationOnCanvas,
  drawStrokeOnCanvas,
  drawTextAnnotationOnCanvas,
} from '../utils/strokeRender';

interface ThumbnailCardProps {
  page: PageItem;
  source: SourcePdf | undefined;
  index: number;
  total: number;
  isActive: boolean;
  onSelect: () => void;
  onToggleExtract: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRotate: () => void;
  onDelete: () => void;
  onDragStart: (index: number) => void;
  onDragOver: (index: number) => void;
  onDragEnd: () => void;
  isDragTarget: boolean;
}

function ThumbnailCard({
  page,
  source,
  index,
  total,
  isActive,
  onSelect,
  onToggleExtract,
  onMoveUp,
  onMoveDown,
  onRotate,
  onDelete,
  onDragStart,
  onDragOver,
  onDragEnd,
  isDragTarget,
}: ThumbnailCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!source || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const renderThumb = async () => {
      try {
        const pdfPage = await source.pdfjsDoc.getPage(page.sourcePageIndex + 1);
        if (cancelled) return;

        const totalRot = normalizeRotation(page.intrinsicRotation + page.rotation);
        const unscaled = pdfPage.getViewport({ scale: 1, rotation: totalRot });
        const targetWidth = 160;
        const scale = targetWidth / unscaled.width;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderScale = scale * dpr;
        const viewport = pdfPage.getViewport({ scale: renderScale, rotation: totalRot });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(unscaled.width * scale)}px`;
        canvas.style.height = `${Math.floor(unscaled.height * scale)}px`;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = pdfPage.render({
          canvasContext: ctx,
          viewport,
        });
        await renderTask.promise;
        if (cancelled) return;

        // Draw miniature annotation previews on thumbnail
        for (const m of page.masks) {
          drawMaskAnnotationOnCanvas(ctx, m, canvas.width, canvas.height, page.rotation);
        }
        const highlighters = page.strokes.filter((s) => s.tool === 'highlighter');
        if (highlighters.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'multiply';
          for (const s of highlighters) {
            drawStrokeOnCanvas(ctx, s, canvas.width, canvas.height, renderScale, page.rotation);
          }
          ctx.restore();
        }
        for (const s of page.strokes.filter((st) => st.tool === 'pen')) {
          drawStrokeOnCanvas(ctx, s, canvas.width, canvas.height, renderScale, page.rotation);
        }
        for (const t of page.texts) {
          drawTextAnnotationOnCanvas(ctx, t, canvas.width, canvas.height, renderScale, page.rotation);
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          console.error('Thumbnail render error:', err);
        }
      }
    };

    renderThumb();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [
    source,
    page.sourcePageIndex,
    page.intrinsicRotation,
    page.rotation,
    page.masks,
    page.strokes,
    page.texts,
  ]);

  const annotationCount = page.masks.length + page.strokes.length + page.texts.length;

  return (
    <div
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver(index);
      }}
      onDragEnd={onDragEnd}
      onClick={onSelect}
      className={`group relative flex flex-col rounded-xl border p-2.5 transition-all cursor-pointer ${
        isActive
          ? 'border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/20'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      } ${isDragTarget ? 'border-t-4 border-t-blue-600' : ''}`}
    >
      {/* Header row with extract checkbox + drag grip + page number */}
      <div className="mb-2 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExtract();
            }}
            aria-label={`ページ${index + 1}を抽出対象に選択`}
            aria-pressed={page.selectedForExtract}
            title="抽出対象としてチェック"
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors ${
              page.selectedForExtract
                ? 'text-indigo-600 bg-indigo-50'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
            }`}
          >
            {page.selectedForExtract ? (
              <CheckSquare className="h-4 w-4" />
            ) : (
              <Square className="h-4 w-4" />
            )}
          </button>
          <GripVertical className="h-4 w-4 shrink-0 text-slate-400 cursor-grab active:cursor-grabbing" />
          <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-md bg-slate-800 px-1.5 text-[11px] font-bold text-white tabular-nums">
            {index + 1}
          </span>
          <span className="truncate text-[11px] text-slate-500" title={page.sourceName}>
            {page.sourceName}
          </span>
        </div>
        {annotationCount > 0 && (
          <span
            title={`注釈 ${annotationCount} 件`}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700"
          >
            <PenTool className="h-2.5 w-2.5" />
            {annotationCount}
          </span>
        )}
      </div>

      {/* Canvas preview */}
      <div className="mx-auto flex items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white shadow-xs">
        <canvas ref={canvasRef} className="block max-w-full" />
      </div>

      {/* Action buttons (touch-friendly for iPad) */}
      <div
        className="mt-2 flex items-center justify-between gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={index === 0}
            title="上へ移動"
            aria-label={`ページ${index + 1}を上へ移動`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={index === total - 1}
            title="下へ移動"
            aria-label={`ページ${index + 1}を下へ移動`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRotate}
            title="右に90度回転"
            aria-label={`ページ${index + 1}を回転`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="ページを削除"
            aria-label={`ページ${index + 1}を削除`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface InsertDividerProps {
  insertIndex: number;
  label: string;
  ariaLabel: string;
  onClickInsert: (index: number) => void;
  onDropFiles: (files: FileList, index: number) => void;
}

function InsertDivider({
  insertIndex,
  label,
  ariaLabel,
  onClickInsert,
  onDropFiles,
}: InsertDividerProps) {
  const [isFileDragOver, setIsFileDragOver] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          setIsFileDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        setIsFileDragOver(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          setIsFileDragOver(false);
          onDropFiles(e.dataTransfer.files, insertIndex);
        }
      }}
      className="py-0.5"
    >
      <button
        type="button"
        data-testid={`insert-pdf-at-${insertIndex}`}
        onClick={() => onClickInsert(insertIndex)}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border border-dashed px-2 text-[11px] font-semibold transition-all ${
          isFileDragOver
            ? 'border-blue-500 bg-blue-100 text-blue-800 shadow-xs'
            : 'border-slate-300/90 bg-white/70 text-slate-500 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700'
        }`}
      >
        <FilePlus2 className="h-3.5 w-3.5 shrink-0" />
        <span>{isFileDragOver ? 'ここにドロップして挿入' : label}</span>
      </button>
    </div>
  );
}

export interface SidebarFollowRequest {
  pageId: string;
  nonce: number;
}

interface ThumbnailSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  pages: PageItem[];
  sources: Record<string, SourcePdf>;
  activePageId: string | null;
  followRequest: SidebarFollowRequest | null;
  onSelectPage: (id: string) => void;
  onToggleExtract: (id: string) => void;
  onSetAllExtract: (selected: boolean) => void;
  onOpenSplitModal: () => void;
  onInsertFilesAt: (files: FileList | File[], insertIndex: number) => void;
  onReorder: (from: number, to: number) => void;
  onMovePage: (id: string, dir: -1 | 1) => void;
  onRotatePage: (id: string) => void;
  onDeletePage: (id: string) => void;
}

export function ThumbnailSidebar({
  isOpen,
  onClose,
  pages,
  sources,
  activePageId,
  followRequest,
  onSelectPage,
  onToggleExtract,
  onSetAllExtract,
  onOpenSplitModal,
  onInsertFilesAt,
  onReorder,
  onMovePage,
  onRotatePage,
  onDeletePage,
}: ThumbnailSidebarProps) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const insertFileInputRef = useRef<HTMLInputElement>(null);
  const pendingInsertIndexRef = useRef<number>(0);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const cardElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());

  // Scroll the left thumbnail list ONLY when triggered by right-side page sliding/navigation
  useEffect(() => {
    if (!isOpen || !followRequest) return;
    const container = listContainerRef.current;
    const cardEl = cardElementsRef.current.get(followRequest.pageId);
    if (!container || !cardEl) return;

    const containerRect = container.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const margin = 20;
    const isAbove = cardRect.top < containerRect.top + margin;
    const isBelow = cardRect.bottom > containerRect.bottom - margin;

    if (isAbove || isBelow) {
      const targetScrollTop =
        container.scrollTop +
        (cardRect.top - containerRect.top) -
        (container.clientHeight - cardRect.height) / 2;
      container.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior: 'smooth',
      });
    }
  }, [isOpen, followRequest]);

  if (!isOpen) return null;

  const checkedCount = pages.filter((p) => p.selectedForExtract).length;
  const allChecked = pages.length > 0 && checkedCount === pages.length;

  const triggerInsertAt = (index: number) => {
    pendingInsertIndexRef.current = index;
    insertFileInputRef.current?.click();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[1px] lg:hidden"
        onClick={onClose}
      />

      <aside className="fixed inset-y-0 left-0 z-50 flex w-68 flex-col border-r border-slate-200 bg-slate-50 shadow-2xl lg:static lg:z-10 lg:shadow-none">
        <input
          ref={insertFileInputRef}
          data-testid="sidebar-insert-pdf-input"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onInsertFilesAt(e.target.files, pendingInsertIndexRef.current);
              e.target.value = '';
            }
          }}
        />

        <div className="safe-top flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            ページ一覧 ({pages.length})
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSetAllExtract(!allChecked)}
              className="rounded-md px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              {allChecked ? '選択解除' : '全選択'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="サイドバーを閉じる"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Checked pages quick extract bar */}
        {checkedCount > 0 && (
          <div className="flex items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-50 px-3 py-2">
            <span className="text-xs font-semibold text-indigo-800">
              {checkedCount}ページ選択中
            </span>
            <button
              type="button"
              onClick={onOpenSplitModal}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Scissors className="h-3.5 w-3.5" />
              抽出
            </button>
          </div>
        )}

        <div
          ref={listContainerRef}
          data-testid="thumbnail-list-scroll"
          className="flex-1 space-y-2 overflow-y-auto p-3"
        >
          {/* Insert before first page */}
          <InsertDivider
            insertIndex={0}
            label="先頭にPDFを挿入"
            ariaLabel="先頭にPDFを挿入"
            onClickInsert={triggerInsertAt}
            onDropFiles={(files, idx) => onInsertFilesAt(files, idx)}
          />

          {pages.map((page, index) => (
            <Fragment key={page.id}>
              <div
                ref={(el) => {
                  if (el) {
                    cardElementsRef.current.set(page.id, el);
                  } else {
                    cardElementsRef.current.delete(page.id);
                  }
                }}
                data-thumb-page-number={index + 1}
              >
                <ThumbnailCard
                  page={page}
                  source={sources[page.sourceId]}
                  index={index}
                  total={pages.length}
                  isActive={page.id === activePageId}
                  onSelect={() => onSelectPage(page.id)}
                  onToggleExtract={() => onToggleExtract(page.id)}
                  onMoveUp={() => onMovePage(page.id, -1)}
                  onMoveDown={() => onMovePage(page.id, 1)}
                  onRotate={() => onRotatePage(page.id)}
                  onDelete={() => onDeletePage(page.id)}
                  onDragStart={(idx) => setDragFrom(idx)}
                  onDragOver={(idx) => setDragOverIdx(idx)}
                  onDragEnd={() => {
                    if (dragFrom !== null && dragOverIdx !== null && dragFrom !== dragOverIdx) {
                      onReorder(dragFrom, dragOverIdx);
                    }
                    setDragFrom(null);
                    setDragOverIdx(null);
                  }}
                  isDragTarget={dragFrom !== null && dragOverIdx === index && dragFrom !== index}
                />
              </div>

              <InsertDivider
                insertIndex={index + 1}
                label={
                  index < pages.length - 1
                    ? `P${index + 1}とP${index + 2}の間に挿入`
                    : '末尾にPDFを追加'
                }
                ariaLabel={
                  index < pages.length - 1
                    ? `ページ${index + 1}とページ${index + 2}の間にPDFを挿入`
                    : '末尾にPDFを追加'
                }
                onClickInsert={triggerInsertAt}
                onDropFiles={(files, idx) => onInsertFilesAt(files, idx)}
              />
            </Fragment>
          ))}
        </div>
      </aside>
    </>
  );
}
