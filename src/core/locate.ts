// Finds the enemy army grid in a full game frame. Every troop cell is framed by a 2 px red border
// (a vertical gradient from light to dark red), so the grid shows up as 2×4 pairs of long vertical red
// lines. All distances are the 3840×2160 values times the scale: frame.height / 2160 for the 16:9 screens the game
// sizes its interface by, or a scale found from a box the player drew round the grid.
import type { Rgba } from './types';

/** Measured on 3840×2160 frames. */
export const CELL_OUTER = { w: 151, h: 130 } as const;
export const CELL_PITCH = { x: 162, y: 141 } as const;
/** Inside the 2 px border. */
export const CELL_INNER = { dx: 2, dy: 2, w: 147, h: 126 } as const;

/** The grid's size at 4K: four cells across, two down. */
export const GRID_4K = { w: 3 * CELL_PITCH.x + CELL_OUTER.w, h: CELL_PITCH.y + CELL_OUTER.h } as const;

/** Where to look and at what size, when the frame's height does not give the panel's size. */
export interface Look {
  /** Panel size over its size on a 3840×2160 frame. */
  scale?: number;
  /** Frame pixels to search: a box the player drew round the grid. With no scale, the scale is found from it. */
  area?: Box;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Grid {
  /** Top-left of the outer frame of slot 0, in frame pixels. */
  x: number;
  y: number;
  scale: number;
  /** Which of the 8 slots had a cell frame (index 0..3 = top row, 4..7 = bottom row). */
  present: boolean[];
  /** The cell frames found: their column 0..3 and left edge. */
  cells: { col: number; x: number }[];
}

interface Line {
  x: number;
  y: number;
}

interface Column extends Line {
  /** Summed redness (r - max(g, b)) over the run. */
  weight: number;
}

// Loose enough for a border blurred by resampling; the line position comes from the redness-weighted
// centre of neighbouring columns (see mergeColumns), so a faint extra column does not shift it.
const isBorderRed = (r: number, g: number, b: number): boolean => r >= 80 && r - g >= 45 && r - b >= 45;

/**
 * A run survives this many non-red pixels in a row (at 4K, scaled), so a border broken by resampling or, at 1080p,
 * by a bright portrait bleeding into its one-pixel line still counts. Well under the 11 px between two cells' frames.
 */
const MAX_GAP = 4;

/** Vertical runs of border-red pixels in `area` whose length matches a cell frame's height. */
function findLines(frame: Rgba, scale: number, area: Box): Line[] {
  const { width, data } = frame;
  const lo = CELL_OUTER.h * scale * 0.9;
  const hi = CELL_OUTER.h * scale * 1.1;
  const gap = Math.max(1, Math.round(MAX_GAP * scale));
  // Per column: where the current run started and the last red row in it, -1 with no run.
  const start = new Int32Array(width).fill(-1);
  const last = new Int32Array(width).fill(-1);
  const lines: Line[] = [];
  const close = (x: number): void => {
    const len = last[x]! - start[x]! + 1;
    if (len >= lo && len <= hi) lines.push({ x, y: start[x]! });
    start[x] = -1;
  };
  const x1 = area.x + area.w, y1 = area.y + area.h;
  for (let y = area.y; y < y1; y++) {
    let i = (y * width + area.x) * 4;
    for (let x = area.x; x < x1; x++, i += 4) {
      if (isBorderRed(data[i]!, data[i + 1]!, data[i + 2]!)) {
        if (start[x]! < 0) start[x] = y;
        last[x] = y;
      } else if (start[x]! >= 0 && y - last[x]! > gap) close(x);
    }
  }
  for (let x = area.x; x < x1; x++) if (start[x]! >= 0) close(x);
  return lines;
}

/** Cell frames: a left line and a right line one cell-width apart at the same height. */
function findCells(lines: Line[], scale: number): Line[] {
  const dx = (CELL_OUTER.w - 1) * scale;
  const tol = Math.max(2, 2 * scale);
  const cells: Line[] = [];
  for (const l of lines) {
    const right = lines.some((r) => Math.abs(r.x - (l.x + dx)) <= tol && Math.abs(r.y - l.y) <= tol);
    const dup = cells.some((c) => Math.abs(c.x - l.x) <= tol && Math.abs(c.y - l.y) <= tol);
    if (right && !dup) cells.push(l);
  }
  return cells;
}

/**
 * The 2×4 grid, or null when fewer than 3 cell frames line up (no enemy army panel on screen). A drawn box with no
 * scale is searched at sizes around the box's own; the best fit's scale is then measured from its cells' spacing, as
 * a hand-drawn box is only roughly the grid's size.
 */
export function locateGrid(frame: Rgba, look: Look = {}): Grid | null {
  const whole = { x: 0, y: 0, w: frame.width, h: frame.height };
  const area = look.area ? clip(look.area, whole) : whole;
  if (look.scale !== undefined || !look.area) return locateAt(frame, look.scale ?? frame.height / 2160, area);
  const guess = (area.w / GRID_4K.w + area.h / GRID_4K.h) / 2;
  let best: Grid | null = null;
  for (let f = 0.7; f <= 1.3; f += 0.03) {
    const g = locateAt(frame, guess * f, area);
    if (g && (!best || filled(g) > filled(best))) best = g;
  }
  if (!best) return null;
  const measured = measureScale(best);
  return measured === null ? best : (locateAt(frame, measured, area) ?? best);
}

const filled = (g: Grid): number => g.present.filter(Boolean).length;

function clip(b: Box, to: Box): Box {
  const x = Math.max(to.x, Math.round(b.x)), y = Math.max(to.y, Math.round(b.y));
  return { x, y, w: Math.max(0, Math.min(to.x + to.w, Math.round(b.x + b.w)) - x), h: Math.max(0, Math.min(to.y + to.h, Math.round(b.y + b.h)) - y) };
}

/** The scale the found cells' spacing says: cells line up to a pixel, while the search scale is only within 10%. */
function measureScale(g: Grid): number | null {
  const cols = g.cells.map((c) => c.col);
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const mk = mean(cols), mx = mean(g.cells.map((c) => c.x));
  let cov = 0, vk = 0;
  for (const c of g.cells) {
    cov += (c.col - mk) * (c.x - mx);
    vk += (c.col - mk) ** 2;
  }
  return vk > 0 ? cov / vk / CELL_PITCH.x : null;
}

function locateAt(frame: Rgba, scale: number, area: Box): Grid | null {
  const cells = findCells(findLines(frame, scale, area), scale);
  const px = CELL_PITCH.x * scale;
  const py = CELL_PITCH.y * scale;
  const tol = Math.max(2, 2 * scale);
  let best: Grid | null = null;
  let bestCount = 2;
  for (const c of cells) {
    for (let k = 0; k < 4; k++) {
      for (let j = 0; j < 2; j++) {
        const ox = c.x - k * px;
        const oy = c.y - j * py;
        const present = Array.from({ length: 8 }, (_, s) =>
          cells.some((d) => Math.abs(d.x - (ox + (s % 4) * px)) <= tol && Math.abs(d.y - (oy + Math.floor(s / 4) * py)) <= tol),
        );
        const count = present.filter(Boolean).length;
        if (count > bestCount) {
          bestCount = count;
          const found = cells.flatMap((d) => {
            const col = Math.round((d.x - ox) / px);
            const row = Math.round((d.y - oy) / py);
            const onGrid = Math.abs(d.x - (ox + col * px)) <= tol && Math.abs(d.y - (oy + row * py)) <= tol;
            return col >= 0 && col < 4 && row >= 0 && row < 2 && onGrid ? [{ col, x: d.x }] : [];
          });
          best = { x: ox, y: oy, scale, present, cells: found };
        }
      }
    }
  }
  return best;
}

/** Outer frame of one slot. */
export function cellRect(grid: Grid, slot: number): { x: number; y: number; w: number; h: number } {
  const s = grid.scale;
  return {
    x: grid.x + (slot % 4) * CELL_PITCH.x * s,
    y: grid.y + Math.floor(slot / 4) * CELL_PITCH.y * s,
    w: CELL_OUTER.w * s,
    h: CELL_OUTER.h * s,
  };
}
