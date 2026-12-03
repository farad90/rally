/**
 * Canvas layout and painting of an ExportDoc. The browser does the Persian
 * and Arabic shaping. Units are CSS-like pixels; the caller sets the scale.
 *
 * The page mirrors for right-to-left languages. A bracket and the set scores
 * stay left-to-right, like a scoreboard.
 */
import type { ExportBlock, ExportDoc, ExportMatch, ExportRound, ExportSlot } from './model';
import type { PersonPhoto } from '../tournament';

/** Photos fetched for the export in progress, by URL. A photo that could not be
 *  fetched (offline, or a host that does not allow it) is simply absent, and
 *  the player's initials are drawn instead. */
const photos = new Map<string, ImageBitmap>();

export async function loadPhotos(doc: ExportDoc): Promise<void> {
  const urls = new Set<string>();
  const collect = (m: ExportMatch) => m.sides.forEach((s) => s.photos.forEach((p) => p.url && urls.add(p.url)));
  for (const block of doc.blocks) {
    if (block.kind === 'bracket') block.rounds.forEach((r) => r.matches.forEach(collect));
    if (block.kind === 'matches') block.matches.forEach(collect);
    if (block.kind === 'orderOfPlay') {
      block.days.forEach((d) => d.rows.forEach((row) => row.forEach((slot) => slot && collect(slot.match))));
    }
  }
  photos.clear();
  await Promise.all(
    [...urls].map(async (url) => {
      try {
        // CORS mode, so the canvas is not tainted and can still be exported.
        const response = await fetch(url, { mode: 'cors' });
        if (!response.ok) return;
        photos.set(url, await createImageBitmap(await response.blob()));
      } catch {
        // Initials are drawn instead.
      }
    }),
  );
}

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
/** A tiebreak set reads 6(7) and needs a wider cell. */
const cellWidth = (set: string) => (set.includes('(') ? 30 : SET_CELL);
const setsWidthOf = (sets: string[]) => sets.reduce((w, set) => w + cellWidth(set), 0);
/** A draw's column grows for long names, between these two. */
const COL_MIN = 212;
const COL_MAX = 300;
const COL_GAP = 18;
const SLOT_H = 82;
const PHOTO_R = 10;
const PHOTO_STEP = PHOTO_R * 2 - 7;
/** Courts shown side by side before the next group goes below. */
const COURTS_PER_ROW = 4;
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

/** Room taken by a side's photos, plus the gap before its name. */
function photoWidth(photoList: PersonPhoto[]): number {
  return photoList.length ? PHOTO_R * 2 + PHOTO_STEP * (photoList.length - 1) + 4 : 0;
}

