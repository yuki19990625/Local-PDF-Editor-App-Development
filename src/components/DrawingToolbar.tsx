import {
  Eraser,
  Hand,
  Highlighter,
  MousePointer2,
  PenLine,
  Pencil,
  RectangleHorizontal,
  Type,
} from 'lucide-react';
import type { DrawingSettings, ToolType } from '../types/pdf';
import { MASK_COLORS } from './MaskAnnotationItem';

const PEN_COLORS = [
  { label: '黒', value: '#111827' },
  { label: '赤', value: '#dc2626' },
  { label: '青', value: '#2563eb' },
  { label: '緑', value: '#16a34a' },
  { label: 'オレンジ', value: '#ea580c' },
  { label: '紫', value: '#7c3aed' },
];

const HIGHLIGHTER_COLORS = [
  { label: '黄マーカー', value: '#fde047' },
  { label: '緑マーカー', value: '#86efac' },
  { label: 'ピンクマーカー', value: '#f9a8d4' },
  { label: '水色マーカー', value: '#7dd3fc' },
  { label: '橙マーカー', value: '#fdba74' },
];

const PEN_WIDTHS = [
  { label: '細', value: 1.8 },
  { label: '標準', value: 3.2 },
  { label: '太', value: 5.5 },
  { label: '極太', value: 9 },
];

const HIGHLIGHTER_WIDTHS = [
  { label: '細', value: 12 },
  { label: '標準', value: 18 },
  { label: '太', value: 26 },
];

const TEXT_SIZES = [12, 14, 16, 20, 24, 32];

interface DrawingToolbarProps {
  settings: DrawingSettings;
  onChange: (patch: Partial<DrawingSettings>) => void;
}

