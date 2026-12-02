/**
 * Canvas layout and painting of an ExportDoc. The browser does the Persian
 * and Arabic shaping. Units are CSS-like pixels; the caller sets the scale.
 *
 * The page mirrors for right-to-left languages. A bracket and the set scores
 * stay left-to-right, like a scoreboard.
 */
import type { ExportBlock, ExportDoc, ExportMatch, ExportRound } from './model';

export interface Theme {
  ink: string;
  ink2: string;
  ink3: string;
  line: string;
  background: string;
  winSoft: string;
  amber: string;
}

/** A4 at 96 dpi. */
export const PAGE = { w: 794, h: 1123 };
export const MARGIN = 36;
const FOOTER = 30;
const TEXT_WIDTH = 720;

/** Tall enough for a long name on two lines. */
const BOX_LINE = 30;
const STATUS_LINE = 16;
const SET_CELL = 16;
/** A draw's column grows for long names, between these two. */
const COL_MIN = 212;
const COL_MAX = 300;
const COL_GAP = 18;
const SLOT_H = 82;
const ROUND_TITLE_H = 24;
/** First-round matches per PDF page before a draw is split; half as many
 *  when the columns are widened, so the text does not shrink away. */
const MAX_FIRST_ROUND = 16;
const maxFirstRound = (column: number) => (column > COL_MIN ? MAX_FIRST_ROUND / 2 : MAX_FIRST_ROUND);

interface Piece {
  h: number;
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number, width: number) => void;
  /** Heading-like: must not be the last thing on a page. */
  lead?: boolean;
  /** Drawn again when this piece starts a new page (a table's header). */
  repeat?: Piece;
  bracket?: Extract<ExportBlock, { kind: 'bracket' }>;
}

export interface Placed {
  piece: Piece;
  x: number;
  y: number;
  width: number;
  scale?: number;
}

export interface Page {
  width: number;
  height: number;
  items: Placed[];
}

/* ---------------------------- text ---------------------------- */

/** Direction of the first letter. Digits are skipped: they are weak. */
function directionOf(value: string): 'rtl' | 'ltr' | undefined {
  const letter = value.replace(/\p{Nd}/gu, '').match(/\p{L}/u)?.[0];
  if (!letter) return undefined;
  return /[֐-ࣿיִ-﷿ﹰ-﻿]/.test(letter) ? 'rtl' : 'ltr';
}

interface TextStyle {
  size: number;
  weight?: 400 | 700 | 800;
  color: string;
  align: 'left' | 'right' | 'center';
  maxWidth?: number;
  dir: 'rtl' | 'ltr';
}

export const fontFor = (weight: number, size: number) => `${weight} ${size}px Vazirmatn, system-ui, sans-serif`;

/** Shrinks first and cuts only as a last resort. `y` is the line's middle. */
function write(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, style: TextStyle) {
  const { weight = 400, maxWidth } = style;
  let size = style.size;
  let text = value;
  ctx.direction = style.dir;
  ctx.textAlign = style.align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = style.color;
  ctx.font = fontFor(weight, size);
  if (maxWidth !== undefined) {
    while (size > 9 && ctx.measureText(text).width > maxWidth) {
      size -= 0.5;
      ctx.font = fontFor(weight, size);
    }
    if (ctx.measureText(text).width > maxWidth) {
      const chars = Array.from(value);
      while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();
      text = `${chars.join('')}…`;
    }
  }
  ctx.fillText(text, x, y);
}

/** A doubles pair breaks between its two players. */
function pairLines(value: string): [string, string] | null {
  const at = value.indexOf(' + ');
  return at === -1 ? null : [value.slice(0, at + 2), value.slice(at + 3)];
}

/** Every way to break a name over two lines, at spaces and hyphens. */
function twoLines(value: string): Array<[string, string]> {
  const parts = value.split(/(?<=[ -])/);
  const splits: Array<[string, string]> = [];
  for (let i = parts.length - 1; i > 0; i--) {
    splits.push([parts.slice(0, i).join('').trim(), parts.slice(i).join('').trim()]);
  }
  return splits;
}

/** A name stays on one line if it fits, else wraps onto two smaller ones.
 *  Cutting is left for a name no two lines can hold. */