function drawPhotos(ctx: CanvasRenderingContext2D, theme: Theme, list: PersonPhoto[], left: number, middle: number) {
  list.forEach((photo, i) => {
    const cx = left + PHOTO_R + i * PHOTO_STEP;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, middle, PHOTO_R, 0, Math.PI * 2);
    ctx.clip();
    const image = photo.url ? photos.get(photo.url) : undefined;
    if (image) {
      const side = Math.min(image.width, image.height);
      ctx.drawImage(
        image,
        (image.width - side) / 2,
        (image.height - side) / 2,
        side,
        side,
        cx - PHOTO_R,
        middle - PHOTO_R,
        PHOTO_R * 2,
        PHOTO_R * 2,
      );
    } else {
      ctx.fillStyle = photo.color;
      ctx.fillRect(cx - PHOTO_R, middle - PHOTO_R, PHOTO_R * 2, PHOTO_R * 2);
      write(ctx, photo.initials, cx, middle + 0.5, { size: 8, weight: 700, color: '#ffffff', align: 'center', dir: 'ltr' });
    }
    ctx.restore();
    // A ring in the page colour keeps overlapping photos apart.
    ctx.beginPath();
    ctx.arc(cx, middle, PHOTO_R, 0, Math.PI * 2);
    ctx.strokeStyle = theme.background;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
}

function columnWidth(rounds: ExportRound[]): number {
  const needed = rounds
    .flatMap((r) => r.matches)
    .flatMap((m) => m.sides.map((side) => narrowest(side.name) + photoWidth(side.photos) + setsWidthOf(side.sets) + 26));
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
    const setsWidth = setsWidthOf(side.sets);
    const setsLeft = rtl ? x + 8 : x + w - 8 - setsWidth;
    let cellLeft = setsLeft;
    side.sets.forEach((set) => {
      const cell = cellWidth(set);
      const centre = cellLeft + cell / 2;
      cellLeft += cell;
      write(ctx, set, centre, middle, {
        size: 13,
        weight: side.won ? 700 : 400,
        color: theme.ink,
        align: 'center',
        dir: 'ltr',
      });
    });
    const inset = photoWidth(side.photos);
    if (inset) drawPhotos(ctx, theme, side.photos, rtl ? x + w - 8 - (inset - 4) : x + 8, middle);
    writeName(ctx, side.name, rtl ? x + w - 10 - inset : x + 10 + inset, middle, {
      size: 13,
      weight: side.won ? 700 : 400,
      color: side.muted ? theme.ink3 : theme.ink,
      align: rtl ? 'right' : 'left',
      maxWidth: w - 24 - setsWidth - inset,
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

const SLOT_HEAD = 18;
const SLOT_TITLE = 14;
const slotHeight = (slot: ExportSlot) => SLOT_HEAD + SLOT_TITLE + boxHeight(slot.match);

function drawSlot(ctx: CanvasRenderingContext2D, theme: Theme, slot: ExportSlot, x: number, y: number, w: number) {
  ctx.save();
  roundRect(ctx, x, y, w, slotHeight(slot), 8);
  ctx.clip();
  ctx.fillStyle = theme.winSoft;
  ctx.fillRect(x, y, w, SLOT_HEAD);
  ctx.restore();
  const dir = (value: string) => directionOf(value) ?? 'ltr';
  write(ctx, slot.when, x + 8, y + SLOT_HEAD / 2, {
    size: 11,
    weight: 700,
    color: theme.ink,
    align: 'left',
    maxWidth: slot.estimate ? w * 0.6 : w - 16,
    dir: dir(slot.when),
  });
  if (slot.estimate) {
    write(ctx, slot.estimate, x + w - 8, y + SLOT_HEAD / 2, {
      size: 10,
      color: theme.ink2,
      align: 'right',
      maxWidth: w * 0.36,
      dir: dir(slot.estimate),
    });
  }
  write(ctx, slot.title, x + 8, y + SLOT_HEAD + SLOT_TITLE / 2, {
    size: 10,
    color: theme.ink3,
    align: 'left',
    maxWidth: w - 16,
    dir: dir(slot.title),
  });
  // Like a bracket, the court grid reads left to right in every language.
  drawMatch(ctx, theme, slot.match, x, y + SLOT_HEAD + SLOT_TITLE, w, false);
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, slotHeight(slot), 8);
  ctx.stroke();
}

/** A day's order of play: courts side by side (a few at a time), one row per
 *  position in play. The court names repeat above each page of rows. */
function orderOfPlayPieces(theme: Theme, day: Extract<ExportBlock, { kind: 'orderOfPlay' }>['days'][number]): Piece[] {
  const pieces: Piece[] = [];
  const GAP = 8;
  for (let from = 0; from < day.courts.length; from += COURTS_PER_ROW) {
    const courts = day.courts.slice(from, from + COURTS_PER_ROW);
    const cellWidth = (width: number) => (width - GAP * (COURTS_PER_ROW - 1)) / COURTS_PER_ROW;
    const header: Piece = {
      h: 26,
      lead: true,
      draw: (ctx, x, y, width) => {
        const w = cellWidth(width);
        courts.forEach((court, i) =>
          write(ctx, court, x + i * (w + GAP) + w / 2, y + 13, {
            size: 12,
            weight: 700,
            color: theme.ink2,
            align: 'center',
            maxWidth: w,
            dir: directionOf(court) ?? 'ltr',
          }),
        );
      },
    };
    pieces.push(header);
    for (const row of day.rows) {
      const cells = row.slice(from, from + COURTS_PER_ROW);
      if (cells.every((cell) => cell === null)) continue;
      pieces.push({
        h: Math.max(...cells.map((c) => (c ? slotHeight(c) : 0))) + 8,
        repeat: header,
        draw: (ctx, x, y, width) => {
          const w = cellWidth(width);
          cells.forEach((cell, i) => cell && drawSlot(ctx, theme, cell, x + i * (w + GAP), y, w));
        },
      });
    }
  }
  return pieces;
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
      case 'orderOfPlay':
        return block.days.flatMap((day) => [headingPiece(day.title, rtl, 12, 26, theme.ink2), ...orderOfPlayPieces(theme, day)]);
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
