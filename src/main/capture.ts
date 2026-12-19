// One screenshot of the display the game is on, through Electron's desktopCapturer. Read-only: it
// never touches the game process or sends it input.
import { desktopCapturer, nativeImage, screen, type Display, type NativeImage } from 'electron';
import koffi from 'koffi';
import { readFileSync } from 'node:fs';
import { bgraToRgba } from '../shared/geometry';
import type { Rgba } from '../core/types';

export function toRgba(img: NativeImage): Rgba {
  const { width, height } = img.getSize();
  return bgraToRgba(img.toBitmap(), width, height);
}

export function loadPng(file: string): Rgba {
  const img = nativeImage.createFromBuffer(readFileSync(file));
  if (img.isEmpty()) throw new Error(`cannot decode ${file}`);
  return toRgba(img);
}

// Electron only gives a display's size in DIP, rounded: at 210% a 3840×2160 screen is 1829×1029 DIP,
// which multiplies back to 3841×2161, and a capture of that size is resampled by a pixel. Windows
// knows the real size: GetMonitorInfoW returns physical pixels to a DPI-aware process like Electron.
const user32 = koffi.load('user32.dll');
const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
const MONITORINFO = koffi.struct('MONITORINFO', { cbSize: 'uint32', rcMonitor: RECT, rcWork: RECT, dwFlags: 'uint32' });
const POINT = koffi.struct('POINT', { x: 'long', y: 'long' });
const MonitorFromPoint = user32.func('void* __stdcall MonitorFromPoint(POINT pt, uint32 flags)');
const GetMonitorInfoW = user32.func('bool __stdcall GetMonitorInfoW(void* monitor, _Inout_ MONITORINFO* info)');
const MONITOR_DEFAULTTONEAREST = 2;

interface WinRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The display's size in physical pixels. */
export function physicalSize(display: Display): { width: number; height: number } {
  const { x, y, width, height } = display.bounds;
  const centre = screen.dipToScreenPoint({ x: x + width / 2, y: y + height / 2 });
  const info: { cbSize: number; rcMonitor: WinRect; rcWork: WinRect; dwFlags: number } = {
    cbSize: koffi.sizeof(MONITORINFO),
    rcMonitor: { left: 0, top: 0, right: 0, bottom: 0 },
    rcWork: { left: 0, top: 0, right: 0, bottom: 0 },
    dwFlags: 0,
  };
  if (!GetMonitorInfoW(MonitorFromPoint(centre, MONITOR_DEFAULTTONEAREST), info)) {
    return { width: Math.round(width * display.scaleFactor), height: Math.round(height * display.scaleFactor) };
  }
  return { width: info.rcMonitor.right - info.rcMonitor.left, height: info.rcMonitor.bottom - info.rcMonitor.top };
}

/**
 * The whole display at its physical pixels. The game runs borderless fullscreen, so the display is the
 * game; capturing the screen is one source instead of a full-size thumbnail of every open window
 * (measured 0.4–0.6 s against 0.8–1.0 s with 8 windows open).
 */
export async function captureGame(display: Display): Promise<Rgba> {
  const screens = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: physicalSize(display) });
  const src = screens.find((s) => s.display_id === String(display.id)) ?? screens[0];
  if (!src || src.thumbnail.isEmpty()) throw new Error('no screen source');
  return toRgba(src.thumbnail);
}
