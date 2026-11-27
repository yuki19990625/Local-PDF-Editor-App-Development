import fontkit from '@pdf-lib/fontkit';

interface BufferLike extends Uint8Array {
  constructor: {
    alloc?: (size: number) => Uint8Array;
    from?: (data: Uint8Array) => Uint8Array;
  };
}

interface FontkitSubsetLike {
  glyf: BufferLike[];
  offset: number;
  _addGlyph: (gid: number) => number;
}

interface FontkitFontLike {
  createSubset: () => FontkitSubsetLike;
}

interface FontkitModuleLike {
  create: (buffer: Uint8Array, postscriptName?: string) => FontkitFontLike;
}

/**
 * Wrapper around @pdf-lib/fontkit that fixes a known TrueType subsetting bug
 * where odd-length glyph buffers in CJK/Japanese fonts cause misaligned short
 * loca offsets (indexToLocFormat=0 divides offsets by 2), corrupting glyphs.
 */
export const safeFontkit = {
  create(buffer: Uint8Array, postscriptName?: string) {
    const baseFontkit = fontkit as unknown as FontkitModuleLike;
    const font = baseFontkit.create(buffer, postscriptName);
    const origCreateSubset = font.createSubset.bind(font);

    font.createSubset = () => {
      const subset = origCreateSubset();
      if (typeof subset._addGlyph === 'function') {
        const origAddGlyph = subset._addGlyph.bind(subset);
        subset._addGlyph = (gid: number) => {
          const result = origAddGlyph(gid);
          const lastIndex = subset.glyf.length - 1;
          const glyphBuf = subset.glyf[lastIndex];
          if (glyphBuf && glyphBuf.length % 2 !== 0) {
            const paddedRaw = new Uint8Array(glyphBuf.length + 1);
            paddedRaw.set(glyphBuf);
            const BufCtor = glyphBuf.constructor;
            const padded =
              typeof BufCtor.from === 'function'
                ? (BufCtor.from(paddedRaw) as BufferLike)
                : (paddedRaw as BufferLike);
            subset.glyf[lastIndex] = padded;
            subset.offset += 1;
          }
          return result;
        };
      }
      return subset;
    };

    return font;
  },
};
