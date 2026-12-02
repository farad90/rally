/** Browser side of an export: fonts, canvases, and handing over the file. */
import { fmtNum } from '../../i18n';
import type { ExportDoc } from './model';
import { fontFor, layoutImage, layoutPages, loadPhotos, paintPage, type Page, type Theme } from './paint';
import { buildPdf, type PdfPage } from './pdf';

// iOS Safari silently returns a blank canvas above about 16.7M pixels.
const MAX_AREA = 16_000_000;
const MAX_SIDE = 16_384;

const scaleFor = (page: Page) =>
  Math.min(2, Math.sqrt(MAX_AREA / (page.width * page.height)), MAX_SIDE / Math.max(page.width, page.height));

function readTheme(): Theme {
  const css = getComputedStyle(document.documentElement);
  const value = (name: string) => css.getPropertyValue(name).trim();
  return {
    ink: value('--ink'),
    ink2: value('--ink2'),
    ink3: value('--ink3'),
    line: value('--line'),
    background: value('--card-bg'),
    winSoft: value('--win-soft'),
    amber: value('--amber'),
  };
}

/** The web font comes in per-script files that load only when asked for, and
 *  a canvas falls back silently for one that has not arrived. */
async function loadFonts(doc: ExportDoc) {
  const sample = `${JSON.stringify(doc.blocks)}${doc.footer}…${fmtNum(1234567890)}`;
  await Promise.all([400, 700, 800].map((weight) => document.fonts.load(fontFor(weight, 16), sample))).catch(() => {
    // Offline: the system font is used.
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the canvas'))), type, quality),
  );
}

/** One picture of everything would have to be shrunk until unreadable. */
export class TooBigForImage extends Error {}

export async function renderImage(doc: ExportDoc): Promise<Blob> {
  await loadFonts(doc);
  await loadPhotos(doc);
  const theme = readTheme();
  const page = layoutImage(doc, theme);
  const scale = scaleFor(page);
  if (scale < 1) throw new TooBigForImage();
  return toBlob(paintPage(page, scale, theme), 'image/png');
}

export async function renderPdf(doc: ExportDoc): Promise<Blob> {
  await loadFonts(doc);
  await loadPhotos(doc);
  const theme = readTheme();
  const pages = layoutPages(doc, theme, (n, total) => `${fmtNum(n)} / ${fmtNum(total)}`);
  const out: PdfPage[] = [];
  // One at a time, releasing each canvas, to stay within a phone's memory.
  for (const page of pages) {
    const canvas = paintPage(page, 2, theme);
    const jpeg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.92)).arrayBuffer());
    out.push({
      jpeg,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
      width: page.width * 0.75,
      height: page.height * 0.75,
    });
    canvas.width = 0;
    canvas.height = 0;
  }
  return new Blob([buildPdf(out) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}

export function fileNameFor(title: string, extension: string): string {
  const clean = title
    .replace(/[\\/:*?"<>|\p{Cc}\p{Bidi_Control}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return `${clean || 'rally'}.${extension}`;
}

/** The share sheet on a touch device, a download everywhere else. */
export async function deliver(blob: Blob, fileName: string): Promise<void> {
  const file = new File([blob], fileName, { type: blob.type });
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return;
      // Rendering took long enough to lose the tap: download instead.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
