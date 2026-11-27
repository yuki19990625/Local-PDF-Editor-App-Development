import type { RotationDegrees } from '../types/pdf';

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}

export function normalizeRotation(deg: number): RotationDegrees {
  const mod = ((deg % 360) + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) {
    return mod;
  }
  return 0;
}

export function addRotation(current: RotationDegrees, delta: number): RotationDegrees {
  return normalizeRotation(current + delta);
}

export function getDisplayDimensions(
  baseWidth: number,
  baseHeight: number,
  userRotation: RotationDegrees,
): { width: number; height: number } {
  if (userRotation === 90 || userRotation === 270) {
    return { width: baseHeight, height: baseWidth };
  }
  return { width: baseWidth, height: baseHeight };
}

/**
 * Convert normalized displayed canvas coords (dx, dy) in [0..1] (top-left origin)
 * into canonical (userRotation = 0) normalized coords (nx, ny).
 */
export function displayToCanonical(
  dx: number,
  dy: number,
  userRotation: RotationDegrees,
): { nx: number; ny: number } {
  switch (userRotation) {
    case 90:
      return { nx: dy, ny: 1 - dx };
    case 180:
      return { nx: 1 - dx, ny: 1 - dy };
    case 270:
      return { nx: 1 - dy, ny: dx };
    case 0:
    default:
      return { nx: dx, ny: dy };
  }
}

/**
 * Convert canonical (userRotation = 0) normalized coords (nx, ny)
 * into displayed canvas normalized coords (dx, dy) for a given userRotation.
 */
export function canonicalToDisplay(
  nx: number,
  ny: number,
  userRotation: RotationDegrees,
): { dx: number; dy: number } {
  switch (userRotation) {
    case 90:
      return { dx: 1 - ny, dy: nx };
    case 180:
      return { dx: 1 - nx, dy: 1 - ny };
    case 270:
      return { dx: ny, dy: 1 - nx };
    case 0:
    default:
      return { dx: nx, dy: ny };
  }
}

/**
 * Convert canonical (userRotation = 0, intrinsicRotation applied, top-left origin)
 * normalized coordinates (nx, ny) into raw unrotated PDF MediaBox/CropBox coordinates
 * (bottom-left origin) used by pdf-lib drawing operations.
 */
export function canonicalToPdfRaw(
  nx: number,
  ny: number,
  intrinsicRotation: number,
  box: { x: number; y: number; width: number; height: number },
): { x: number; y: number } {
  const rot = normalizeRotation(intrinsicRotation);
  let u: number;
  let v: number;
  switch (rot) {
    case 90:
      u = ny;
      v = nx;
      break;
    case 180:
      u = 1 - nx;
      v = ny;
      break;
    case 270:
      u = 1 - ny;
      v = 1 - nx;
      break;
    case 0:
    default:
      u = nx;
      v = 1 - ny;
      break;
  }
  return {
    x: box.x + u * box.width,
    y: box.y + v * box.height,
  };
}
