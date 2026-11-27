import { useRef } from 'react';
import {
  ChevronUp,
  Download,
  FilePlus2,
  FileX2,
  Maximize2,
  MoveHorizontal,
  PanelLeft,
  Pin,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scissors,
  ShieldCheck,
  Trash2,
  Undo2,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type FitMode = 'page' | 'width' | 'manual';

interface TopToolbarProps {
  hasPages: boolean;
  pageCount: number;
  activePageNumber: number;
  checkedCount: number;
  isOffline: boolean;
  sidebarOpen: boolean;
  topBarAutoHide: boolean;
  fitMode: FitMode;
  onToggleSidebar: () => void;
  onToggleTopBarAutoHide: () => void;
  onAddFiles: (files: FileList | File[]) => void;
  onOpenInsertModal: () => void;
  onReplaceFiles: (files: FileList | File[]) => void;
  onCloseDocument: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onDeletePage: () => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitPage: () => void;
  onFitWidth: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSplit: () => void;
  onOpenExport: () => void;
}

export function TopToolbar({
  hasPages,
  pageCount,
  activePageNumber,
  checkedCount,
  isOffline,
  sidebarOpen,
  topBarAutoHide,
  fitMode,
  onToggleSidebar,
  onToggleTopBarAutoHide,
  onAddFiles,
  onOpenInsertModal,
  onReplaceFiles,
  onCloseDocument,
  onRotateLeft,
  onRotateRight,
  onDeletePage,
  zoom,
  onZoomIn,
  onZoomOut,
  onFitPage,
  onFitWidth,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenSplit,
  onOpenExport,
}: TopToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  return (
    <header className="safe-top z-30 flex flex-wrap items-center justify-center gap-2 border-b border-slate-200 bg-white/98 px-3 py-1.5 shadow-xs backdrop-blur-xs">
      {/* Left: Title + Sidebar toggle + File Actions */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <div className="flex items-center gap-1.5 pr-0.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold tracking-tight text-white shadow-xs">
            PDF
          </div>
          <div className="hidden 2xl:block">
            <div className="text-sm font-bold leading-tight text-slate-900">LocalPDF Studio</div>
            <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              {isOffline ? (
                <>
                  <WifiOff className="h-3 w-3" />
                  オフライン稼働中
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3 w-3" />
                  完全ローカル処理
                </>
              )}
            </div>
          </div>
        </div>

        {hasPages && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={sidebarOpen ? 'サイドバーを閉じる' : 'サイドバーを開く'}
            aria-label={sidebarOpen ? 'サイドバーを閉じる' : 'サイドバーを開く'}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border transition-colors ${
              sidebarOpen
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <PanelLeft className="h-5 w-5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (hasPages) {
              onOpenInsertModal();
            } else {
              fileInputRef.current?.click();
            }
          }}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 active:bg-slate-100"
          title={hasPages ? '任意のページ位置にPDFを挿入・結合' : 'PDFファイルを開く'}
          aria-label={hasPages ? 'PDFを挿入・結合' : 'PDFを開く'}
        >
          <FilePlus2 className="h-4 w-4 shrink-0 text-blue-600" />
          <span className="hidden lg:inline">{hasPages ? '挿入・結合' : 'PDFを開く'}</span>
        </button>

        {hasPages && (
          <>
            <button
              type="button"
              onClick={() => replaceInputRef.current?.click()}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 active:bg-slate-100"
              title="別のPDFファイルに変更（差し替え）"
              aria-label="PDFを変更"
            >
              <RefreshCw className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="hidden lg:inline">変更</span>
            </button>

            <button
              type="button"
              onClick={onCloseDocument}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              title="PDFを閉じて選択画面に戻る"
              aria-label="PDFを閉じる"
            >
              <FileX2 className="h-4 w-4 shrink-0" />
              <span className="hidden xl:inline">閉じる</span>
            </button>
          </>
        )}

        <input
          ref={fileInputRef}
          data-testid="add-pdf-input"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onAddFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <input
          ref={replaceInputRef}
          data-testid="replace-pdf-input"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onReplaceFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
      </div>

      {/* Center: Undo/Redo + Rotate/Delete + Zoom & Fit */}
      {hasPages && (
        <>
          <div className="hidden h-6 w-px bg-slate-200 xl:block" aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-center gap-1">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="元に戻す (Ctrl+Z)"
              aria-label="元に戻す"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white disabled:opacity-35"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="やり直す (Ctrl+Y)"
              aria-label="やり直す"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white disabled:opacity-35"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={onRotateLeft}
              title="左に90度回転"
              aria-label="左に90度回転"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onRotateRight}
              title="右に90度回転"
              aria-label="右に90度回転"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onDeletePage}
              title="現在のページを削除"
              aria-label="現在のページを削除"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-rose-600 transition-colors hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={onZoomOut}
              title="縮小"
              aria-label="縮小"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-[46px] px-0.5 text-center text-xs font-semibold tabular-nums text-slate-700">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={onZoomIn}
              title="拡大"
              aria-label="拡大"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onFitPage}
              aria-pressed={fitMode === 'page'}
              title="1ページを画面いっぱいに表示"
              aria-label="1ページ全体表示"
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md transition-colors ${
                fitMode === 'page'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onFitWidth}
              aria-pressed={fitMode === 'width'}
              title="画面幅に合わせる"
              aria-label="画面幅に合わせる"
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md transition-colors ${
                fitMode === 'width'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <MoveHorizontal className="h-4 w-4" />
            </button>
          </div>

          <span className="hidden px-1.5 text-xs font-medium tabular-nums text-slate-500 2xl:inline">
            {activePageNumber} / {pageCount}
          </span>
        </div>
        </>
      )}

      {/* Right: Split/Extract + Export/Compress + Auto-hide Top Bar toggle */}
      {hasPages && (
        <>
          <div className="hidden h-6 w-px bg-slate-200 xl:block" aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSplit}
            title="ページ範囲またはチェック済みページを別PDFとして抽出"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
          >
            <Scissors className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">分割・抽出</span>
            {checkedCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-bold text-white">
                {checkedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 active:bg-blue-800"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>書き出し・圧縮</span>
          </button>

          <button
            type="button"
            onClick={onToggleTopBarAutoHide}
            aria-pressed={topBarAutoHide}
            title={
              topBarAutoHide
                ? '上のツールバーを常に表示（固定）にする'
                : '上のツールバーを自動で隠して画面いっぱいに表示する'
            }
            aria-label={topBarAutoHide ? '上のツールバーを固定表示' : '上のツールバーを隠す'}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              topBarAutoHide
                ? 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {topBarAutoHide ? (
              <>
                <Pin className="h-4 w-4 shrink-0" />
                <span className="hidden md:inline">固定</span>
              </>
            ) : (
              <>
                <ChevronUp className="h-4 w-4 shrink-0" />
                <span className="hidden md:inline">隠す</span>
              </>
            )}
          </button>
          </div>
        </>
      )}
    </header>
  );
}
