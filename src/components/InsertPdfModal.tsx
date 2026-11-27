import { useRef, useState } from 'react';
import { FilePlus2, FileUp, X } from 'lucide-react';

interface InsertPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  pageCount: number;
  activePageIndex: number;
  isLoading: boolean;
  onInsertFiles: (files: FileList | File[], insertIndex: number) => Promise<void>;
}

export function InsertPdfModal({
  isOpen,
  onClose,
  pageCount,
  activePageIndex,
  isLoading,
  onInsertFiles,
}: InsertPdfModalProps) {
  const safeActive = Math.max(0, Math.min(pageCount - 1, activePageIndex));
  const [insertIndex, setInsertIndex] = useState<number>(() =>
    Math.min(pageCount, safeActive + 1),
  );
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const formatPositionLabel = (idx: number): string => {
    if (idx <= 0) return '先頭（1ページ目の前）';
    if (idx >= pageCount) return `末尾（${pageCount}ページ目の後）`;
    return `${idx}ページ目 と ${idx + 1}ページ目 の間`;
  };

  const handleFiles = async (files: FileList | File[]) => {
    await onInsertFiles(files, insertIndex);
    onClose();
  };

  const presets = [
    { label: `P${safeActive + 1} の前`, index: safeActive },
    { label: `P${safeActive + 1} の後ろ`, index: safeActive + 1 },
    { label: '先頭', index: 0 },
    { label: '末尾', index: pageCount },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="insert-pdf-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <FilePlus2 className="h-5 w-5" />
            </div>
            <div>
              <h2 id="insert-pdf-modal-title" className="text-base font-bold text-slate-900">
                PDFを挿入・結合
              </h2>
              <p className="text-xs text-slate-500">
                任意のページの間に別のPDFファイルを挿入できます（全{pageCount}ページ）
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
          {/* Quick presets */}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-700">クイック位置指定</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {presets.map((p) => {
                const active = insertIndex === p.index;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setInsertIndex(p.index)}
                    className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-all ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-500'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exact gap dropdown (0 .. pageCount) */}
          <div>
            <label
              htmlFor="insert-position-select"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              挿入する位置を選択
            </label>
            <select
              id="insert-position-select"
              data-testid="insert-position-select"
              value={insertIndex}
              onChange={(e) => setInsertIndex(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            >
              {Array.from({ length: pageCount + 1 }, (_, idx) => (
                <option key={idx} value={idx}>
                  {formatPositionLabel(idx)}
                </option>
              ))}
            </select>
          </div>

          {/* Drop zone / file picker */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragOver(true);
            }}
            onDragLeave={(e) => {
              e.stopPropagation();
              setIsDragOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragOver(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                handleFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
              isDragOver
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40'
            }`}
          >
            <FileUp className="mb-2 h-8 w-8 text-blue-600" />
            <p className="text-sm font-bold text-slate-800">
              「{formatPositionLabel(insertIndex)}」に挿入するPDFを選択
            </p>
            <p className="mt-1 text-xs text-slate-500">
              クリック／タップで選択、またはここにPDFをドロップ（複数可）
            </p>
            <button
              type="button"
              disabled={isLoading}
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              <FilePlus2 className="h-4 w-4" />
              {isLoading ? '読み込み中...' : 'PDFファイルを選択して挿入'}
            </button>

            <input
              ref={fileInputRef}
              data-testid="insert-modal-file-input"
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-5 py-3 rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            キャンセル
          </button>
        </div>
      </div>
    </div>
  );
}
