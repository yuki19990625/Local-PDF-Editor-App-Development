import { useRef, useState } from 'react';
import { FileUp, Lock, ShieldCheck, Layers, PenTool } from 'lucide-react';

interface EmptyDropZoneProps {
  onFilesSelected: (files: FileList | File[]) => void;
  isLoading: boolean;
}

export function EmptyDropZone({ onFilesSelected, isLoading }: EmptyDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center p-6 sm:p-10">
      <div className="w-full max-w-2xl">
        <div className="mb-6 flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-medium text-emerald-800 shadow-xs">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            完全ローカル処理・ファイルは外部サーバーへ一切送信されません
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-all sm:p-14 ${
            isDragOver
              ? 'border-blue-500 bg-blue-50/80 shadow-lg'
              : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/80 shadow-sm'
          }`}
        >
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md transition-transform group-hover:scale-105">
            <FileUp className="h-8 w-8" />
          </div>

          <h1 className="mb-2 text-2xl font-bold tracking-tight text-slate-900">
            PDFファイルをドロップ、または選択
          </h1>
          <p className="mb-6 max-w-md text-sm leading-relaxed text-slate-600">
            複数のPDFをまとめて読み込んで結合できます。処理はすべて端末のブラウザ内メモリで完結するため、機密文書や個人情報を含む書類も安心して編集できます。
          </p>

          <button
            type="button"
            disabled={isLoading}
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50"
          >
            <FileUp className="h-5 w-5" />
            {isLoading ? '読み込み中...' : 'PDFファイルを選択（複数可）'}
          </button>

          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onFilesSelected(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>

        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-slate-800">ゼロ通信設計</p>
              <p className="mt-0.5 text-xs text-slate-500">
                外部CDN・API不使用。オフラインでも完全に動作。
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <Layers className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
            <div>
              <p className="text-sm font-semibold text-slate-800">自在なページ編集</p>
              <p className="mt-0.5 text-xs text-slate-500">
                結合・並べ替え・90度回転・削除・分割抽出に対応。
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <PenTool className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <p className="text-sm font-semibold text-slate-800">PC・iPad両対応</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Apple Pencil最適化＆44px以上の押しやすいUI。
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
