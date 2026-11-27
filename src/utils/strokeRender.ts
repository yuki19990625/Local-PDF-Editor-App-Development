import type {
  MaskAnnotation,
  RotationDegrees,
  Stroke,
  TextAnnotation,
} from '../types/pdf';
import { canonicalToDisplay } from './coordinates';

export function drawMaskAnnotationOnCanvas(
  ctx: CanvasRenderingContext2D,
  mask: MaskAnnotation,
  canvasWidth: number,
  canvasHeight: number,
  userRotation: RotationDegrees,
): void {
  const p1 = canonicalToDisplay(mask.nx, mask.ny, userRotation);
  const p2 = canonicalToDisplay(mask.nx + mask.nw, mask.ny + mask.nh, userRotation);
  const x = Math.min(p1.dx, p2.dx) * canvasWidth;
  const y = Math.min(p1.dy, p2.dy) * canvasHeight;
  const w = Math.abs(p2.dx - p1.dx) * canvasWidth;
  const h = Math.abs(p2.dy - p1.dy) * canvasHeight;

  ctx.save();
  ctx.fillStyle = mask.color || '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export function drawStrokeOnCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  canvasWidth: number,
  canvasHeight: number,
  scale: number,
  userRotation: RotationDegrees,
): void {
  if (stroke.points.length === 0) return;

  const pts = stroke.points.map((p) => {
    const { dx, dy } = canonicalToDisplay(p.nx, p.ny, userRotation);
    return { x: dx * canvasWidth, y: dy * canvasHeight };
  });

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.globalAlpha = stroke.opacity;
  const lineWidth = Math.max(1, stroke.width * scale);
  ctx.lineWidth = lineWidth;

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);

  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
  } else {
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  ctx.stroke();
  ctx.restore();
}

export function drawTextAnnotationOnCanvas(
  ctx: CanvasRenderingContext2D,
  ann: TextAnnotation,
  canvasWidth: number,
  canvasHeight: number,
  scale: number,
  userRotation: RotationDegrees,
): void {
  if (!ann.text.trim()) return;

  const { dx, dy } = canonicalToDisplay(ann.nx, ann.ny, userRotation);
  const px = dx * canvasWidth;
  const py = dy * canvasHeight;
  const fontSizePx = ann.fontSize * scale;
  const lineHeightPx = fontSizePx * 1.35;

  ctx.save();
  ctx.translate(px, py);
  if (userRotation !== 0) {
    ctx.rotate((userRotation * Math.PI) / 180);
  }
  ctx.font = `400 ${fontSizePx}px "LocalJapaneseFont", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif`;
  ctx.textBaseline = 'alphabetic';

  const lines = ann.text.split('\n');
  if (ann.backgroundColor && ann.backgroundColor !== 'transparent') {
    const maxLineW = lines.reduce(
      (max, line) => Math.max(max, ctx.measureText(line).width),
      fontSizePx * 0.5,
    );
    const padX = Math.max(2, fontSizePx * 0.12);
    const padY = Math.max(1, fontSizePx * 0.08);
    ctx.fillStyle = ann.backgroundColor;
    ctx.fillRect(
      -padX,
      -padY,
      maxLineW + padX * 2,
      lines.length * lineHeightPx + padY * 2,
    );
  }

  ctx.fillStyle = ann.color;

  // Match CSS line-height: 1.35 half-leading (0.175em) + JPFont ascent ratio (0.88em)
  const baselineOffsetPx = fontSizePx * 1.055;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 0, baselineOffsetPx + idx * lineHeightPx);
  });
  ctx.restore();
}

function distToSegmentSquared(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return (px - x1) * (px - x1) + (py - y1) * (py - y1);
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

/**
 * Returns true if the canonical point (nx, ny) is within eraser tolerance of the stroke.
 */
export function hitTestStroke(
  stroke: Stroke,
  nx: number,
  ny: number,
  baseWidth: number,
  baseHeight: number,
  extraTolerancePt = 10,
): boolean {
  if (stroke.points.length === 0) return false;
  const px = nx * baseWidth;
  const py = ny * baseHeight;
  const radius = Math.max(stroke.width / 2 + extraTolerancePt, 12);
  const radiusSq = radius * radius;

  if (stroke.points.length === 1) {
    const sx = stroke.points[0].nx * baseWidth;
    const sy = stroke.points[0].ny * baseHeight;
    return (px - sx) * (px - sx) + (py - sy) * (py - sy) <= radiusSq;
  }

  for (let i = 0; i < stroke.points.length - 1; i++) {
    const a = stroke.points[i];
    const b = stroke.points[i + 1];
    const dSq = distToSegmentSquared(
      px,
      py,
      a.nx * baseWidth,
      a.ny * baseHeight,
      b.nx * baseWidth,
      b.ny * baseHeight,
    );
    if (dSq <= radiusSq) return true;
  }
  return false;
}
