import { useCallback, useRef, useState } from 'react';
import type {
  MaskAnnotation,
  PageItem,
  SourcePdf,
  Stroke,
  TextAnnotation,
} from '../types/pdf';
import { addRotation } from '../utils/coordinates';
import { loadPdfFile } from '../utils/pdfLoader';

const MAX_HISTORY = 60;

interface HistoryState {
  pages: PageItem[];
  past: PageItem[][];
  future: PageItem[][];
}

function clonePages(pages: PageItem[]): PageItem[] {
  return pages.map((p) => ({
    ...p,
    masks: p.masks.map((m) => ({ ...m })),
    strokes: p.strokes.map((s) => ({
      ...s,
      points: s.points.map((pt) => ({ ...pt })),
    })),
    texts: p.texts.map((t) => ({ ...t })),
  }));
}

export function usePdfDocument() {
  const [sources, setSources] = useState<Record<string, SourcePdf>>({});
  const [history, setHistory] = useState<HistoryState>({
    pages: [],
    past: [],
    future: [],
  });
  const pagesLengthRef = useRef(0);
  pagesLengthRef.current = history.pages.length;
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const commitPages = useCallback((updater: (prev: PageItem[]) => PageItem[]) => {
    setHistory((prev) => {
      const nextPages = updater(prev.pages);
      if (nextPages === prev.pages) return prev;
      return {
        pages: nextPages,
        past: [...prev.past.slice(-(MAX_HISTORY - 1)), clonePages(prev.pages)],
        future: [],
      };
    });
  }, []);

  const updatePagesSilent = useCallback((updater: (prev: PageItem[]) => PageItem[]) => {
    setHistory((prev) => {
      const nextPages = updater(prev.pages);
      if (nextPages === prev.pages) return prev;
      return { ...prev, pages: nextPages };
    });
  }, []);

  const addPdfFiles = useCallback(
    async (
      fileList: FileList | File[],
      insertIndex?: number,
    ): Promise<{
      fileCount: number;
      pageCount: number;
      firstName: string;
      firstPageId: string | null;
      insertedAt: number;
      prevLength: number;
    } | null> => {
      const files = Array.from(fileList).filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
      );
      if (files.length === 0) {
        setError('PDFファイルを選択してください。');
        return null;
      }

      setIsLoading(true);
      setError(null);
      try {
        const loadedSources: Record<string, SourcePdf> = {};
        const newPages: PageItem[] = [];

        for (const file of files) {
          const { source, pages: filePages } = await loadPdfFile(file);
          loadedSources[source.id] = source;
          newPages.push(...filePages);
        }

        const prevLength = pagesLengthRef.current;
        const resolvedIndex =
          insertIndex === undefined
            ? prevLength
            : Math.max(0, Math.min(prevLength, insertIndex));

        setSources((prev) => ({ ...prev, ...loadedSources }));
        commitPages((prev) => {
          const idx =
            insertIndex === undefined
              ? prev.length
              : Math.max(0, Math.min(prev.length, insertIndex));
          return [...prev.slice(0, idx), ...newPages, ...prev.slice(idx)];
        });
        setActivePageId((curr) =>
          insertIndex !== undefined ? newPages[0]?.id ?? curr : curr ?? newPages[0]?.id ?? null,
        );

        return {
          fileCount: files.length,
          pageCount: newPages.length,
          firstName: files[0].name,
          firstPageId: newPages[0]?.id ?? null,
          insertedAt: resolvedIndex,
          prevLength,
        };
      } catch (err) {
        console.error('PDF load failed:', err);
        setError(
          err instanceof Error
            ? `PDFの読み込みに失敗しました: ${err.message}`
            : 'PDFの読み込みに失敗しました。',
        );
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [commitPages],
  );

  const replacePdfFiles = useCallback(
    async (
      fileList: FileList | File[],
    ): Promise<{ fileCount: number; pageCount: number; firstName: string } | null> => {
      const files = Array.from(fileList).filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
      );
      if (files.length === 0) {
        setError('PDFファイルを選択してください。');
        return null;
      }

      setIsLoading(true);
      setError(null);
      try {
        const loadedSources: Record<string, SourcePdf> = {};
        const newPages: PageItem[] = [];

        for (const file of files) {
          const { source, pages: filePages } = await loadPdfFile(file);
          loadedSources[source.id] = source;
          newPages.push(...filePages);
        }

        // Keep prior sources registered so Undo can restore the previous PDF if replaced accidentally
        setSources((prev) => ({ ...prev, ...loadedSources }));
        commitPages(() => newPages);
        setActivePageId(newPages[0]?.id ?? null);

        return {
          fileCount: files.length,
          pageCount: newPages.length,
          firstName: files[0].name,
        };
      } catch (err) {
        console.error('PDF replace failed:', err);
        setError(
          err instanceof Error
            ? `PDFの変更に失敗しました: ${err.message}`
            : 'PDFの変更に失敗しました。',
        );
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [commitPages],
  );

  const clearDocument = useCallback(() => {
    setSources((prev) => {
      Object.values(prev).forEach((src) => {
        src.pdfjsDoc.destroy().catch(() => {});
      });
      return {};
    });
    setHistory({ pages: [], past: [], future: [] });
    setActivePageId(null);
    setError(null);
  }, []);

  const reorderPages = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
      commitPages((prev) => {
        if (fromIndex >= prev.length || toIndex >= prev.length) return prev;
        const copy = [...prev];
        const [moved] = copy.splice(fromIndex, 1);
        copy.splice(toIndex, 0, moved);
        return copy;
      });
    },
    [commitPages],
  );

  const movePage = useCallback(
    (pageId: string, direction: -1 | 1) => {
      commitPages((prev) => {
        const idx = prev.findIndex((p) => p.id === pageId);
        if (idx === -1) return prev;
        const target = idx + direction;
        if (target < 0 || target >= prev.length) return prev;
        const copy = [...prev];
        const [moved] = copy.splice(idx, 1);
        copy.splice(target, 0, moved);
        return copy;
      });
    },
    [commitPages],
  );

  const rotatePage = useCallback(
    (pageId: string, delta: 90 | -90) => {
      commitPages((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, rotation: addRotation(p.rotation, delta) } : p,
        ),
      );
    },
    [commitPages],
  );

  const deletePage = useCallback((pageId: string) => {
    setHistory((prev) => {
      const idx = prev.pages.findIndex((p) => p.id === pageId);
      if (idx === -1) return prev;
      const filtered = prev.pages.filter((p) => p.id !== pageId);
      setActivePageId((curr) => {
        if (curr !== pageId) return curr;
        if (filtered.length === 0) return null;
        return filtered[Math.min(idx, filtered.length - 1)].id;
      });
      return {
        pages: filtered,
        past: [...prev.past.slice(-(MAX_HISTORY - 1)), clonePages(prev.pages)],
        future: [],
      };
    });
  }, []);

  // --- Phase 2+: Masks, Strokes & Text Annotations ---
  const addMaskAnnotation = useCallback(
    (pageId: string, mask: MaskAnnotation) => {
      commitPages((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, masks: [...p.masks, mask] } : p,
        ),
      );
    },
    [commitPages],
  );

  const updateMaskAnnotation = useCallback(
    (
      pageId: string,
      maskId: string,
      patch: Partial<Omit<MaskAnnotation, 'id'>>,
      recordHistory = true,
    ) => {
      const apply = recordHistory ? commitPages : updatePagesSilent;
      apply((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? {
                ...p,
                masks: p.masks.map((m) => (m.id === maskId ? { ...m, ...patch } : m)),
              }
            : p,
        ),
      );
    },
    [commitPages, updatePagesSilent],
  );

  const deleteMaskAnnotation = useCallback(
    (pageId: string, maskId: string, recordHistory = true) => {
      const apply = recordHistory ? commitPages : updatePagesSilent;
      apply((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? { ...p, masks: p.masks.filter((m) => m.id !== maskId) }
            : p,
        ),
      );
    },
    [commitPages, updatePagesSilent],
  );

  const addStroke = useCallback(
    (pageId: string, stroke: Stroke) => {
      commitPages((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, strokes: [...p.strokes, stroke] } : p,
        ),
      );
    },
    [commitPages],
  );

  const eraseStrokes = useCallback(
    (pageId: string, strokeIds: string[]) => {
      if (strokeIds.length === 0) return;
      const idSet = new Set(strokeIds);
      commitPages((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? { ...p, strokes: p.strokes.filter((s) => !idSet.has(s.id)) }
            : p,
        ),
      );
    },
    [commitPages],
  );

  const addTextAnnotation = useCallback(
    (pageId: string, annotation: TextAnnotation) => {
      commitPages((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, texts: [...p.texts, annotation] } : p,
        ),
      );
    },
    [commitPages],
  );

  const updateTextAnnotation = useCallback(
    (
      pageId: string,
      textId: string,
      patch: Partial<Omit<TextAnnotation, 'id'>>,
      recordHistory = true,
    ) => {
      const apply = recordHistory ? commitPages : updatePagesSilent;
      apply((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? {
                ...p,
                texts: p.texts.map((t) => (t.id === textId ? { ...t, ...patch } : t)),
              }
            : p,
        ),
      );
    },
    [commitPages, updatePagesSilent],
  );

  const deleteTextAnnotation = useCallback(
    (pageId: string, textId: string, recordHistory = true) => {
      const apply = recordHistory ? commitPages : updatePagesSilent;
      apply((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? { ...p, texts: p.texts.filter((t) => t.id !== textId) }
            : p,
        ),
      );
    },
    [commitPages, updatePagesSilent],
  );

  // --- Phase 3 ready: Page extract selection ---
  const togglePageExtract = useCallback(
    (pageId: string) => {
      updatePagesSilent((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, selectedForExtract: !p.selectedForExtract } : p,
        ),
      );
    },
    [updatePagesSilent],
  );

  const setAllPagesExtract = useCallback(
    (selected: boolean) => {
      updatePagesSilent((prev) =>
        prev.map((p) => ({ ...p, selectedForExtract: selected })),
      );
    },
    [updatePagesSilent],
  );

  const undo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previousPages = prev.past[prev.past.length - 1];
      setActivePageId((curr) =>
        curr && previousPages.some((p) => p.id === curr)
          ? curr
          : previousPages[0]?.id ?? null,
      );
      return {
        pages: previousPages,
        past: prev.past.slice(0, -1),
        future: [clonePages(prev.pages), ...prev.future.slice(0, MAX_HISTORY - 1)],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const nextPages = prev.future[0];
      setActivePageId((curr) =>
        curr && nextPages.some((p) => p.id === curr) ? curr : nextPages[0]?.id ?? null,
      );
      return {
        pages: nextPages,
        past: [...prev.past.slice(-(MAX_HISTORY - 1)), clonePages(prev.pages)],
        future: prev.future.slice(1),
      };
    });
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const { pages, past, future } = history;
  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0] ?? null;
  const activePageIndex = activePage ? pages.findIndex((p) => p.id === activePage.id) : -1;

  return {
    sources,
    pages,
    activePage,
    activePageIndex,
    activePageId: activePage?.id ?? null,
    isLoading,
    error,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    setActivePageId,
    addPdfFiles,
    replacePdfFiles,
    clearDocument,
    reorderPages,
    movePage,
    rotatePage,
    deletePage,
    addMaskAnnotation,
    updateMaskAnnotation,
    deleteMaskAnnotation,
    addStroke,
    eraseStrokes,
    addTextAnnotation,
    updateTextAnnotation,
    deleteTextAnnotation,
    togglePageExtract,
    setAllPagesExtract,
    undo,
    redo,
    clearError,
  };
}