function writeName(ctx: CanvasRenderingContext2D, value: string, x: number, middle: number, style: TextStyle) {
  const maxWidth = style.maxWidth!;
  const fits = (text: string, size: number) => {
    ctx.font = fontFor(style.weight ?? 400, size);
    return ctx.measureText(text).width <= maxWidth;
  };
  if (fits(value, style.size)) return write(ctx, value, x, middle, style);

  const stack = ([first, second]: [string, string], size: number) => {
    const half = (size + 2) / 2;
    write(ctx, first, x, middle - half, { ...style, size });
    write(ctx, second, x, middle + half, { ...style, size });
  };
  const pair = pairLines(value);
  for (const splits of [pair ? [pair] : [], twoLines(value)]) {
    for (let size = style.size - 2; size >= 9; size--) {
      const found = splits.find((lines) => lines.every((l) => fits(l, size)));
      if (found) return stack(found, size);
    }
  }
  // Both partners stay visible even if each has to be cut.
  if (pair) return stack(pair, 9);
  write(ctx, value, x, middle, style);
}

let measurer: CanvasRenderingContext2D | null = null;

/** The narrowest a name can be set at its wrapped size. */
function narrowest(value: string): number {
  measurer ??= document.createElement('canvas').getContext('2d');
  if (!measurer) return 0;
  measurer.font = fontFor(700, 11);
  const widthOf = (lines: string[]) => Math.max(...lines.map((l) => measurer!.measureText(l).width));
  const pair = pairLines(value);
  if (pair) return widthOf(pair);
  return Math.min(widthOf([value]), ...twoLines(value).map(widthOf));
}

function columnWidth(rounds: ExportRound[]): number {
  const needed = rounds
    .flatMap((r) => r.matches)
    .flatMap((m) => m.sides.map((side) => narrowest(side.name) + side.sets.length * SET_CELL + 26));
  return Math.min(COL_MAX, Math.max(COL_MIN, Math.ceil(Math.max(0, ...needed))));
}

function line(ctx: CanvasRenderingContext2D, color: string, points: Array<[number, number]>) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* --------------------------- blocks --------------------------- */

const boxHeight = (m: ExportMatch) => BOX_LINE * 2 + (m.status ? STATUS_LINE : 0);

function drawMatch(
  ctx: CanvasRenderingContext2D,
  theme: Theme,
  m: ExportMatch,
  x: number,
  y: number,
  w: number,
  rtl: boolean,
) {
  const h = boxHeight(m);
  const dir = rtl ? 'rtl' : 'ltr';
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = theme.background;
  ctx.fill();
  ctx.clip();
  m.sides.forEach((side, i) => {
    const top = y + i * BOX_LINE;
    const middle = top + BOX_LINE / 2;
    if (side.won) {
      ctx.fillStyle = theme.winSoft;
      ctx.fillRect(x, top, w, BOX_LINE);
    }
    const setsWidth = side.sets.length * SET_CELL;
    const setsLeft = rtl ? x + 8 : x + w - 8 - setsWidth;
    side.sets.forEach((set, j) => {
      write(ctx, set, setsLeft + j * SET_CELL + SET_CELL / 2, middle, {
        size: 13,
        weight: side.won ? 700 : 400,
        color: theme.ink,
        align: 'center',
        dir: 'ltr',
      });
    });
    writeName(ctx, side.name, rtl ? x + w - 10 : x + 10, middle, {
      size: 13,
      weight: side.won ? 700 : 400,
      color: side.muted ? theme.ink3 : theme.ink,
      align: rtl ? 'right' : 'left',
      maxWidth: w - 24 - setsWidth,
      dir: directionOf(side.name) ?? dir,
    });
  });
  line(ctx, theme.line, [
    [x, y + BOX_LINE],
    [x + w, y + BOX_LINE],
  ]);
  if (m.status) {
    line(ctx, theme.line, [
      [x, y + BOX_LINE * 2],
      [x + w, y + BOX_LINE * 2],
    ]);
    write(ctx, m.status, rtl ? x + w - 10 : x + 10, y + BOX_LINE * 2 + STATUS_LINE / 2, {
      size: 10,
      color: theme.amber,
      align: rtl ? 'right' : 'left',
      maxWidth: w - 20,
      dir,
    });
  }
  ctx.restore();
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 8);
  ctx.stroke();
}

