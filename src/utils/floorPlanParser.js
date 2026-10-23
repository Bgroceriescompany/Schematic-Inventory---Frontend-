// Parser utility for floor plans: SVG, Images, and Adobe Illustrator (.ai / .pdf) files.
// Specifically handles multi-page vector blueprints and embedded JPEG streams from Adobe Illustrator.

/**
 * Decodes ASCII85 encoded byte string (standard PDF / Illustrator stream format).
 */
function decodeAscii85(asciiStr) {
  const clean = asciiStr.replace(/\s+/g, '').replace(/~>$/, '');
  const out = [];
  let i = 0;
  while (i < clean.length) {
    if (clean[i] === 'z') {
      out.push(0, 0, 0, 0);
      i++;
      continue;
    }
    const chunk = clean.slice(i, i + 5);
    const padding = 5 - chunk.length;
    let val = 0;
    for (let j = 0; j < chunk.length; j++) {
      val = val * 85 + (chunk.charCodeAt(j) - 33);
    }
    for (let j = 0; j < padding; j++) {
      val = val * 85 + 84;
    }
    const b = [
      (val >>> 24) & 255,
      (val >>> 16) & 255,
      (val >>> 8) & 255,
      val & 255,
    ];
    for (let j = 0; j < 4 - padding; j++) {
      out.push(b[j]);
    }
    i += 5;
  }
  return new Uint8Array(out);
}

/**
 * Parses Adobe Illustrator (.ai) or PDF blueprint files.
 * Extracts embedded page streams (e.g., Store Floor Plan & Stock Area Plan).
 */
async function parseIllustratorOrPdf(file) {
  try {
    const buffer = await file.arrayBuffer();
    const uint = new Uint8Array(buffer);
    const header = String.fromCharCode(...uint.slice(0, 5));

    // Check for PDF / Illustrator header
    if (!header.startsWith('%PDF')) {
      // Fallback: try reading as data URL
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      return {
        success: true,
        originalFileName: file.name,
        pages: [
          {
            imageData: dataUrl,
            fileName: file.name,
            fileType: 'ai',
            area: file.name.toLowerCase().includes('stock') ? 'STOCK_ROOM' : 'STORE',
            pageIndex: 1,
            pageTitle: file.name,
          },
        ],
      };
    }

    // Convert buffer to binary string to search PDF streams
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    const chunkSize = 65536;
    for (let i = 0; i < len; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, len)));
    }

    const streamMarker = 'stream';
    const endMarker = 'endstream';
    let pos = 0;
    const extractedPages = [];

    while (true) {
      const streamIdx = binary.indexOf(streamMarker, pos);
      if (streamIdx === -1) break;
      const endIdx = binary.indexOf(endMarker, streamIdx);
      if (endIdx === -1) break;

      const rawStream = binary.slice(streamIdx + streamMarker.length, endIdx).trim();

      // Check for ASCII85 encoded JPEG JFIF ('s4IA0' is the standard ASCII85 marker for \xFF\xD8\xFF\xE0)
      if (rawStream.includes('s4IA0')) {
        const sStart = rawStream.indexOf('s4IA0');
        const decoded = decodeAscii85(rawStream.slice(sStart));

        // Verify JPEG magic bytes (\xFF\xD8\xFF) and reasonable file size (> 10KB)
        if (decoded.length > 10000 && decoded[0] === 0xff && decoded[1] === 0xd8) {
          const blob = new Blob([decoded], { type: 'image/jpeg' });
          const blobUrl = URL.createObjectURL(blob);
          const pageIndex = extractedPages.length + 1;
          const isStock = pageIndex === 2 || file.name.toLowerCase().includes('stock');

          extractedPages.push({
            imageData: blobUrl,
            fileName: `${file.name} - Page ${pageIndex}`,
            fileType: 'ai',
            area: isStock ? 'STOCK_ROOM' : 'STORE',
            pageIndex,
            pageTitle: isStock ? 'Stock Room Floor Plan (📦)' : 'Store Floor Plan (🏬)',
            width: 1280,
            height: 778,
          });
        }
      }
      pos = endIdx + endMarker.length;
    }

    // If multiple pages extracted, return them
    if (extractedPages.length > 0) {
      return {
        success: true,
        originalFileName: file.name,
        pages: extractedPages,
        message: `Extracted ${extractedPages.length} blueprint page(s) from "${file.name}"`,
      };
    }

    // Fallback: standard PDF Blob URL
    const pdfBlob = new Blob([buffer], { type: 'application/pdf' });
    const pdfUrl = URL.createObjectURL(pdfBlob);
    return {
      success: true,
      originalFileName: file.name,
      pages: [
        {
          imageData: pdfUrl,
          fileName: file.name,
          fileType: 'pdf',
          area: file.name.toLowerCase().includes('stock') ? 'STOCK_ROOM' : 'STORE',
          pageIndex: 1,
          pageTitle: `${file.name} (PDF Vector Blueprint)`,
        },
      ],
      message: `Loaded PDF vector blueprint from "${file.name}"`,
    };
  } catch (err) {
    console.error('Failed to parse Illustrator / PDF file:', err);
    return {
      success: false,
      originalFileName: file.name,
      pages: [],
      message: `Error parsing "${file.name}": ${err.message}`,
    };
  }
}

/**
 * Main blueprint parser.
 * Handles SVG, Raster Images (PNG/JPG/WebP), and Adobe Illustrator (.ai / .pdf).
 */
export async function parseBlueprintFile(file) {
  const name = file.name.toLowerCase();
  const isSvg = file.type === 'image/svg+xml' || name.endsWith('.svg');
  const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(name);
  const isIllustrator = /\.ai$/i.test(name) || /\.eps$/i.test(name);
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(name);

  const defaultArea = name.includes('stock') ? 'STOCK_ROOM' : 'STORE';

  if (isSvg) {
    try {
      const text = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsText(file);
      });
      const dataUri = text.startsWith('data:')
        ? text
        : `data:image/svg+xml;utf8,${encodeURIComponent(text)}`;

      return {
        success: true,
        originalFileName: file.name,
        pages: [
          {
            imageData: dataUri,
            fileName: file.name,
            fileType: 'svg',
            area: defaultArea,
            pageIndex: 1,
            pageTitle: defaultArea === 'STOCK_ROOM' ? 'Stock Room Floor Plan (📦)' : 'Store Floor Plan (🏬)',
          },
        ],
        message: `Loaded SVG blueprint "${file.name}"`,
      };
    } catch (err) {
      return {
        success: false,
        originalFileName: file.name,
        pages: [],
        message: `Could not read SVG: ${err.message}`,
      };
    }
  }

  if (isImage) {
    try {
      const dataUri = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      return {
        success: true,
        originalFileName: file.name,
        pages: [
          {
            imageData: dataUri,
            fileName: file.name,
            fileType: 'image',
            area: defaultArea,
            pageIndex: 1,
            pageTitle: defaultArea === 'STOCK_ROOM' ? 'Stock Room Area (📦)' : 'Store Front Area (🏬)',
          },
        ],
        message: `Loaded image "${file.name}"`,
      };
    } catch (err) {
      return {
        success: false,
        originalFileName: file.name,
        pages: [],
        message: `Could not read image: ${err.message}`,
      };
    }
  }

  if (isIllustrator || isPdf) {
    return parseIllustratorOrPdf(file);
  }

  return {
    success: false,
    originalFileName: file.name,
    pages: [],
    message: `Unsupported format for "${file.name}". Please upload SVG, PNG, JPG, or Adobe Illustrator (.ai / .pdf).`,
  };
}
