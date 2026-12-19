// Pixel and coordinate helpers shared by main and renderer. Pure.
import type { Rgba } from '../core/types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}

/** Electron's NativeImage.toBitmap() is BGRA; the recognizer wants RGBA. Returns a new array. */
export function bgraToRgba(bgra: Uint8Array, width: number, height: number): Rgba {
  const n = width * height * 4;
  if (bgra.length < n) throw new Error(`bitmap too short: ${bgra.length} < ${n}`);
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i += 4) {
    data[i] = bgra[i + 2];
    data[i + 1] = bgra[i + 1];
    data[i + 2] = bgra[i];
    data[i + 3] = bgra[i + 3];
  }
  return { width, height, data };
}

/** Maps a rectangle in frame pixels to the window's DIP space, where the frame fills the window. */
export function frameRectToDip(r: Rect, frame: Size, dip: Size): Rect {
  const sx = dip.width / frame.width;
  const sy = dip.height / frame.height;
  return { x: r.x * sx, y: r.y * sy, width: r.width * sx, height: r.height * sy };
}

/** Keeps a dragged panel's top-left on screen, with at least `keep` pixels of it visible, so it can be dragged back. */
export function clampPanel(pos: { x: number; y: number }, size: Size, screen: Size, keep = 80): { x: number; y: number } {
  return {
    x: Math.max(keep - size.width, Math.min(pos.x, screen.width - keep)),
    // The header must stay reachable: never above the screen, never below its bottom edge.
    y: Math.max(0, Math.min(pos.y, screen.height - 40)),
  };
}

/**
 * Top-left for a result panel of `size` beside the game's popup `anchor`: to its right when it
 * fits, else its left, else pinned to the screen edge. Top-aligned with the popup, kept on screen.
 */
export function placePanel(anchor: Rect | null, size: Size, screen: Size, gap = 16, margin = 8): { x: number; y: number } {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  if (!anchor) return { x: clamp((screen.width - size.width) / 2, margin, screen.width - size.width - margin), y: margin };
  const right = anchor.x + anchor.width + gap;
  const left = anchor.x - gap - size.width;
  let x: number;
  if (right + size.width + margin <= screen.width) x = right;
  else if (left >= margin) x = left;
  else x = screen.width - size.width - margin;
  return { x: clamp(x, margin, screen.width - size.width - margin), y: clamp(anchor.y, margin, screen.height - size.height - margin) };
}