export function bracketSize(rounds: ExportRound[], column: number) {
  const columns = rounds.length;
  return {
    w: columns * column + Math.max(columns - 1, 0) * COL_GAP,
    h: ROUND_TITLE_H + Math.max(...rounds.map((r) => r.matches.length), 1) * SLOT_H,
  };
}

function drawBracket(
  ctx: CanvasRenderingContext2D,
  theme: Theme,
  rounds: ExportRound[],
  column: number,
  x: number,
  y: number,
  rtl: boolean,
) {
  const bodyHeight = bracketSize(rounds, column).h - ROUND_TITLE_H;
  const centre = (count: number, i: number) => y + ROUND_TITLE_H + (i + 0.5) * (bodyHeight / count);
  rounds.forEach((round, r) => {
    const left = x + r * (column + COL_GAP);
    write(ctx, round.title, left + column / 2, y + ROUND_TITLE_H / 2, {
      size: 12,
      weight: 700,
      color: theme.ink2,
      align: 'center',
      maxWidth: column,
      dir: rtl ? 'rtl' : 'ltr',
    });
    const count = round.matches.length;
    const previous = rounds[r - 1]?.matches.length;
    round.matches.forEach((m, i) => {
      const middle = centre(count, i);
      if (previous === count * 2) {
        const elbow = left - COL_GAP / 2;
        for (const feeder of [2 * i, 2 * i + 1]) {
          const from = centre(previous, feeder);
          line(ctx, theme.ink3, [
            [left - COL_GAP, from],
            [elbow, from],
            [elbow, middle],
            [left, middle],
          ]);
        }
      }
      // A bracket is left-to-right in every language.
      drawMatch(ctx, theme, m, left, middle - boxHeight(m) / 2, column, false);
    });
  });
}

/** Cuts a big draw into page-sized subtrees, then the rounds that join them. */
export function splitBracket(rounds: ExportRound[], maxFirst: number): ExportRound[][] {
  if (!rounds.length || rounds[0].matches.length <= maxFirst) return [rounds];
  const depth = Math.log2(maxFirst) + 1;
  const sections = Math.ceil(rounds[0].matches.length / maxFirst);
  const parts: ExportRound[][] = [];
  for (let k = 0; k < sections; k++) {
    parts.push(
      rounds
        .slice(0, depth)
        .map((round, i) => {
          const size = maxFirst >> i;
          return { title: round.title, matches: round.matches.slice(k * size, (k + 1) * size) };
        })
        .filter((round) => round.matches.length > 0),
    );
  }
  return rounds.length > depth ? [...parts, ...splitBracket(rounds.slice(depth), maxFirst)] : parts;
}

function bracketPiece(theme: Theme, block: Extract<ExportBlock, { kind: 'bracket' }>, rounds: ExportRound[], rtl: boolean): Piece {
  const column = columnWidth(block.rounds);
  const size = bracketSize(rounds, column);
  return {
    h: size.h + 12,
    bracket: block,
    draw: (ctx, x, y, width) =>
      drawBracket(ctx, theme, rounds, column, rtl ? x + Math.max(width - size.w, 0) : x, y, rtl),
  };
}

function headingPiece(text: string, rtl: boolean, size: number, h: number, color: string): Piece {
  return {
    h,
    lead: true,
    draw: (ctx, x, y, width) =>
      write(ctx, text, rtl ? x + width : x, y + h / 2 + 2, {
        size,
        weight: 800,
        color,
        align: rtl ? 'right' : 'left',
        maxWidth: width,
        dir: rtl ? 'rtl' : 'ltr',
      }),
  };
}

/** rank, name (takes the rest), then four narrow counts. */
function tableRow(theme: Theme, cells: string[], rtl: boolean, header: boolean): Piece {
  const h = 28;
  return {
    h,
    lead: header,
    draw: (ctx, x, y, width) => {
      const fixed = [34, 0, 60, 60, 60, 60];
      fixed[1] = width - fixed.reduce((sum, w) => sum + w, 0);
      let offset = 0;
      cells.forEach((cell, i) => {
        const w = fixed[i];
        const left = rtl ? x + width - offset - w : x + offset;
        const isName = i === 1;
        write(ctx, cell, isName ? (rtl ? left + w - 6 : left + 6) : left + w / 2, y + h / 2, {
          size: header ? 11 : 13,
          weight: header ? 700 : 400,
          color: header ? theme.ink2 : theme.ink,
          align: isName ? (rtl ? 'right' : 'left') : 'center',
          maxWidth: w - 8,
          dir: header || isName ? (directionOf(cell) ?? (rtl ? 'rtl' : 'ltr')) : 'ltr',
        });
        offset += w;
      });
      line(ctx, theme.line, [
        [x, y + h],
        [x + width, y + h],
      ]);
    },
  };
}

