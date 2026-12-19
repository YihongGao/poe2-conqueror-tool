// Reads the army roster screen: your army, the reserves and each general's army. Every troop cell there
// is the enemy-panel cell drawn at 1.25×, with its count in a label box at the bottom centre. The label
// boxes are found first (a light top edge over a black row), so the reader does not depend on where the
// window or the reserve grid sits; empty cells have no label and are skipped.
import { readDigits, type Box, type CountReading } from './digits';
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
export function findLabelBoxes(frame: Rgba, s = frame.height / 2160): Box[] {
  const { width: W, height: H, data } = frame;
  const L = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) L[i] = luma(data[p]!, data[p + 1]!, data[p + 2]!);
  const minW = Math.round(LABEL.minW * s), maxW = Math.round(LABEL.maxW * s), h = Math.round(LABEL.h * s);
  const boxes: Box[] = [];
  const close = (y: number, x0: number, x1: number): void => {
    const run = x1 - x0 + 1;
    if (run < minW || run > maxW) return;
    let dark = 0, n = 0;
    for (let k = 3; k < run - 3; k++, n++) if (L[(y + Math.round(4 * s)) * W + x0 + k]! < 45) dark++;
    if (dark / n <= 0.85) return;
    // The sides: walk out from the middle of the edge along the black band under it (above the digits, so a wide
    // "1,000" touching a border lower down does not stop the walk) to the first column that is not black, and check
    // it is a border lit down the box. Background beside the box can extend the top edge by several pixels at 1080p
    // and has bright streaks of its own, but those lie outside the border the walk meets first.
    const band = Math.max(2, Math.round(3 * s));
    // The row right under the edge may still carry its blur (as in finding the edge) but is clearly darker than it.
    const black = (x: number) => {
      if (L[(y + 1) * W + x]! >= Math.max(45, (L[y * W + x]! * 2) / 3)) return false;
      for (let k = 2; k <= band + 1; k++) if (L[(y + k) * W + x]! >= 45) return false;
      return true;
    };
    // A capture resampled by a pixel blurs the border over two columns, so the next one out counts too.
    const lit = (x: number, outward: number) => {
      let n = 0;
      for (let k = 0; k < h - 4; k++) if (Math.max(L[(y + k) * W + x]!, L[(y + k) * W + x + outward]!) >= 50) n++;
      return n / (h - 4) > 0.8;
    };
    const mid = Math.round((x0 + x1) / 2);
    if (!black(mid)) return;
    let left = mid, right = mid;
    while (left > 1 && black(left)) left--;
    while (right < W - 2 && black(right)) right++;
    if (!lit(left, -1) || !lit(right, 1) || right - left - 1 < minW || right - left - 1 > maxW) return;
    // The top edge can be two rows thick: the box found on its lower row, right over the black inside, wins.
    const same = boxes.findIndex((b) => Math.abs(b.x - left) <= 2 && Math.abs(b.y - y) <= 2);
    if (same >= 0) boxes.splice(same, 1);
    boxes.push({ x: left, y, w: right - left + 1, h });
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

/**
 * Every troop cell on the roster screen, top to bottom then left to right; empty when this is not that screen.
 * `scale` is the interface's size over its size at 4K, when the frame's height does not give it.
 */
export function recognizeRoster(frame: Rgba, templates: PortraitTemplates, scale?: number): RosterCell[] {
  return readRoster(frame, templates, scale).map((r) => r.cell);
}

/** The roster's cells with the count reading behind each, for the digit template builder. */
export function readRoster(frame: Rgba, templates: PortraitTemplates, s = frame.height / 2160): { cell: RosterCell; text: CountReading }[] {
  const cells: { cell: RosterCell; text: CountReading }[] = [];
  for (const box of findLabelBoxes(frame, s)) {
    const x = box.x + box.w / 2 - (CELL_W * s) / 2;
    const y = box.y - LABEL.dy * s;
    if (x < 0 || y < 0) continue;
    const m = matchTroop(frame, templates, x, y, ROSTER_SCALE * s);
    if (m.best < MIN_PORTRAIT) continue;
    const inset = Math.max(1, Math.round(2 * s));
    const text = readDigits(frame, { x: box.x + inset, y: box.y + inset, w: box.w - 2 * inset, h: box.h - 2 * inset });
    if (text.count === null) continue;
    cells.push({ cell: { troopId: templates.troopIds[m.bestI]!, count: text.count, x: Math.round(x), y: Math.round(y), score: m.best, margin: m.best - m.second }, text });
  }
  // Cells of one row can sit a pixel apart, so a row is every cell within half a cell of the row's first.
  cells.sort((a, b) => a.cell.y - b.cell.y);
  const row = new Map<RosterCell, number>();
  let rowY = -Infinity, rowIndex = -1;
  for (const { cell } of cells) {
    if (cell.y - rowY > (CELL_W * s) / 2) [rowY, rowIndex] = [cell.y, rowIndex + 1];
    row.set(cell, rowIndex);
  }
  return cells.sort((a, b) => row.get(a.cell)! - row.get(b.cell)! || a.cell.x - b.cell.x);
}
