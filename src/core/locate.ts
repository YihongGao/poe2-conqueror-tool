// Finds the enemy army grid in a full game frame. Every troop cell is framed by a 2 px red border
// (a vertical gradient from light to dark red), so the grid shows up as 2×4 pairs of long vertical red
// lines. All distances are the 3840×2160 values times scale = frame.height / 2160.
import type { Rgba } from './types';

/** Measured on 3840×2160 frames. */
export const CELL_OUTER = { w: 151, h: 130 } as const;
export const CELL_PITCH = { x: 162, y: 141 } as const;
/** Inside the 2 px border. */
export const CELL_INNER = { dx: 2, dy: 2, w: 147, h: 126 } as const;

export interface Grid {
  /** Top-left of the outer frame of slot 0, in frame pixels. */
  x: number;
  y: number;
  scale: number;
  /** Which of the 8 slots had a cell frame (index 0..3 = top row, 4..7 = bottom row). */
  present: boolean[];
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

/** A run survives this many non-red pixels in a row, so a slightly resampled border (e.g. a 3841×2161 capture) still counts. */
const MAX_GAP = 4;

/** Vertical runs of border-red pixels whose length matches a cell frame's height. */
function findLines(frame: Rgba, scale: number): Line[] {
  const { width, height, data } = frame;
  const lo = CELL_OUTER.h * scale * 0.9;
  const hi = CELL_OUTER.h * scale * 1.1;
  const run = new Int32Array(width);
  const lines: Line[] = [];
  const close = (x: number, endY: number): void => {
    const len = run[x]!;
    if (len >= lo && len <= hi) lines.push({ x, y: endY - len });
    run[x] = 0;
  };
  for (let y = 0; y < height; y++) {
    let i = y * width * 4;
    for (let x = 0; x < width; x++, i += 4) {
      if (isBorderRed(data[i]!, data[i + 1]!, data[i + 2]!)) run[x]!++;
      else if (run[x]! > 0) close(x, y);
    }
  }
  for (let x = 0; x < width; x++) if (run[x]! > 0) close(x, height);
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

/** The 2×4 grid, or null when fewer than 3 cell frames line up (no enemy army panel on screen). */
export function locateGrid(frame: Rgba): Grid | null {
  const scale = frame.height / 2160;
  const cells = findCells(findLines(frame, scale), scale);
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
          best = { x: ox, y: oy, scale, present };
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
