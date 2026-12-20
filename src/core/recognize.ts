// Screen recognition: finds the enemy army panel in a full game frame and reads its 8 slots
// (troop and count). Pure TypeScript over RGBA pixels, no I/O.
import { readCount, readDigits, scaledBox, type Box } from './digits';
import { resizeArea } from './image';
import { CELL_INNER, CELL_OUTER, CELL_PITCH, cellRect, locateGrid, type Grid, type Look } from './locate';
import type { EnemyArmy, Rgba } from './types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Cells and portraits are compared at this size (about half of a 4K cell). */
const MATCH_W = 74;
const MATCH_H = 63;
/** Part of a cell the count label covers (fractions of the inner box); left out of the troop match. */
const LABEL = { x0: 0.2, x1: 0.8, y0: 0.66, y1: 1 } as const;

const LABEL_MASK = (() => {
  const keep = new Uint8Array(MATCH_W * MATCH_H);
  for (let y = 0; y < MATCH_H; y++) {
    for (let x = 0; x < MATCH_W; x++) {
      const inLabel = x / MATCH_W >= LABEL.x0 && x / MATCH_W < LABEL.x1 && y / MATCH_H >= LABEL.y0;
      keep[y * MATCH_W + x] = inLabel ? 0 : 1;
    }
  }
  return keep;
})();

/** Per-troop reference images, built once from data/portraits/*.png. */
export interface PortraitTemplates {
  readonly troopIds: string[];
  /** Per troop: the masked, per-channel centred, unit-length pixel vector at MATCH_W×MATCH_H. */
  readonly vectors: Float32Array[];
}

/** Centre each channel over the unmasked pixels and scale to unit length; masked pixels become 0. */
function normalise(rgb: Float32Array): Float32Array {
  const out = new Float32Array(rgb.length);
  let norm = 0;
  for (let c = 0; c < 3; c++) {
    let sum = 0;
    let n = 0;
    for (let p = 0; p < LABEL_MASK.length; p++) {
      if (LABEL_MASK[p]) {
        sum += rgb[p * 3 + c]!;
        n++;
      }
    }
    const mean = sum / n;
    for (let p = 0; p < LABEL_MASK.length; p++) {
      if (LABEL_MASK[p]) {
        const v = rgb[p * 3 + c]! - mean;
        out[p * 3 + c] = v;
        norm += v * v;
      }
    }
  }
  const inv = norm > 0 ? 1 / Math.sqrt(norm) : 0;
  for (let i = 0; i < out.length; i++) out[i]! *= inv;
  return out;
}

export function buildTemplates(portraits: { troopId: string; image: Rgba }[]): PortraitTemplates {
  return {
    troopIds: portraits.map((p) => p.troopId),
    vectors: portraits.map((p) => normalise(resizeArea(p.image, 0, 0, p.image.width, p.image.height, MATCH_W, MATCH_H))),
  };
}

export interface SlotReading {
  /** 0..1, how sure the slot is (troop and count); the UI flags low ones for the player to check. */
  confidence: number;
  /** Raw normalised cross-correlation of the best portrait. */
  score: number;
  /** The second-best portrait and its score. */
  runnerUp: { troopId: string; score: number } | null;
  /** The digit reading behind `count`: weakest per-digit best score and margin to the next digit. */
  digits: { score: number; margin: number };
}

export interface Recognition {
  /** Where the 2×4 grid was found in the frame, or null when no enemy army panel is on screen. */
  panel: Rect | null;
  army: EnemyArmy;
  /** Parallel to `army`; null for empty slots. */
  slots: (SlotReading | null)[];
  /** The 需求 box under the panel: the least 戰力 our side needs to attack, null when it could not be read. */
  minPower: number | null;
  /** The battle requires a Siege Weapon, which takes one of our back row's two middle slots. */
  siege: boolean;
  /** The panel's size over its size at 4K, null with no panel: what a drawn box measured, to remember. */
  scale: number | null;
}