function piecesOf(doc: ExportDoc, theme: Theme): Piece[] {
  const { rtl } = doc;
  const dir = rtl ? 'rtl' : 'ltr';
  const start = (x: number, width: number) => (rtl ? x + width : x);
  const align = rtl ? 'right' : 'left';

  return doc.blocks.flatMap((block): Piece[] => {
    switch (block.kind) {
      case 'title':
        return [
          {
            h: 64,
            lead: true,
            draw: (ctx, x, y, width) => {
              writeName(ctx, block.name, start(x, width), y + 18, {
                size: 22,
                weight: 800,
                color: theme.ink,
                align,
                maxWidth: width,
                dir: directionOf(block.name) ?? dir,
              });
              write(ctx, block.meta, start(x, width), y + 44, { size: 12, color: theme.ink2, align, maxWidth: width, dir });
              line(ctx, theme.line, [
                [x, y + 60],
                [x + width, y + 60],
              ]);
            },
          },
        ];
      case 'heading':
        return [headingPiece(block.text, rtl, 15, 36, theme.ink)];
      case 'subheading':
        return [headingPiece(block.text, rtl, 12, 26, theme.ink2)];
      case 'champion':
        return [
          {
            h: 48,
            lead: true,
            draw: (ctx, x, y, width) => {
              ctx.fillStyle = theme.winSoft;
              roundRect(ctx, x, y + 8, width, 34, 8);
              ctx.fill();
              write(ctx, block.text, rtl ? x + width - 12 : x + 12, y + 25, {
                size: 14,
                weight: 700,
                color: theme.ink,
                align,
                maxWidth: width - 24,
                dir,
              });
            },
          },
        ];
      case 'table': {
        const header = tableRow(theme, block.head, rtl, true);
        return [header, ...block.rows.map((row) => ({ ...tableRow(theme, row, rtl, false), repeat: header }))];
      }
      case 'matches': {
        const pieces: Piece[] = [];
        for (let i = 0; i < block.matches.length; i += 2) {
          const pair = block.matches.slice(i, i + 2);
          pieces.push({
            h: Math.max(...pair.map(boxHeight)) + 8,
            draw: (ctx, x, y, width) => {
              const w = (width - 10) / 2;
              pair.forEach((m, column) => {
                const atRight = rtl ? column === 0 : column === 1;
                drawMatch(ctx, theme, m, atRight ? x + w + 10 : x, y + 4, w, rtl);
              });
            },
          });
        }
        return pieces;
      }
      case 'bracket':
        return [bracketPiece(theme, block, block.rounds, rtl)];
    }
  });
}

function footerPiece(theme: Theme, doc: ExportDoc, pageNumber: string | null): Piece {
  return {
    h: FOOTER,
    draw: (ctx, x, y, width) => {
      write(ctx, doc.footer, doc.rtl ? x + width : x, y + FOOTER / 2, {
        size: 11,
        weight: 700,
        color: theme.ink3,
        align: doc.rtl ? 'right' : 'left',
        dir: doc.rtl ? 'rtl' : 'ltr',
      });
      if (pageNumber) {
        write(ctx, pageNumber, x + width / 2, y + FOOTER / 2, { size: 11, color: theme.ink3, align: 'center', dir: 'ltr' });
      }
    },
  };
}

/* --------------------------- layouts -------------------------- */

