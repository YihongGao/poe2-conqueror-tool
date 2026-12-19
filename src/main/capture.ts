// One screenshot of the game through Electron's desktopCapturer. Read-only: it never touches the
// game process or sends it input.
import { desktopCapturer, nativeImage, type Display, type NativeImage } from 'electron';
import { readFileSync } from 'node:fs';
import { bgraToRgba } from '../shared/geometry';
import type { Rgba } from '../core/types';

const GAME_WINDOW = 'Path of Exile 2';

export function toRgba(img: NativeImage): Rgba {
  const { width, height } = img.getSize();
  return bgraToRgba(img.toBitmap(), width, height);
}

export function loadPng(file: string): Rgba {
  const img = nativeImage.createFromBuffer(readFileSync(file));
  if (img.isEmpty()) throw new Error(`cannot decode ${file}`);
  return toRgba(img);
}

/** The game window when it can be captured, else the whole display, at the display's native pixels. */
export async function captureGame(display: Display): Promise<Rgba> {
  const thumbnailSize = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) };
  // A first call with a 0×0 thumbnail only lists windows, which is cheap; the full-size thumbnail
  // is then requested for the kind of source that will be used.
  const listing = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 } });
  const game = listing.find((s) => s.name.includes(GAME_WINDOW));
  if (game) {
    const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize });
    const img = sources.find((s) => s.id === game.id)?.thumbnail;
    if (img && !img.isEmpty()) return toRgba(img);
  }
  const screens = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize });
  const src = screens.find((s) => s.display_id === String(display.id)) ?? screens[0];
  if (!src || src.thumbnail.isEmpty()) throw new Error('no screen source');
  return toRgba(src.thumbnail);
}
