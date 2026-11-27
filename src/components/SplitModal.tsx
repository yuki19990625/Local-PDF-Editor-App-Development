import { useMemo, useState } from 'react';
import { CheckSquare, Download, FileOutput, Scissors, X } from 'lucide-react';
import type { PageItem, SourcePdf } from '../types/pdf';
import { parsePageRange } from '../utils/pageRange';
import {
  downloadPdfBytes,
  exportPdfLossless,
  formatFileSize,
} from '../utils/pdfExporter';

interface SplitModalProps {
  isOpen: boolean;
  onClose: () => void;
  pages: PageItem[];
  sources: Record<string, SourcePdf>;
  activePageIndex: number;
  onExportSuccess: (message: string) => void;
}

export function SplitModal({
  isOpen,
  onClose,
  pages,
  sources,
  activePageIndex,
  onExportSuccess,
}: SplitModalProps) {
  const checkedIndices = useMemo(
    () =>
      pages
        .map((p, i) => (p.selectedForExtract ? i : -1))
        .filter((idx) => idx >= 0),
    [pages],
  );

  const [mode, setMode] = useState<'checked' | 'range'>(() =>
    checkedIndices.length > 0 ? 'checked' : 'range',
  );
  const [rangeInput, setRangeInput] = useState(() =>
    pages.length > 1 ? `1-${Math.min(pages.length, 2)}` : '1',
  );
  const [filename, setFilename] = useState(() => {
    const base = pages[0]?.sourceName.replace(/\.pdf$/i, '') || 'document';
    return `${base}_extracted.pdf`;
  });
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const rangeResult = useMemo(
    () => parsePageRange(rangeInput, pages.length),
    [rangeInput, pages.length],
  );

  if (!isOpen) return null;

  const targetIndices = mode === 'checked' ? checkedIndices : rangeResult.indices;
  const canExport =
    !isExporting &&
    targetIndices.length > 0 &&
    (mode === 'checked' || rangeResult.error === null);

  const applyPreset = (preset: 'current' | 'firstHalf' | 'secondHalf' | 'odd' | 'even') => {
    setMode('range');
    const n = pages.length;
    if (preset === 'current') {
      setRangeInput(`${activePageIndex + 1}`);
    } else if (preset === 'firstHalf') {
      const mid = Math.max(1, Math.ceil(n / 2));
      setRangeInput(mid === 1 ? '1' : `1-${mid}`);
    } else if (preset === 'secondHalf') {
      const start = Math.min(n, Math.ceil(n / 2) + 1);
      setRangeInput(start === n ? `${n}` : `${start}-${n}`);
    } else if (preset === 'odd') {
      const list = Array.from({ length: n }, (_, i) => i + 1).filter((p) => p % 2 === 1);
      setRangeInput(list.join(', '));
    } else {
      const list = Array.from({ length: n }, (_, i) => i + 1).filter((p) => p % 2 === 0);
      setRangeInput(list.length > 0 ? list.join(', ') : '1');
    }
  };

  const handleExtract = async () => {
    if (!canExport) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const selectedPages = targetIndices.map((idx) => pages[idx]).filter(Boolean);
      const bytes = await exportPdfLossless(selectedPages, sources);
      const outName = filename.trim() || 'extracted.pdf';
      downloadPdfBytes(bytes, outName);
      onExportSuccess(
        `${selectedPages.length}ページを抽出して書き出しました (${formatFileSize(bytes.byteLength)})`,
      );
      onClose();
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : '抽出PDFの書き出しに失敗しました。',
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="split-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Scissors className="h-5 w-5" />
            </div>
            <div>
              <h2 id="split-modal-title" className="text-base font-bold text-slate-900">
                PDF分割・ページ抽出
              </h2>
              <p className="text-xs text-slate-500">
                指定したページのみを注釈ごと別PDFとして保存（全{pages.length}ページ）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Mode tabs */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('checked')}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
                mode === 'checked'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckSquare className="h-4 w-4 text-blue-600" />
              チェック済み ({checkedIndices.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('range')}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
                mode === 'range'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileOutput className="h-4 w-4 text-indigo-600" />
              ページ範囲指定
            </button>
          </div>

          {mode === 'checked' ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              {checkedIndices.length > 0 ? (
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    チェック済みの {checkedIndices.length} ページを抽出します
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    対象ページ: {checkedIndices.map((i) => i + 1).join(', ')}
                  </p>
                </div>
              ) : (
                <div className="text-sm text-slate-600">
                  <p className="font-medium text-slate-800">
                    チェックされたページがありません。
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    左のサムネイル一覧でチェックを入れるか、「ページ範囲指定」タブから範囲を入力してください。
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="split-range-input"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  抽出するページ範囲（例: 1-3, 5）
                </label>
                <input
                  id="split-range-input"
                  type="text"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="例: 1-3, 5"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
                {rangeResult.error ? (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">
                    {rangeResult.error}
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700">
                    抽出対象: {rangeResult.indices.map((i) => i + 1).join(', ')} ページ（計{' '}
                    {rangeResult.indices.length} ページ）
                  </p>
                )}
              </div>

              {/* Quick range presets */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset('current')}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  現在ページ ({activePageIndex + 1})
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('firstHalf')}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  前半
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('secondHalf')}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  後半
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('odd')}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  奇数ページ
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('even')}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  偶数ページ
                </button>
              </div>
            </div>
          )}

          {/* Output filename */}
          <div>
            <label
              htmlFor="split-filename-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              出力ファイル名
            </label>
            <input
              id="split-filename-input"
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {exportError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {exportError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={handleExtract}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-45"
          >
            <Download className="h-4 w-4" />
            {isExporting
              ? '抽出中...'
              : `${targetIndices.length}ページを別PDFで保存`}
          </button>
        </div>
      </div>
    </div>
  );
}
