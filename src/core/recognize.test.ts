import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { fixtureNumbers, loadTemplates, screenshot, truthArmy, truthRequirement } from '../../tools/fixtureIo';
import { buildTemplates, recognizeArmy, type PortraitTemplates } from './recognize';

const FIXTURES = fixtureNumbers();
const truth = (n: number) => ({ army: truthArmy(n) });

let templates: PortraitTemplates;
beforeAll(() => {
  templates = loadTemplates();
});

describe('recognizeArmy on real screenshots', () => {
  it.each(FIXTURES)('army-%i matches its truth file exactly', (n) => {
    const rec = recognizeArmy(screenshot(n), templates);
    expect(rec.panel).not.toBeNull();
    expect(rec.army).toEqual(truth(n).army);
    for (const s of rec.slots) expect(s!.confidence).toBeGreaterThan(0.9);
  });

  it.each(FIXTURES)('army-%i reads the 需求 戰力 and whether a Siege Weapon is required', (n) => {
    const rec = recognizeArmy(screenshot(n), templates);
    expect({ minPower: rec.minPower, siege: rec.siege }).toEqual(truthRequirement(n));
  });

  // At 210% display scaling Electron reports 1829×1029 DIP, and a capture sized from it comes out
  // 3841×2161: the frame is resampled by one pixel, which blurs the 2 px cell borders.
  it.each([
    [1, 3841, 2161],
    [8, 3839, 2159],
  ])('army-%i resampled to %i×%i still matches its truth file', async (n, width, height) => {
    const src = screenshot(n);
    const { data, info } = await sharp(Buffer.from(src.data), { raw: { width: src.width, height: src.height, channels: 4 } })
      .resize(width, height, { kernel: 'lanczos3' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const rec = recognizeArmy({ width: info.width, height: info.height, data }, templates);
    expect(rec.army).toEqual(truth(n).army);
  });

  it('separates right portraits from wrong ones by a wide margin', () => {
    for (const n of FIXTURES) {
      for (const s of recognizeArmy(screenshot(n), templates).slots) {
        expect(s!.score).toBeGreaterThan(0.75);
        expect(s!.score - s!.runnerUp!.score).toBeGreaterThan(0.2);
      }
    }
  });

  it('returns no panel when the popup is not on screen', () => {
    const frame = screenshot(1);
    const rec = recognizeArmy(frame, templates);
    const p = rec.panel!;
    const painted = { ...frame, data: new Uint8Array(frame.data) };
    for (let y = p.y - 20; y < p.y + p.height + 20; y++) {
      for (let x = p.x - 20; x < p.x + p.width + 20; x++) {
        const i = (y * frame.width + x) * 4;
        painted.data.set([30, 40, 30, 255], i);
      }
    }
    const none = recognizeArmy(painted, templates);
    expect(none.panel).toBeNull();
    expect(none.army).toEqual(Array(8).fill(null));
  });

  it('returns a frame of another screen (no popup) as panel null', () => {
    const frame = screenshot(1);
    // The right half of the frame is the inventory panel: red items there must not read as a grid.
    const right = { width: 1000, height: frame.height, data: new Uint8Array(1000 * frame.height * 4) };
    for (let y = 0; y < frame.height; y++) right.data.set(frame.data.subarray((y * frame.width + 2840) * 4, (y * frame.width + 3840) * 4), y * 1000 * 4);
    expect(recognizeArmy(right, templates).panel).toBeNull();
  });

  it('reads a framed cell with no troop and no count as an empty slot', () => {
    const frame = screenshot(1);
    const p = recognizeArmy(frame, templates).panel!;
    const blank = { ...frame, data: new Uint8Array(frame.data) };
    // Slot 3 (top row, last column): fill the inside of its frame, keep the red border.
    for (let y = p.y + 4; y < p.y + 126; y++) {
      for (let x = p.x + 3 * 162 + 4; x < p.x + 3 * 162 + 146; x++) blank.data.set([20, 22, 28, 255], (y * frame.width + x) * 4);
    }
    const rec = recognizeArmy(blank, templates);
    expect(rec.army[3]).toBeNull();
    expect(rec.army.filter(Boolean)).toHaveLength(7);
    expect(rec.army[0]).toEqual(truth(1).army[0]);
  });

  it('builds one template per troop', () => {
    expect(templates.troopIds).toHaveLength(77);
    expect(buildTemplates([]).troopIds).toEqual([]);
  });
});

/** The frame on a taller canvas: the panel keeps its size while frame.height / 2160 grows, as when the interface is not sized by the screen's height. */
function padBelow(frame: { width: number; height: number; data: Uint8Array }, rows: number) {
  const data = new Uint8Array(frame.width * (frame.height + rows) * 4);
  data.set(frame.data);
  return { width: frame.width, height: frame.height + rows, data };
}

describe('recognizeArmy with a box drawn round the grid', () => {
  // army-14 is 1080p: its grid sits at (658, 508) at scale 0.5. On a 1300-row canvas the height says 0.6.
  const n = 14;
  const padded = () => padBelow(screenshot(n), 220);
  const rough = { x: 640, y: 492, w: 352, h: 162 };

  it('finds nothing when the height gives the wrong size', () => {
    expect(recognizeArmy(padded(), templates).panel).toBeNull();
  });

  it('reads the whole panel from a loose box and measures its scale', () => {
    const rec = recognizeArmy(padded(), templates, { area: rough });
    expect(rec.army).toEqual(truth(n).army);
    expect({ minPower: rec.minPower, siege: rec.siege }).toEqual(truthRequirement(n));
    expect(rec.scale).toBeCloseTo(0.5, 2);
  });

  it('reads it again from the remembered scale, with no box', () => {
    const rec = recognizeArmy(padded(), templates, { scale: recognizeArmy(padded(), templates, { area: rough }).scale! });
    expect(rec.army).toEqual(truth(n).army);
  });

  it('reads a 4K panel from a box as it does without one', () => {
    const rec = recognizeArmy(screenshot(1), templates, { area: { x: 1245, y: 1012, w: 680, h: 305 } });
    expect(rec.army).toEqual(truth(1).army);
    expect(rec.scale).toBeCloseTo(1, 2);
  });
});
