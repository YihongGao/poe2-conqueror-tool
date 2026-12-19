// Small pixel helpers shared by the recognizer: area-average resampling and luminance.
import type { Rgba } from './types';

/** Area-average a source rectangle (fractional edges allowed) down to dstW×dstH, returning interleaved RGB floats 0..255. */
export function resizeArea(img: Rgba, sx: number, sy: number, sw: number, sh: number, dstW: number, dstH: number): Float32Array {
  const out = new Float32Array(dstW * dstH * 3);
  const stepX = sw / dstW;
  const stepY = sh / dstH;
  const { data, width, height } = img;
  for (let dy = 0; dy < dstH; dy++) {
    const y0 = sy + dy * stepY;
    const y1 = y0 + stepY;
    for (let dx = 0; dx < dstW; dx++) {
      const x0 = sx + dx * stepX;
      const x1 = x0 + stepX;
      let r = 0, g = 0, b = 0, wsum = 0;
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(height, Math.ceil(y1)); y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.max(0, Math.floor(x0)); x < Math.min(width, Math.ceil(x1)); x++) {
          const w = wy * (Math.min(x + 1, x1) - Math.max(x, x0));
          const i = (y * width + x) * 4;
          r += data[i]! * w;
          g += data[i + 1]! * w;
          b += data[i + 2]! * w;
          wsum += w;
        }
      }
      const o = (dy * dstW + dx) * 3;
      if (wsum > 0) {
        out[o] = r / wsum;
        out[o + 1] = g / wsum;
        out[o + 2] = b / wsum;
      }
    }
  }
  return out;
}

export const luma = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;