/** Everything on one tall sheet, as wide as the widest draw. */
export function layoutImage(doc: ExportDoc, theme: Theme): Page {
  const pieces = piecesOf(doc, theme);
  const content = Math.max(
    TEXT_WIDTH,
    ...doc.blocks.map((b) => (b.kind === 'bracket' ? bracketSize(b.rounds, columnWidth(b.rounds)).w : 0)),
  );
  const textWidth = Math.min(content, TEXT_WIDTH);
  const items: Placed[] = [];
  let y = MARGIN;
  for (const piece of pieces) {
    const width = piece.bracket ? content : textWidth;
    items.push({ piece, x: MARGIN + (doc.rtl ? content - width : 0), y, width });
    y += piece.h;
  }
  items.push({ piece: footerPiece(theme, doc, null), x: MARGIN, y, width: content });
  return { width: content + 2 * MARGIN, height: y + FOOTER + MARGIN, items };
}

/** A4 pages. Breaks only between rows, tables repeat their header, and a
 *  draw gets pages of its own, upright or sideways as fits better. */
export function layoutPages(doc: ExportDoc, theme: Theme, formatPage: (n: number, total: number) => string): Page[] {
  const pieces = piecesOf(doc, theme);
  const width = PAGE.w - 2 * MARGIN;
  const bottom = PAGE.h - MARGIN - FOOTER;
  const pages: Page[] = [];
  let items: Placed[] = [];
  let y = MARGIN;

  const place = (piece: Piece) => {
    items.push({ piece, x: MARGIN, y, width });
    y += piece.h;
  };
  const flush = () => {
    if (items.length) pages.push({ width: PAGE.w, height: PAGE.h, items });
    items = [];
    y = MARGIN;
  };

  pieces.forEach((piece, index) => {
    if (piece.bracket) {
      // The headings right above the draw belong on its page.
      let keep = items.length;
      while (keep > 0 && items[keep - 1].piece.lead) keep--;
      const leads = items.slice(keep).map((placed) => placed.piece);
      items = items.slice(0, keep);
      flush();

      const block = piece.bracket;
      const column = columnWidth(block.rounds);
      const parts = splitBracket(block.rounds, maxFirstRound(column));
      parts.forEach((rounds, n) => {
        const above = n === 0 ? [...leads] : [];
        if (parts.length > 1) above.push(headingPiece(block.part(n + 1, parts.length), doc.rtl, 13, 30, theme.ink2));
        const aboveHeight = above.reduce((sum, p) => sum + p.h, 0);
        const size = bracketSize(rounds, column);
        const fit = (w: number, h: number) =>
          Math.min(1, (w - 2 * MARGIN) / size.w, (h - 2 * MARGIN - FOOTER - aboveHeight) / size.h);
        const sideways = fit(PAGE.h, PAGE.w) > fit(PAGE.w, PAGE.h);
        const page: Page = sideways ? { width: PAGE.h, height: PAGE.w, items: [] } : { width: PAGE.w, height: PAGE.h, items: [] };
        const scale = fit(page.width, page.height);
        const inner = page.width - 2 * MARGIN;
        let top = MARGIN;
        for (const p of above) {
          page.items.push({ piece: p, x: MARGIN, y: top, width: inner });
          top += p.h;
        }
        page.items.push({
          piece: bracketPiece(theme, block, rounds, doc.rtl),
          x: MARGIN + (inner - size.w * scale) / 2,
          y: top,
          width: size.w,
          scale,
        });
        pages.push(page);
      });
      return;
    }

    // A heading moves down together with what it introduces.
    let needed = piece.h;
    for (let i = index; pieces[i]?.lead && pieces[i + 1] && !pieces[i + 1].bracket; i++) needed += pieces[i + 1].h;
    if (items.length && y + needed > bottom) {
      flush();
      if (piece.repeat) place(piece.repeat);
    }
    place(piece);
  });
  flush();

  pages.forEach((page, i) => {
    page.items.push({
      piece: footerPiece(theme, doc, pages.length > 1 ? formatPage(i + 1, pages.length) : null),
      x: MARGIN,
      y: page.height - MARGIN - FOOTER + 6,
      width: page.width - 2 * MARGIN,
    });
  });
  return pages;
}

export function paintPage(page: Page, scale: number, theme: Theme): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(page.width * scale);
  canvas.height = Math.floor(page.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.scale(scale, scale);
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, page.width, page.height);
  for (const { piece, x, y, width, scale: shrink } of page.items) {
    ctx.save();
    ctx.translate(x, y);
    if (shrink) ctx.scale(shrink, shrink);
    piece.draw(ctx, 0, 0, width);
    ctx.restore();
  }
  return canvas;
}
