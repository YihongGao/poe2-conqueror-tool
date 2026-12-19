// Reads the army roster screen: your army, the reserves and each general's army. Every troop cell there
// is the enemy-panel cell drawn at 1.25×, with its count in a label box at the bottom centre. The label
// boxes are found first (a light top edge over a black row), so the reader does not depend on where the
// window or the reserve grid sits; empty cells have no label and are skipped.
import { readDigits, type Box } from './digits';
import { luma } from './image';
import { matchTroop, type PortraitTemplates } from './recognize';
import type { Rgba } from './types';

/** Roster cell size over enemy-panel cell size. */
const ROSTER_SCALE = 1.25;
/** Measured at 3840×2160: cell width, and the label box's height, width range and offset below the cell top. */
const CELL_W = 189;
const LABEL = { h: 34, minW: 24, maxW: 90, dy: 116 } as const;
/** Pixels a label's top edge may miss in a row and still count as one edge. */
const EDGE_GAP = 2;
/** Same bar as an enemy cell: below this the cell holds no troop we know. */
const MIN_PORTRAIT = 0.6;

export interface RosterCell {
  troopId: string;
  count: number;
  /** Top-left of the cell, frame pixels. */
  x: number;
  y: number;
  /** Portrait match score and its margin over the runner-up. */
  score: number;
  margin: number;
}

/** Count label boxes the size of the roster's, as their outer rectangle in frame pixels. */
export function findLabelBoxes(frame: Rgba): Box[] {
  const { width: W, height: H, data } = frame;
  const s = H / 2160;
  const L = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) L[i] = luma(data[p]!, data[p + 1]!, data[p + 2]!);
  const minW = Math.round(LABEL.minW * s), maxW = Math.round(LABEL.maxW * s), h = Math.round(LABEL.h * s);
  const boxes: Box[] = [];
  const close = (y: number, x0: number, x1: number): void => {
    const run = x1 - x0 + 1;
    if (run < minW || run > maxW) return;
    let dark = 0, n = 0;
    for (let k = 3; k < run - 3; k++, n++) if (L[(y + Math.round(4 * s)) * W + x0 + k]! < 45) dark++;
    // The side borders are the columns just outside the run (two, for a capture resampled by a pixel),
    // fading from bright to dim.
    const side = (row: number, x: number) => Math.max(L[row * W + x]!, L[row * W + x + (x < x0 ? -1 : 1)]!);
    let edge = 0;
    for (let k = 0; k < h - 4; k++) if (side(y + k, x0 - 1) >= 50 && side(y + k, x1 + 1) >= 50) edge++;
    if (dark / n > 0.85 && edge / (h - 4) > 0.8) boxes.push({ x: x0 - 1, y, w: run + 2, h });
  };
  for (let y = 1; y < H - h - 2; y++) {
    // A run of light pixels over the black inside (one row down, or two when a resampled capture blurs
    // the edge); the edge has the odd dim pixel, so a short break does not end it.
    let start = -1, last = -1;
    for (let x = 2; x < W - 2; x++) {
      const top = L[y * W + x]!, below = Math.min(L[(y + 1) * W + x]!, L[(y + 2) * W + x]!);
      if (top >= 100 && below <= 40 && top - below >= 80) {
        if (start < 0) start = x;
        last = x;
      } else if (start >= 0 && x - last > EDGE_GAP) {
        close(y, start, last);
        start = -1;
      }
    }
    if (start >= 0) close(y, start, last);
  }
  return boxes;
}

/** Every troop cell on the roster screen, top to bottom then left to right; empty when this is not that screen. */
export function recognizeRoster(frame: Rgba, templates: PortraitTemplates): RosterCell[] {
  const s = frame.height / 2160;
  const cells: RosterCell[] = [];
  for (const box of findLabelBoxes(frame)) {
    const x = box.x + box.w / 2 - (CELL_W * s) / 2;
    const y = box.y - LABEL.dy * s;
    if (x < 0 || y < 0) continue;
    const m = matchTroop(frame, templates, x, y, ROSTER_SCALE * s);
    if (m.best < MIN_PORTRAIT) continue;
    const inset = Math.max(1, Math.round(2 * s));
    const text = readDigits(frame, { x: box.x + inset, y: box.y + inset, w: box.w - 2 * inset, h: box.h - 2 * inset });
    if (text.count === null) continue;
    cells.push({ troopId: templates.troopIds[m.bestI]!, count: text.count, x: Math.round(x), y: Math.round(y), score: m.best, margin: m.best - m.second });
  }
  return cells.sort((a, b) => a.y - b.y || a.x - b.x);
}
