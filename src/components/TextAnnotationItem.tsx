import { useEffect, useRef, useState } from 'react';
import { GripHorizontal, Trash2 } from 'lucide-react';
import type { RotationDegrees, TextAnnotation } from '../types/pdf';
import { canonicalToDisplay, displayToCanonical } from '../utils/coordinates';

const TEXT_FONT_FAMILY =
  '"LocalJapaneseFont", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
const TEXT_LINE_HEIGHT = 1.35;

interface TextAnnotationItemProps {
  annotation: TextAnnotation;
  canvasWidth: number;
  canvasHeight: number;
  zoom: number;
  userRotation: RotationDegrees;
  isSelected: boolean;
  isEditing: boolean;
  interactive: boolean;
  onSelect: () => void;
  onStartEdit: () => void;
  onEndEdit: (finalText?: string) => void;
  onChangeText: (text: string) => void;
  onToggleBackground: () => void;
  onCommitMove: (nx: number, ny: number) => void;
  onDelete: () => void;
}

export function TextAnnotationItem({
  annotation,
  canvasWidth,
  canvasHeight,
  zoom,
  userRotation,
  isSelected,
  isEditing,
  interactive,
  onSelect,
  onStartEdit,
  onEndEdit,
  onChangeText,
  onToggleBackground,
  onCommitMove,
  onDelete,
}: TextAnnotationItemProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const [localText, setLocalText] = useState(annotation.text);
  const dragStartRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origLeftPx: number;
    origTopPx: number;
    moved: boolean;
  } | null>(null);
  const isComposingRef = useRef(false);
  const editStartedAtRef = useRef<number>(0);

  useEffect(() => {
    if (!isComposingRef.current) {
      setLocalText(annotation.text);
    }
  }, [annotation.text]);

  const { dx, dy } = canonicalToDisplay(annotation.nx, annotation.ny, userRotation);
  const baseLeft = dx * canvasWidth;
  const baseTop = dy * canvasHeight;
  const left = dragOffset ? baseLeft + dragOffset.x : baseLeft;
  const top = dragOffset ? baseTop + dragOffset.y : baseTop;

  const fontSizePx = Math.max(8, annotation.fontSize * zoom);
  const showControlsBelow = top < 52;

  useEffect(() => {
    if (isEditing) {
      editStartedAtRef.current = Date.now();
      const raf = requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isEditing]);

  const handlePointerDownDrag = (e: React.PointerEvent) => {
    if (!interactive || isEditing) return;
    e.stopPropagation();
    onSelect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origLeftPx: baseLeft,
      origTopPx: baseTop,
      moved: false,
    };
  };

  const handlePointerMoveDrag = (e: React.PointerEvent) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const ox = e.clientX - drag.startClientX;
    const oy = e.clientY - drag.startClientY;
    if (Math.abs(ox) > 3 || Math.abs(oy) > 3) {
      drag.moved = true;
    }
    setDragOffset({ x: ox, y: oy });
  };

  const handlePointerUpDrag = (e: React.PointerEvent) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragStartRef.current = null;

    if (drag.moved && dragOffset) {
      const nextDisplayX = Math.max(
        0.01,
        Math.min(0.96, (drag.origLeftPx + dragOffset.x) / canvasWidth),
      );
      const nextDisplayY = Math.max(
        0.01,
        Math.min(0.96, (drag.origTopPx + dragOffset.y) / canvasHeight),
      );
      const { nx, ny } = displayToCanonical(nextDisplayX, nextDisplayY, userRotation);
      onCommitMove(nx, ny);
    }
    setDragOffset(null);
  };

  const sharedTypographyStyle: React.CSSProperties = {
    fontSize: `${fontSizePx}px`,
    lineHeight: TEXT_LINE_HEIGHT,
    color: annotation.color,
    fontFamily: TEXT_FONT_FAMILY,
    letterSpacing: '0px',
    padding: 0,
    margin: 0,
    border: 0,
  };

  const maxBoxWidthPx = Math.max(
    80,
    userRotation === 90
      ? canvasHeight - top - 8
      : userRotation === 180
        ? left - 8
        : userRotation === 270
          ? top - 8
          : canvasWidth - left - 8,
  );

  return (
    <div
      data-testid="text-annotation-container"
      style={{
        left: `${left}px`,
        top: `${top}px`,
        transform: userRotation !== 0 ? `rotate(${userRotation}deg)` : undefined,
        transformOrigin: 'top left',
        pointerEvents: interactive ? 'auto' : 'none',
      }}
      className={`absolute z-10 ${isSelected ? 'z-20' : ''}`}
      onPointerDown={(e) => {
        if (interactive) e.stopPropagation();
      }}
    >
      {/* Floating controls positioned OUTSIDE layout flow so text never shifts */}
      {interactive && isSelected && (
        <div
          className={`absolute left-0 z-30 flex w-max items-center gap-1 rounded-lg border border-slate-300 bg-white/95 px-1.5 py-0.5 shadow-md backdrop-blur-xs ${
            showControlsBelow ? 'top-full mt-2' : 'bottom-full mb-2'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onPointerDown={handlePointerDownDrag}
            onPointerMove={handlePointerMoveDrag}
            onPointerUp={handlePointerUpDrag}
            onPointerCancel={handlePointerUpDrag}
            title="ドラッグして移動"
            aria-label="テキストを移動"
            className="inline-flex h-8 w-8 cursor-grab items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 active:cursor-grabbing touch-none"
          >
            <GripHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onToggleBackground}
            title={
              annotation.backgroundColor && annotation.backgroundColor !== 'transparent'
                ? '背景を透明に切り替え'
                : '背景を白塗りに切り替え（元の文字を隠して上書き）'
            }
            aria-label="テキストの背景色を切り替え"
            className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-semibold transition-colors ${
              annotation.backgroundColor && annotation.backgroundColor !== 'transparent'
                ? 'border-blue-300 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span
              className={`h-3.5 w-3.5 rounded-xs border border-slate-400 ${
                annotation.backgroundColor && annotation.backgroundColor !== 'transparent'
                  ? 'bg-white'
                  : 'bg-[linear-gradient(135deg,#fff_45%,#ef4444_45%,#ef4444_55%,#fff_55%)]'
              }`}
            />
            <span>
              {annotation.backgroundColor && annotation.backgroundColor !== 'transparent'
                ? '白背景'
                : '透明'}
            </span>
          </button>

          {isEditing ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const finalVal = textareaRef.current?.value ?? localText;
                isComposingRef.current = false;
                onEndEdit(finalVal);
              }}
              className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              完了
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartEdit}
              className="rounded-md px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              編集
            </button>
          )}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onDelete}
            title="テキストを削除 (Delete)"
            aria-label="テキストを削除"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      )}

      {isEditing ? (
        /* Grid mirror-sizer keeps 0.00px geometry difference between editing and committed text */
        <div
          style={{
            maxWidth: `${maxBoxWidthPx}px`,
            backgroundColor:
              annotation.backgroundColor && annotation.backgroundColor !== 'transparent'
                ? annotation.backgroundColor
                : 'rgba(255, 255, 255, 0.85)',
            boxShadow:
              annotation.backgroundColor && annotation.backgroundColor !== 'transparent'
                ? `0 0 0 2px ${annotation.backgroundColor}`
                : undefined,
          }}
          className="inline-grid align-top rounded-[2px] ring-2 ring-blue-500 ring-offset-2"
        >
          <span
            aria-hidden="true"
            style={{
              ...sharedTypographyStyle,
              minWidth: `${Math.max(96, fontSizePx * 5)}px`,
            }}
            className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words"
          >
            {(localText || 'テキストを入力...') + '\u200b'}
          </span>
          <textarea
            ref={textareaRef}
            data-testid="text-annotation-input"
            lang="ja"
            value={localText}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              isComposingRef.current = false;
              const val = e.currentTarget.value;
              setLocalText(val);
              onChangeText(val);
            }}
            onChange={(e) => {
              const val = e.target.value;
              setLocalText(val);
              if (!isComposingRef.current) {
                onChangeText(val);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !isComposingRef.current) {
                e.preventDefault();
                onEndEdit(e.currentTarget.value);
              }
            }}
            onBlur={(e) => {
              if (Date.now() - editStartedAtRef.current < 180) {
                textareaRef.current?.focus();
                return;
              }
              isComposingRef.current = false;
              onEndEdit(e.currentTarget.value);
            }}
            placeholder="テキストを入力..."
            rows={1}
            style={sharedTypographyStyle}
            className="col-start-1 row-start-1 block h-full w-full resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent outline-none"
          />
        </div>
      ) : (
        <div
          data-testid="text-annotation-display"
          onPointerDown={handlePointerDownDrag}
          onPointerMove={handlePointerMoveDrag}
          onPointerUp={handlePointerUpDrag}
          onPointerCancel={handlePointerUpDrag}
          onDoubleClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            onStartEdit();
          }}
          style={{
            ...sharedTypographyStyle,
            maxWidth: `${maxBoxWidthPx}px`,
            backgroundColor:
              annotation.backgroundColor && annotation.backgroundColor !== 'transparent'
                ? annotation.backgroundColor
                : undefined,
            boxShadow:
              annotation.backgroundColor && annotation.backgroundColor !== 'transparent'
                ? `0 0 0 2px ${annotation.backgroundColor}`
                : undefined,
          }}
          className={`block whitespace-pre-wrap break-words rounded-[2px] select-none touch-none ${
            interactive ? 'cursor-move' : ''
          } ${
            isSelected
              ? 'ring-2 ring-blue-500 ring-offset-2'
              : interactive
                ? 'hover:ring-1 hover:ring-blue-300 hover:ring-offset-1'
                : ''
          }`}
        >
          {annotation.text}
        </div>
      )}
    </div>
  );
}
