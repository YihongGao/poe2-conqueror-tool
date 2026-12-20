import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, Tray, type Display } from 'electron';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { computeCounterPlan } from '../core/engine';
import { buildTemplates, recognizeArmy, type PortraitTemplates } from '../core/recognize';
import type { EnemyArmy, Rgba } from '../core/types';
import { TROOPS } from '../shared/troops';
import { CHANNEL, type AppInfo, type ShowEvent, type ResultPayload, type SaveResult, type UpdateStatus } from '../shared/ipc';
import { isValidHotkey, parseSettings, type Settings } from '../shared/settings';
import { t } from '../shared/strings';
import { captureGame, frameDataUrl, loadPng, toRgba } from './capture';
import { analyze } from './pipeline';
import { bgraToRgba, type Rect } from '../shared/geometry';
import { frameKey, type PanelScales } from '../shared/panelScale';
import { clearRoster, loadPanelScales, loadRoster, loadSettings, savePanelScales, saveRoster, saveSettings } from './settingsStore';
import { recognizeRoster } from '../core/roster';
import { planOptions, type SavedRoster } from '../shared/roster';
import { createUpdater, edition, type Updater } from './updater';

const HIDE_MESSAGE_MS = 4000;

// Dev flags exist only in unpackaged runs; an installed copy ignores them.
function devArg(name: string): string | undefined {
  if (app.isPackaged) return undefined;
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const DEV_FRAME = devArg('--frame');
const DEV_SHOT = devArg('--shot');
const DEV_FIXTURE = devArg('--plan-fixture');
/** Runs the real capture once at startup, as if the hotkey were pressed. */
const DEV_CAPTURE = !app.isPackaged && process.argv.includes('--capture');
/** Saves the captured frame as PNG, to check what the recognizer saw. */
const DEV_SAVE_FRAME = devArg('--save-frame');
/** Acts as an installed build that finds this version, to see the update prompt in a dev run. */
const DEV_UPDATE = devArg('--fake-update');

let overlay: BrowserWindow | null = null;
let tray: Tray | null = null;
let refreshTray: () => void = () => undefined;
let updater: Updater | null = null;
let settings: Settings;
let settingsFile: string;
let roster: SavedRoster | null = null;
let rosterFile: string;
let panelScales: PanelScales = {};
let panelScaleFile: string;
/** The last capture that showed neither screen, for a box drawn round its panel. */
let unread: { frame: Rgba; display: Display; captureMs: number } | null = null;
let templates: PortraitTemplates | null = null;
let templateError: string | null = null;
let visible = false;
let runId = 0;
let hideTimer: NodeJS.Timeout | null = null;
let rendererReady = false;
let pending: ShowEvent | null = null;

// Settings live under a fixed folder name, not the display name, so renaming the app keeps them.
// A dev run gets its own folder, so it never touches the installed copy's settings.
// A dev run keeps its own data; --data-dir points it at another folder, e.g. an empty one to see a first start.
app.setPath('userData', devArg('--data-dir') ?? path.join(app.getPath('appData'), app.isPackaged ? 'poe2-conqueror-tool' : 'poe2-conqueror-tool-dev'));
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  app.on('second-instance', () => showSettings());
}


function log(msg: string, extra?: unknown): void {
  console.log(`[conqueror] ${msg}`, extra === undefined ? '' : JSON.stringify(extra));
}

