export interface PageRangeResult {
  indices: number[]; // 0-based sorted unique page indices
  error: string | null;
}

/**
 * Parses 1-based page range expressions such as "1-3, 5, 7-9"
 * (also accepts Japanese full-width numerals, commas, and dashes).
 */
export function parsePageRange(input: string, maxPages: number): PageRangeResult {
  if (maxPages <= 0) {
    return { indices: [], error: '対象となるページがありません。' };
  }

  const normalized = input
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[、，]/g, ',')
    .replace(/[ー―－〜~]/g, '-')
    .trim();

  if (!normalized) {
    return { indices: [], error: 'ページ範囲を入力してください（例: 1-3, 5）。' };
  }

  const parts = normalized
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return { indices: [], error: 'ページ範囲を入力してください（例: 1-3, 5）。' };
  }

  const indexSet = new Set<number>();

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const pageNum = parseInt(part, 10);
      if (pageNum < 1 || pageNum > maxPages) {
        return {
          indices: [],
          error: `ページ ${pageNum} は範囲外です（1〜${maxPages} の範囲で指定してください）。`,
        };
      }
      indexSet.add(pageNum - 1);
      continue;
    }

    const match = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (!match) {
      return {
        indices: [],
        error: `「${part}」の形式が正しくありません（例: 1-3, 5）。`,
      };
    }

    const start = parseInt(match[1], 10);
    const end = parseInt(match[2], 10);
    if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
      return {
        indices: [],
        error: `範囲「${part}」は 1〜${maxPages} の範囲外です。`,
      };
    }
    if (start > end) {
      return {
        indices: [],
        error: `範囲「${part}」の開始ページが終了ページより大きくなっています。`,
      };
    }

    for (let p = start; p <= end; p++) {
      indexSet.add(p - 1);
    }
  }

  const indices = Array.from(indexSet).sort((a, b) => a - b);
  return { indices, error: null };
}
