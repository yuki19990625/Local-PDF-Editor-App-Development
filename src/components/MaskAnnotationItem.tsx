import { useRef, useState } from 'react';
import { GripHorizontal, Trash2 } from 'lucide-react';
import type { MaskAnnotation, RotationDegrees } from '../types/pdf';
import { canonicalToDisplay, displayToCanonical } from '../utils/coordinates';

export const MASK_COLORS = [
  { label: '白', value: '#ffffff' },
  { label: 'オフホワイト', value: '#fafaf9' },
  { label: 'クリーム', value: '#fefce8' },
  { label: '薄グレー', value: '#f1f5f9' },
];

interface MaskAnnotationItemProps {
  mask: MaskAnnotation;
  canvasWidth: number;
  canvasHeight: number;
  userRotation: RotationDegrees;
  isSelected: boolean;
  interactive: boolean;
  onSelect: () => void;
  onCommitRect: (rect: { nx: number; ny: number; nw: number; nh: number }) => void;
  onChangeColor: (color: string) => void;
  onDelete: () => void;
}

export function MaskAnnotationItem({
  mask,
  canvasWidth,
  canvasHeight,
  userRotation,
  isSelected,
  interactive,
  onSelect,
  onCommitRect,
  onChangeColor,
  onDelete,
}: MaskAnnotationItemProps) {
  const p1 = canonicalToDisplay(mask.nx, mask.ny, userRotation);
  const p2 = canonicalToDisplay(mask.nx + mask.nw, mask.ny + mask.nh, userRotation);

  const baseLeft = Math.min(p1.dx, p2.dx) * canvasWidth;
  const baseTop = Math.min(p1.dy, p2.dy) * canvasHeight;
  const baseWidth = Math.max(10, Math.abs(p2.dx - p1.dx) * canvasWidth);
  const baseHeight = Math.max(10, Math.abs(p2.dy - p1.dy) * canvasHeight);

  const [previewBox, setPreviewBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const gestureRef = useRef<{
    mode: 'move' | 'resize';
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origLeft: number;
    origTop: number;
    origWidth: number;
    origHeight: number;
    moved: boolean;
  } | null>(null);

  const left = previewBox ? previewBox.left : baseLeft;
  const top = previewBox ? previewBox.top : baseTop;
  const width = previewBox ? previewBox.width : baseWidth;
  const height = previewBox ? previewBox.height : baseHeight;

  const showControlsBelow = top < 52;

  const commitDisplayBox = (box: {
    left: number;
    top: number;
    width: number;
    height: number;
  }) => {
    const dx1 = Math.max(0, Math.min(1, box.left / canvasWidth));
    const dy1 = Math.max(0, Math.min(1, box.top / canvasHeight));
    const dx2 = Math.max(0, Math.min(1, (box.left + box.width) / canvasWidth));
    const dy2 = Math.max(0, Math.min(1, (box.top + box.height) / canvasHeight));

    const c1 = displayToCanonical(dx1, dy1, userRotation);
    const c2 = displayToCanonical(dx2, dy2, userRotation);

    const nx = Math.min(c1.nx, c2.nx);
    const ny = Math.min(c1.ny, c2.ny);
    const nw = Math.max(0.01, Math.abs(c2.nx - c1.nx));
    const nh = Math.max(0.01, Math.abs(c2.ny - c1.ny));

    onCommitRect({ nx, ny, nw, nh });
  };

  const startGesture = (mode: 'move' | 'resize', e: React.PointerEvent) => {
    if (!interactive) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    gestureRef.current = {
      mode,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origLeft: baseLeft,
      origTop: baseTop,
      origWidth: baseWidth,
      origHeight: baseHeight,
      moved: false,
    };
  };

  const moveGesture = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const ox = e.clientX - g.startClientX;
    const oy = e.clientY - g.startClientY;
    if (Math.abs(ox) > 2 || Math.abs(oy) > 2) {
      g.moved = true;
    }

    if (g.mode === 'move') {
      const nextLeft = Math.max(0, Math.min(canvasWidth - g.origWidth, g.origLeft + ox));
      const nextTop = Math.max(0, Math.min(canvasHeight - g.origHeight, g.origTop + oy));
      setPreviewBox({
        left: nextLeft,
        top: nextTop,
        width: g.origWidth,
        height: g.origHeight,
      });
    } else {
      const nextW = Math.max(14, Math.min(canvasWidth - g.origLeft, g.origWidth + ox));
      const nextH = Math.max(12, Math.min(canvasHeight - g.origTop, g.origHeight + oy));
      setPreviewBox({
        left: g.origLeft,
        top: g.origTop,
        width: nextW,
        height: nextH,
      });
    }
  };

  const endGesture = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    e.stopPropagation();
    gestureRef.current = null;
    if (g.moved && previewBox) {
      commitDisplayBox(previewBox);
    }
    setPreviewBox(null);
  };

  return (
    <div
      data-testid="mask-annotation-item"
      style={{
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
        backgroundColor: mask.color || '#ffffff',
        pointerEvents: interactive ? 'auto' : 'none',
      }}
      onPointerDown={(e) => startGesture('move', e)}
      onPointerMove={moveGesture}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      className={`absolute touch-none select-none ${
        interactive ? 'cursor-move' : ''
      } ${
        isSelected
          ? 'z-20 ring-2 ring-blue-500 ring-offset-1'
          : interactive
            ? 'z-10 hover:ring-1 hover:ring-blue-400/80'
            : 'z-10'
      }`}
    >
      {/* Floating controls for selected whiteout mask */}
      {interactive && isSelected && (
        <div
          className={`absolute left-0 z-30 flex w-max items-center gap-1 rounded-lg border border-slate-300 bg-white/95 px-1.5 py-0.5 shadow-md backdrop-blur-xs ${
            showControlsBelow ? 'top-full mt-2' : 'bottom-full mb-2'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onPointerDown={(e) => startGesture('move', e)}
            onPointerMove={moveGesture}
            onPointerUp={endGesture}
            onPointerCancel={endGesture}
            title="ドラッグして移動"
            aria-label="修正テープを移動"
            className="inline-flex h-8 w-8 cursor-grab items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 active:cursor-grabbing touch-none"
          >
            <GripHorizontal className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-0.5 px-0.5">
            {MASK_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={`塗り色: ${c.label}`}
                aria-label={`修正テープの色 ${c.label}`}
                onClick={() => onChangeColor(c.value)}
                className={`inline-flex h-7 w-7 items-center justify-center rounded-md ${
                  mask.color.toLowerCase() === c.value.toLowerCase()
                    ? 'bg-blue-50 ring-2 ring-blue-500'
                    : 'hover:bg-slate-100'
                }`}
              >
                <span
                  className="h-4 w-4 rounded-sm border border-slate-400/70"
                  style={{ backgroundColor: c.value }}
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onDelete}
            title="修正テープを削除 (Delete)"
            aria-label="修正テープを削除"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Bottom-right resize handle (touch-friendly for iPad & PC) */}
      {interactive && isSelected && (
        <div
          data-testid="mask-resize-handle"
          role="slider"
          aria-label="修正テープのサイズを変更"
          aria-valuenow={Math.round(width)}
          tabIndex={-1}
          title="ドラッグしてサイズ変更"
          onPointerDown={(e) => startGesture('resize', e)}
          onPointerMove={moveGesture}
          onPointerUp={endGesture}
          onPointerCancel={endGesture}
          className="absolute -right-2.5 -bottom-2.5 z-30 flex h-7 w-7 cursor-nwse-resize items-center justify-center touch-none"
        >
          <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-blue-600 shadow-sm" />
        </div>
      )}
    </div>
  );
}
