// The panel sizes a drawn box measured, remembered per capture size, for screens where the frame's height does not
// give the interface's size (another aspect ratio, the game's interface scale). Main owns the file; pure here.
import type { Size } from './geometry';

/** Panel size over its size on a 3840×2160 frame, keyed by capture size, e.g. "1920x1080". */
export type PanelScales = Record<string, number>;

export const frameKey = (f: Size): string => `${f.width}x${f.height}`;

/** Keeps only well-formed entries of what is on disk. */
export function parsePanelScales(raw: unknown): PanelScales {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([k, v]) => /^\d+x\d+$/.test(k) && typeof v === 'number' && v > 0.1 && v < 3));
}
