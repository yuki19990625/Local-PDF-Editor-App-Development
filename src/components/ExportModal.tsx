import { useMemo, useState } from 'react';
import { Download, FileCheck2, Gauge, Minimize2, Sparkles, X } from 'lucide-react';
import type { PageItem, SourcePdf } from '../types/pdf';
import {
  downloadPdfBytes,
  estimateSourceBytes,
  exportPdfCompressed,
  exportPdfLossless,
  formatFileSize,
} from '../utils/pdfExporter';

interface CompressionPreset {
  id: 'high' | 'balanced' | 'compact';
  label: string;
  desc: string;
  dpi: number;
  quality: number;
}

const PRESETS: CompressionPreset[] = [
  {
    id: 'high',
    label: '高画質',
    desc: '印刷・詳細閲覧向け',
    dpi: 150,
    quality: 0.82,
  },
  {
    id: 'balanced',
    label: 'バランス（推奨）',
    desc: '共有・メール添付向け',
    dpi: 110,
    quality: 0.7,
  },
  {
    id: 'compact',
    label: '最小サイズ',
    desc: '軽量化を最優先',
    dpi: 72,
    quality: 0.55,
  },
];

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  pages: PageItem[];
  sources: Record<string, SourcePdf>;
  onExportSuccess: (message: string) => void;
}

export function ExportModal({
  isOpen,
  onClose,
  pages,
  sources,
  onExportSuccess,
}: ExportModalProps) {
  const [mode, setMode] = useState<'lossless' | 'compressed'>('lossless');
  const [dpi, setDpi] = useState(110);
  const [jpegQuality, setJpegQuality] = useState(0.7);
  const [filename, setFilename] = useState(() => {
    const base = pages[0]?.sourceName.replace(/\.pdf$/i, '') || 'document';
    return `${base}_edited.pdf`;
  });
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [lastResult, setLastResult] = useState<{
    bytes: number;
    mode: 'lossless' | 'compressed';
  } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const originalBytes = useMemo(
    () => estimateSourceBytes(pages, sources),
    [pages, sources],
  );

  if (!isOpen) return null;

  const handleExport = async () => {
    setIsExporting(true);
    setExportError(null);
    setProgress(null);

    try {
      let pdfBytes: Uint8Array;
      if (mode === 'lossless') {
        pdfBytes = await exportPdfLossless(pages, sources);
      } else {
        pdfBytes = await exportPdfCompressed(pages, sources, {
          dpi,
          jpegQuality,
          onProgress: (current, total) => setProgress({ current, total }),
        });
      }

      const outName = filename.trim() || 'edited.pdf';
      downloadPdfBytes(pdfBytes, outName);
      setLastResult({ bytes: pdfBytes.byteLength, mode });

      const sizeLabel = formatFileSize(pdfBytes.byteLength);
      const modeLabel = mode === 'compressed' ? `圧縮 (${dpi} DPI / ${Math.round(jpegQuality * 100)}%)` : '標準';
      onExportSuccess(`PDFを書き出しました [${modeLabel}: ${sizeLabel}]`);
    } catch (err) {
      console.error('Export error:', err);
      setExportError(
        err instanceof Error ? err.message : 'PDFの書き出しに失敗しました。',
      );
    } finally {
      setIsExporting(false);
      setProgress(null);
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
        aria-labelledby="export-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Download className="h-5 w-5" />
            </div>
            <div>
              <h2 id="export-modal-title" className="text-base font-bold text-slate-900">
                PDFを書き出し・圧縮
              </h2>
              <p className="text-xs text-slate-500">
                全{pages.length}ページ（元データ合計: {formatFileSize(originalBytes)}）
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
          {/* Output mode selection */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode('lossless')}
              className={`flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition-all ${
                mode === 'lossless'
                  ? 'border-blue-600 bg-blue-50/60'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Sparkles className="h-4 w-4 text-blue-600" />
                標準（ベクター保持）
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                元の画質・文字選択を維持し、手書き線と日本語テキストをベクター埋め込みします。
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('compressed')}
              className={`flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition-all ${
                mode === 'compressed'
                  ? 'border-blue-600 bg-blue-50/60'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Minimize2 className="h-4 w-4 text-emerald-600" />
                軽量化（圧縮書き出し）
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                解像度（DPI）とJPEG画質を指定して、スキャン文書や写真入りPDFの容量を削減します。
              </p>
            </button>
          </div>

          {/* Compression controls */}
          {mode === 'compressed' && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Gauge className="h-4 w-4 text-emerald-600" />
                画質プリセット
              </div>

              <div className="grid grid-cols-3 gap-2">
                {PRESETS.map((preset) => {
                  const active = dpi === preset.dpi && jpegQuality === preset.quality;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setDpi(preset.dpi);
                        setJpegQuality(preset.quality);
                      }}
                      className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-all ${
                        active
                          ? 'border-blue-600 bg-white text-blue-700 shadow-xs ring-1 ring-blue-500'
                          : 'border-slate-200 bg-white/70 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <span className="text-xs font-bold">{preset.label}</span>
                      <span className="mt-0.5 text-[10px] text-slate-500">{preset.desc}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3 pt-1">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label htmlFor="export-dpi-slider" className="font-semibold text-slate-700">
                      解像度 (DPI)
                    </label>
                    <span className="font-mono font-semibold text-blue-700">{dpi} DPI</span>
                  </div>
                  <input
                    id="export-dpi-slider"
                    type="range"
                    min={72}
                    max={200}
                    step={4}
                    value={dpi}
                    onChange={(e) => setDpi(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-blue-600"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label
                      htmlFor="export-quality-slider"
                      className="font-semibold text-slate-700"
                    >
                      JPEG画質
                    </label>
                    <span className="font-mono font-semibold text-blue-700">
                      {Math.round(jpegQuality * 100)}%
                    </span>
                  </div>
                  <input
                    id="export-quality-slider"
                    type="range"
                    min={35}
                    max={95}
                    step={5}
                    value={Math.round(jpegQuality * 100)}
                    onChange={(e) => setJpegQuality(Number(e.target.value) / 100)}
                    className="h-2 w-full cursor-pointer accent-blue-600"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Filename */}
          <div>
            <label
              htmlFor="export-filename-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              出力ファイル名
            </label>
            <input
              id="export-filename-input"
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {/* Progress indicator */}
          {progress && (
            <div className="space-y-1.5 rounded-xl bg-blue-50 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-blue-800">
                <span>ページを圧縮変換中...</span>
                <span>
                  {progress.current} / {progress.total}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-blue-200">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Last export result feedback */}
          {lastResult && !isExporting && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                直前の出力サイズ: <strong>{formatFileSize(lastResult.bytes)}</strong>
                {originalBytes > 0 && lastResult.bytes < originalBytes && (
                  <>
                    {' '}
                    （元データ比{' '}
                    {Math.round(((originalBytes - lastResult.bytes) / originalBytes) * 100)}% 削減）
                  </>
                )}
              </span>
            </div>
          )}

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
            閉じる
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleExport}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {isExporting
              ? '生成中...'
              : mode === 'compressed'
                ? '圧縮してPDFを保存'
                : 'PDFを保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