export function matchTroop(frame: Rgba, templates: PortraitTemplates, x: number, y: number, scale: number) {
  const cell = normalise(resizeArea(frame, x + CELL_INNER.dx * scale, y + CELL_INNER.dy * scale, CELL_INNER.w * scale, CELL_INNER.h * scale, MATCH_W, MATCH_H));
  let best = -1, bestI = -1, second = -1, secondI = -1;
  for (let t = 0; t < templates.vectors.length; t++) {
    const v = templates.vectors[t]!;
    let dot = 0;
    for (let i = 0; i < v.length; i++) dot += v[i]! * cell[i]!;
    if (dot > best) {
      second = best; secondI = bestI;
      best = dot; bestI = t;
    } else if (dot > second) {
      second = dot; secondI = t;
    }
  }
  return { best, bestI, second, secondI };
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Calibrated on the twelve fixtures (npm run calibrate, npm run glyphs): every correct portrait scored 0.763 or
 * more and the best wrong one never passed 0.689 (smallest margin 0.230), so 0.60 → 0 and 0.76 → 1, which keeps
 * the best wrong portrait at 0.56, under the UI's 0.6. Correct digits scored 0.921 or more with margin 0.267 or
 * more when read by templates built without that screenshot.
 */
function confidence(troop: { best: number; second: number }, digits: { score: number; margin: number }): number {
  const portrait = Math.min(clamp01((troop.best - 0.6) / 0.16), clamp01((troop.best - troop.second) / 0.2));
  const count = Math.min(clamp01((digits.score - 0.5) / 0.2), clamp01(digits.margin / 0.15));
  return Math.min(portrait, count);
}

/**
 * The 需求 number sits this far below the grid's bottom edge (3840×2160 px); a Siege Weapon line above it pushes it
 * further down, so where it reads tells the two battles apart. Read on all twelve fixtures with the count glyphs.
 */
const REQUIREMENT = { dx: 320, w: 130, h: 36, plainDy: 98, siegeDy: 184 } as const;
/**
 * Below this the better of the two places holds no number. On the 27 fixtures, each read with templates built without
 * it, the true 需求 scored 0.70 or more and what lay at the other place 0.65 at most, but never more than the true one
 * less 0.19: which place reads better is the surer sign, and this only says there is a number at all.
 */
const REQUIREMENT_SCORE = 0.5;

/** Where the 需求 number sits: with a Siege Weapon line above it, or without. */
export function requirementBox(grid: Grid, siege: boolean): Box {
  const bottom = (CELL_PITCH.y + CELL_OUTER.h) * grid.scale;
  return scaledBox(grid.x, grid.y + bottom, REQUIREMENT.dx, siege ? REQUIREMENT.siegeDy : REQUIREMENT.plainDy, REQUIREMENT.w, REQUIREMENT.h, grid.scale);
}

function readRequirement(frame: Rgba, grid: Grid): { minPower: number | null; siege: boolean } {
  const plain = readDigits(frame, requirementBox(grid, false));
  const siege = readDigits(frame, requirementBox(grid, true));
  const isSiege = siege.score > plain.score;
  const best = isSiege ? siege : plain;
  return best.count !== null && best.score >= REQUIREMENT_SCORE ? { minPower: best.count, siege: isSiege } : { minPower: null, siege: false };
}

/** A framed cell with no count and no clear portrait is an empty slot. */
const EMPTY_SCORE = 0.6;

export function recognizeArmy(frame: Rgba, templates: PortraitTemplates, look: Look = {}): Recognition {
  const grid = locateGrid(frame, look);
  const army: EnemyArmy = Array(8).fill(null);
  const slots: (SlotReading | null)[] = Array(8).fill(null);
  if (!grid) return { panel: null, army, slots, minPower: null, siege: false, scale: null };
  for (let s = 0; s < 8; s++) {
    if (!grid.present[s]) continue;
    const r = cellRect(grid, s);
    const m = matchTroop(frame, templates, r.x, r.y, grid.scale);
    const count = readCount(frame, r.x, r.y, grid.scale);
    if (count.count === null && m.best < EMPTY_SCORE) continue;
    army[s] = { troopId: templates.troopIds[m.bestI]!, count: count.count ?? 0 };
    slots[s] = {
      confidence: count.count === null ? 0 : confidence(m, count),
      score: m.best,
      runnerUp: m.secondI >= 0 ? { troopId: templates.troopIds[m.secondI]!, score: m.second } : null,
      digits: { score: count.score, margin: count.margin },
    };
  }
  const last = cellRect(grid, 7);
  const first = cellRect(grid, 0);
  return { panel: { x: first.x, y: first.y, width: last.x + last.w - first.x, height: last.y + last.h - first.y }, army, slots, ...readRequirement(frame, grid), scale: grid.scale };
}