function createOverlay(): BrowserWindow {
  const b = screen.getPrimaryDisplay().bounds;
  const win = new BrowserWindow({
    ...b,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: true },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  return win;
}

/** Cover the display the game is on: the one under the pointer, which is where the player clicked. */
function currentDisplay(): Display {
  return DEV_FIXTURE || DEV_FRAME ? screen.getPrimaryDisplay() : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

function present(ev: ShowEvent, display: Display): void {
  if (!overlay) return;
  overlay.setBounds(display.bounds);
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  if (!rendererReady) {
    pending = ev;
    return;
  }
  overlay.webContents.send(CHANNEL.show, ev);
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.showInactive();
  if (!visible) {
    visible = true;
    // Esc closes the panel; it is only taken from the game while the panel is up.
    globalShortcut.register('Escape', hidePanel);
  }
  // A message that offers an action stays until it is used or closed.
  if (ev.kind === 'message' && !ev.action) {
    const id = runId;
    hideTimer = setTimeout(() => id === runId && hidePanel(), HIDE_MESSAGE_MS);
  }
}

function hidePanel(): void {
  runId++;
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  if (visible) globalShortcut.unregister('Escape');
  visible = false;
  overlay?.hide();
}

function msg(key: Parameters<typeof t>[1], display: Display): void {
  present({ kind: 'message', key }, display);
}

/** Saves the captured frame; a folder gets one file per capture, named by its size and time. */
function saveFrame(frame: Rgba, target: string): void {
  const file = existsSync(target) && statSync(target).isDirectory() ? path.join(target, `frame-${frame.width}x${frame.height}-${Date.now()}.png`) : target;
  const bgra = Buffer.from(bgraToRgba(frame.data as Uint8Array, frame.width, frame.height).data);
  writeFileSync(file, nativeImage.createFromBitmap(bgra, { width: frame.width, height: frame.height }).toPNG());
  log('frame saved', { file, width: frame.width, height: frame.height });
}

/** The hotkey always reads the screen and leaves the panel up; Esc and the toggle key close it. */
async function onHotkey(): Promise<void> {
  await (visible ? analyzeUnderPanel() : analyzeScreen());
}

/** How long the hidden panel takes to leave the screen picture (a few frames at 60 Hz). */
const PANEL_GONE_MS = 150;

/** With the panel up (分析 button, hotkey): the capture is of the whole screen, so the panel hides and is gone from it first. */
async function analyzeUnderPanel(): Promise<void> {
  hidePanel();
  const id = runId;
  await new Promise((r) => setTimeout(r, PANEL_GONE_MS));
  if (id === runId) await analyzeScreen();
}

async function analyzeScreen(): Promise<void> {
  const id = ++runId;
  const display = currentDisplay();
  const start = performance.now();
  try {
    if (DEV_FIXTURE) return runFixture(DEV_FIXTURE);
    if (!templates) {
      log('templates not ready', templateError);
      return msg('msg.notReady', display);
    }
    const frame = DEV_FRAME ? loadPng(DEV_FRAME) : await captureGame(display);
    const captureMs = performance.now() - start;
    log('captured', { ms: Math.round(captureMs), width: frame.width, height: frame.height, panelShown: overlay?.isVisible() ?? false });
    if (DEV_SAVE_FRAME) saveFrame(frame, DEV_SAVE_FRAME);
    if (id !== runId) return;
    // The frame's height gives the interface's size on the screens tested; else a size a drawn box measured.
    const remembered = panelScales[frameKey(frame)];
    const ev = analyze(frame, captureMs, display.size, TROOPS, settings, roster, {
      ...pipelineDeps(),
      recognize: (f) => {
        const rec = recognizeArmy(f, templates!);
        return rec.panel || remembered === undefined ? rec : recognizeArmy(f, templates!, { scale: remembered });
      },
      readRoster: (f) => {
        const cells = recognizeRoster(f, templates!);
        return cells.length > 0 || remembered === undefined ? cells : recognizeRoster(f, templates!, remembered);
      },
    });
    unread = ev.kind === 'message' ? { frame, display, captureMs } : null;
    if (ev.kind === 'result') log('timings', ev.result.timings);
    if (ev.kind === 'roster') {
      roster = ev.roster;
      saveRoster(rosterFile, roster);
      log('roster saved', { troops: roster.troops.length, ms: Math.round(performance.now() - start) });
    }
    present(ev, display);
  } catch (e) {
    log('run failed', String(e));
    msg('msg.captureFailed', display);
  }
}

function pipelineDeps() {
  return {
    recognize: (f: Rgba) => recognizeArmy(f, templates!),
    readRoster: (f: Rgba) => recognizeRoster(f, templates!),
    plan: computeCounterPlan,
    now: () => performance.now(),
    isoNow: () => new Date().toISOString(),
  };
}

/** The player draws a box round the enemy grid of the frame that showed neither screen. */
function onStartFrame(): void {
  if (!unread || !overlay) return;
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  // The captured screen, not the live one: the enemy panel may have closed since.
  overlay.webContents.send(CHANNEL.show, { kind: 'frame', image: frameDataUrl(unread.frame) } satisfies ShowEvent);
  overlay.setIgnoreMouseEvents(false);
  overlay.focus();
}

/** Reads the panel inside the drawn box and remembers its size for this capture size. */
function onFramed(box: Rect): void {
  if (!unread || !templates) return;
  if (![box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width < 1 || box.height < 1) return;
  const { frame, display, captureMs } = unread;
  const sx = frame.width / display.size.width;
  const sy = frame.height / display.size.height;
  const area = { x: box.x * sx, y: box.y * sy, w: box.width * sx, h: box.height * sy };
  const rec = recognizeArmy(frame, templates, { area });
  log('framed', { area: Object.values(area).map(Math.round), found: rec.panel !== null, scale: rec.scale });
  if (!rec.panel) return present({ kind: 'message', key: 'msg.frameMiss', action: 'frame' }, display);
  panelScales = { ...panelScales, [frameKey(frame)]: rec.scale! };
  savePanelScales(panelScaleFile, panelScales);
  unread = null;
  present(analyze(frame, captureMs, display.size, TROOPS, settings, roster, { ...pipelineDeps(), recognize: () => rec }), display);
}

/** Dev: a hand-made result instead of a capture, so the UI can be driven without the engine. */
function runFixture(file: string): void {
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<ResultPayload>;
  const display = currentDisplay();
  const result: ResultPayload = {
    army: raw.army as EnemyArmy,
    confidence: raw.confidence ?? [],
    panel: raw.panel ?? null,
    plan: raw.plan ?? null,
    options: raw.options ?? planOptions(settings, roster),
    minPower: raw.minPower ?? null,
    siege: raw.siege ?? false,
    roster: raw.roster ?? roster,
    screen: display.size,
    timings: raw.timings ?? null,
  };
  present({ kind: 'result', result }, display);
}

/** The toggle key: hides the panel, or brings it back as it was left, without reading the screen. */
function onToggle(): void {
  if (visible) return hidePanel();
  present({ kind: 'reshow' }, currentDisplay());
}

function register(accel: string, fn: () => void): boolean {
  if (!accel) return true;
  try {
    return globalShortcut.register(accel, fn);
  } catch {
    return false;
  }
}

/** Moves both hotkeys from `prev` (null at startup) to `next`; on any failure puts `prev` back and returns false. */
function bindHotkeys(next: Settings, prev: Settings | null): boolean {
  if (prev) for (const k of [prev.hotkey, prev.toggleHotkey]) if (k) globalShortcut.unregister(k);
  const ok = register(next.hotkey, () => void onHotkey()) && register(next.toggleHotkey, onToggle);
  if (ok) return true;
  for (const k of [next.hotkey, next.toggleHotkey]) if (k) globalShortcut.unregister(k);
  if (prev) bindHotkeys(prev, null);
  return false;
}

function showSettings(): void {
  present({ kind: 'settings' }, currentDisplay());
  overlay?.focus();
}

function buildTemplatesFromDisk(): void {
  try {
    const dir = path.join(__dirname, 'portraits');
    const portraits = TROOPS.map((tr) => {
      const img = nativeImage.createFromBuffer(readFileSync(path.join(dir, `${tr.portrait}.png`)));
      return { troopId: tr.id, image: toRgba(img) };
    });
    templates = buildTemplates(portraits);
  } catch (e) {
    templateError = String(e);
    log('buildTemplates failed', templateError);
  }
}

function buildTray(): void {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32 });
  tray = new Tray(icon);
  const refresh = () => {
    const lang = settings.language;
    tray?.setToolTip(t(lang, 'tray.tooltip', { hotkey: settings.hotkey }));
    const items: Electron.MenuItemConstructorOptions[] = [
      { label: t(lang, 'tray.show'), click: () => void (visible ? null : onToggle()) },
      { label: t(lang, 'tray.settings'), click: showSettings },
    ];
    if (app.isPackaged) {
      items.push({
        label: t(lang, 'tray.autostart'),
        type: 'checkbox',
        checked: app.getLoginItemSettings().openAtLogin,
        click: (m) => app.setLoginItemSettings({ openAtLogin: m.checked }),
      });
    }
    const u = updater?.status();
    if (u?.state === 'available') {
      const key = edition() === 'installed' ? 'tray.update' : 'tray.updatePortable';
      items.push({ type: 'separator' }, { label: t(lang, key, { version: u.version }), click: () => updater?.apply() });
    }
    items.push({ type: 'separator' }, { label: t(lang, 'tray.quit'), click: () => app.quit() });
    tray?.setContextMenu(Menu.buildFromTemplate(items));
  };
  refresh();
  tray.on('click', onToggle);
  refreshTray = refresh;
}

function onSaveSettings(raw: unknown): SaveResult {
  const next = parseSettings(raw);
  // parseSettings drops a bad hotkey to the default, which would silently change it: refuse instead.
  const wanted = (raw as Partial<Settings> | null)?.hotkey;
  if (wanted !== undefined && !isValidHotkey(wanted)) return { ok: false, settings, error: 'msg.hotkeyFailed' };
  const wantedToggle = (raw as Partial<Settings> | null)?.toggleHotkey;
  if (wantedToggle !== undefined && wantedToggle !== '' && (!isValidHotkey(wantedToggle) || wantedToggle === next.hotkey)) {
    return { ok: false, settings, error: 'msg.hotkeyFailed' };
  }
  if ((next.hotkey !== settings.hotkey || next.toggleHotkey !== settings.toggleHotkey) && !bindHotkeys(next, settings)) {
    return { ok: false, settings, error: 'msg.hotkeyFailed' };
  }
  settings = next;
  saveSettings(settingsFile, settings);
  refreshTray();
  return { ok: true, settings };
}

/** Keeps the tray and the panel in step with the updater; says so once when a newer version is found. */
let announced: string | null = null;
function onUpdateStatus(s: UpdateStatus): void {
  refreshTray();
  overlay?.webContents.send(CHANNEL.update, s);
  if (s.state === 'available' && s.version !== announced) {
    announced = s.version;
    const key = edition() === 'installed' ? 'tray.update' : 'tray.updatePortable';
    tray?.displayBalloon({ title: app.getName(), content: t(settings.language, key, { version: s.version }) });
  }
}

/** A dev stand-in that finds `version` and, when asked, "downloads" it in a few steps without restarting. */
function fakeUpdater(version: string): Updater {
  let s: UpdateStatus = { state: 'available', version };
  const set = (next: UpdateStatus) => ((s = next), onUpdateStatus(next));
  return {
    status: () => s,
    check: async () => s,
    apply: () => {
      if (s.state !== 'available') return;
      [0, 35, 70, 100].forEach((percent, i) => setTimeout(() => set(percent < 100 ? { state: 'downloading', version, percent } : { state: 'ready', version }), i * 700));
    },
  };
}

app.whenReady().then(() => {
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  settings = loadSettings(settingsFile);
  rosterFile = path.join(app.getPath('userData'), 'roster.json');
  roster = loadRoster(rosterFile, new Set(TROOPS.map((t) => t.id)));
  panelScaleFile = path.join(app.getPath('userData'), 'panel-scale.json');
  panelScales = loadPanelScales(panelScaleFile);
  overlay = createOverlay();
  buildTemplatesFromDisk();
  updater = DEV_UPDATE ? fakeUpdater(DEV_UPDATE) : createUpdater(onUpdateStatus, log);
  buildTray();

  ipcMain.handle(CHANNEL.getSettings, () => settings);
  ipcMain.handle(CHANNEL.appInfo, (): AppInfo => ({ version: app.getVersion(), edition: DEV_UPDATE ? 'installed' : edition(), update: updater!.status() }));
  ipcMain.handle(CHANNEL.checkUpdate, () => updater!.check());
  ipcMain.on(CHANNEL.applyUpdate, () => updater?.apply());
  ipcMain.on(CHANNEL.analyze, () => void analyzeUnderPanel());
  ipcMain.on(CHANNEL.startFrame, onStartFrame);
  ipcMain.on(CHANNEL.framed, (_e, box: Rect) => onFramed(box));
  ipcMain.handle(CHANNEL.clearRoster, () => {
    roster = null;
    clearRoster(rosterFile);
    log('roster cleared');
  });
  ipcMain.handle(CHANNEL.saveSettings, (_e, raw) => onSaveSettings(raw));
  ipcMain.on(CHANNEL.hide, hidePanel);
  ipcMain.on(CHANNEL.interactive, (_e, on: unknown) => overlay?.setIgnoreMouseEvents(on !== true, { forward: true }));
  ipcMain.on(CHANNEL.ready, () => {
    rendererReady = true;
    if (!pending) return;
    const p = pending;
    pending = null;
    present(p, currentDisplay());
  });
  ipcMain.on(CHANNEL.rendered, () => DEV_SHOT && void takeShot(DEV_SHOT));

  // At startup each key stands alone: one taken by another program must not cost the other.
  if (!register(settings.hotkey, () => void onHotkey())) log(`cannot register ${settings.hotkey}`);
  if (!register(settings.toggleHotkey, onToggle)) log(`cannot register ${settings.toggleHotkey}`);
  if (DEV_FIXTURE || DEV_FRAME || DEV_CAPTURE) void onHotkey();
  void updater.check();
});

/** Dev: save the overlay as a PNG once the renderer reports a finished render, then quit. */
async function takeShot(out: string): Promise<void> {
  if (!overlay) return;
  await new Promise((r) => setTimeout(r, 400));
  const img = await overlay.webContents.capturePage();
  writeFileSync(out, img.toPNG());
  log('shot saved', out);
  app.quit();
}

app.on('window-all-closed', () => undefined);
app.on('will-quit', () => globalShortcut.unregisterAll());
