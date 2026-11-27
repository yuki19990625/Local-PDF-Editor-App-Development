import type { PDFDocumentProxy } from 'pdfjs-dist';

export type RotationDegrees = 0 | 90 | 180 | 270;

export type ToolType = 'select' | 'pen' | 'highlighter' | 'eraser' | 'mask' | 'text';

export interface DrawingSettings {
  tool: ToolType;
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  maskColor: string;
  textColor: string;
  textBackgroundColor: string;
  textSize: number;
  /** When true, drawing/erasing ignores pointerType === 'touch' (palm rejection) */
  penOnlyMode: boolean;
}

export interface StrokePoint {
  nx: number;
  ny: number;
  pressure?: number;
}

export interface Stroke {
  id: string;
  tool: 'pen' | 'highlighter';
  color: string;
  /** Stroke width in PDF points (at scale = 1) */
  width: number;
  opacity: number;
  points: StrokePoint[];
}

export interface MaskAnnotation {
  id: string;
  /** Normalized top-left X in canonical (userRotation=0) coordinates [0..1] */
  nx: number;
  /** Normalized top-left Y in canonical (userRotation=0) coordinates [0..1] */
  ny: number;
  /** Normalized width in canonical coordinates [0..1] */
  nw: number;
  /** Normalized height in canonical coordinates [0..1] */
  nh: number;
  /** Fill color (e.g. '#ffffff') */
  color: string;
}

export interface TextAnnotation {
  id: string;
  /** Normalized top-left X in canonical (userRotation=0) coordinates [0..1] */
  nx: number;
  /** Normalized top-left Y in canonical (userRotation=0) coordinates [0..1] */
  ny: number;
  text: string;
  /** Font size in PDF points (at scale = 1) */
  fontSize: number;
  color: string;
  /** Background color ('transparent' or hex color like '#ffffff') for overwriting original text */
  backgroundColor?: string;
}

export interface SourcePdf {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  pdfjsDoc: PDFDocumentProxy;
}

export interface PageItem {
  id: string;
  sourceId: string;
  sourcePageIndex: number;
  sourceName: string;
  /** Additional user clockwise rotation in degrees */
  rotation: RotationDegrees;
  /** Intrinsic PDF /Rotate attribute in degrees */
  intrinsicRotation: number;
  /** Unrotated (userRotation=0) page width in PDF points */
  baseWidth: number;
  /** Unrotated (userRotation=0) page height in PDF points */
  baseHeight: number;
  masks: MaskAnnotation[];
  strokes: Stroke[];
  texts: TextAnnotation[];
  selectedForExtract: boolean;
}