export function DrawingToolbar({ settings, onChange }: DrawingToolbarProps) {
  const tools: { id: ToolType; label: string; icon: React.ReactNode; shortcut: string }[] = [
    { id: 'select', label: '選択', icon: <MousePointer2 className="h-4 w-4" />, shortcut: 'V' },
    { id: 'pen', label: 'ペン', icon: <Pencil className="h-4 w-4" />, shortcut: 'P' },
    { id: 'highlighter', label: 'マーカー', icon: <Highlighter className="h-4 w-4" />, shortcut: 'H' },
    { id: 'eraser', label: '消しゴム', icon: <Eraser className="h-4 w-4" />, shortcut: 'E' },
    {
      id: 'mask',
      label: '修正テープ',
      icon: <RectangleHorizontal className="h-4 w-4" />,
      shortcut: 'M',
    },
    { id: 'text', label: 'テキスト', icon: <Type className="h-4 w-4" />, shortcut: 'T' },
  ];

  const isPenOrHighlighter = settings.tool === 'pen' || settings.tool === 'highlighter';
  const activeColors = settings.tool === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const activeColor =
    settings.tool === 'highlighter'
      ? settings.highlighterColor
      : settings.tool === 'text'
        ? settings.textColor
        : settings.penColor;

  return (
    <div className="z-20 flex flex-wrap items-center justify-center gap-2 border-b border-slate-200 bg-slate-50/95 px-3 py-1.5 backdrop-blur-xs">
      {/* Tool mode buttons (all >= 44px touch target) */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <div
          role="toolbar"
          aria-label="描画ツール"
          className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
        >
          {tools.map((t) => {
            const active = settings.tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange({ tool: t.id })}
                aria-pressed={active}
                title={`${t.label} (${t.shortcut})`}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t.icon}
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Color palette (Pen, Highlighter, Text) */}
        {(isPenOrHighlighter || settings.tool === 'text') && (
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1">
            {activeColors.map((c) => {
              const selected = activeColor.toLowerCase() === c.value.toLowerCase();
              return (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  aria-label={c.label}
                  onClick={() => {
                    if (settings.tool === 'highlighter') {
                      onChange({ highlighterColor: c.value });
                    } else if (settings.tool === 'text') {
                      onChange({ textColor: c.value });
                    } else {
                      onChange({ penColor: c.value });
                    }
                  }}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-transform hover:scale-105 ${
                    selected ? 'bg-slate-100 ring-2 ring-blue-500' : ''
                  }`}
                >
                  <span
                    className="h-6 w-6 rounded-full border border-slate-900/20 shadow-xs"
                    style={{ backgroundColor: c.value }}
                  />
                </button>
              );
            })}
          </div>
        )}

        {/* Whiteout Mask color presets */}
        {settings.tool === 'mask' && (
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1">
            <span className="px-1 text-xs font-medium text-slate-500">塗り色</span>
            {MASK_COLORS.map((c) => {
              const selected = settings.maskColor.toLowerCase() === c.value.toLowerCase();
              return (
                <button
                  key={c.value}
                  type="button"
                  title={`修正テープの色: ${c.label}`}
                  aria-label={`塗り色 ${c.label}`}
                  onClick={() => onChange({ maskColor: c.value })}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors ${
                    selected
                      ? 'bg-blue-50 text-blue-700 ring-2 ring-blue-500'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-sm border border-slate-400/80 shadow-2xs"
                    style={{ backgroundColor: c.value }}
                  />
                  <span className="hidden md:inline">{c.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Stroke Width selector */}
        {isPenOrHighlighter && (
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1">
            {(settings.tool === 'highlighter' ? HIGHLIGHTER_WIDTHS : PEN_WIDTHS).map((w) => {
              const currentWidth =
                settings.tool === 'highlighter' ? settings.highlighterWidth : settings.penWidth;
              const selected = currentWidth === w.value;
              return (
                <button
                  key={w.value}
                  type="button"
                  title={`太さ: ${w.label}`}
                  onClick={() =>
                    onChange(
                      settings.tool === 'highlighter'
                        ? { highlighterWidth: w.value }
                        : { penWidth: w.value },
                    )
                  }
                  className={`inline-flex min-h-[40px] min-w-[40px] flex-col items-center justify-center rounded-lg px-2 text-[11px] font-medium transition-colors ${
                    selected
                      ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-400'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className="mb-0.5 rounded-full bg-current"
                    style={{
                      width: `${Math.min(20, Math.max(4, w.value * (settings.tool === 'highlighter' ? 0.65 : 2)))}px`,
                      height: `${Math.min(10, Math.max(2, w.value * (settings.tool === 'highlighter' ? 0.35 : 1.1)))}px`,
                    }}
                  />
                  <span>{w.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Text font size & background (Transparent / White overwrite) selector */}
        {settings.tool === 'text' && (
          <>
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1">
              <span className="px-1 text-xs font-medium text-slate-500">サイズ</span>
              {TEXT_SIZES.map((sz) => {
                const selected = settings.textSize === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChange({ textSize: sz })}
                    className={`inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-lg px-1.5 text-xs font-semibold tabular-nums transition-colors ${
                      selected
                        ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-400'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1">
              <span className="px-1 text-xs font-medium text-slate-500">背景</span>
              <button
                type="button"
                aria-pressed={settings.textBackgroundColor === 'transparent'}
                onClick={() => onChange({ textBackgroundColor: 'transparent' })}
                title="背景を透明にする"
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  settings.textBackgroundColor === 'transparent'
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-400'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="h-4 w-4 rounded-xs border border-slate-400 bg-[linear-gradient(135deg,#fff_45%,#ef4444_45%,#ef4444_55%,#fff_55%)]" />
                <span>透明</span>
              </button>
              <button
                type="button"
                aria-pressed={settings.textBackgroundColor === '#ffffff'}
                onClick={() => onChange({ textBackgroundColor: '#ffffff' })}
                title="背景を白塗りにして元の文字を上書きする"
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  settings.textBackgroundColor === '#ffffff'
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-400'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="h-4 w-4 rounded-xs border border-slate-400 bg-white" />
                <span>白塗り</span>
              </button>
            </div>
          </>
        )}

        {settings.tool === 'eraser' && (
          <span className="px-2 text-xs text-slate-500">
            消したい線をなぞるとストローク単位で消去されます
          </span>
        )}
      </div>

      {/* Right: Palm Rejection (Pen-Only Mode) toggle for iPad */}
      <button
        type="button"
        onClick={() => onChange({ penOnlyMode: !settings.penOnlyMode })}
        aria-pressed={settings.penOnlyMode}
        title="ON時はスタイラスペン（およびPCマウス）のみで描画し、指タッチはスクロール・ピンチズームに割り当てます（パームリジェクション）"
        className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-all ${
          settings.penOnlyMode
            ? 'border-indigo-300 bg-indigo-50 text-indigo-800 shadow-2xs'
            : 'border-amber-300 bg-amber-50 text-amber-800'
        }`}
      >
        {settings.penOnlyMode ? (
          <>
            <PenLine className="h-4 w-4 text-indigo-600" />
            <span>ペン専用描画: ON</span>
            <span className="hidden rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] text-white xl:inline">
              指=スクロール
            </span>
          </>
        ) : (
          <>
            <Hand className="h-4 w-4 text-amber-600" />
            <span>指描画も許可: ON</span>
          </>
        )}
      </button>
    </div>
  );
}
