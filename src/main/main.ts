import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, shell, Tray, type Display } from 'electron';
import fs from 'node:fs';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { computeCounterPlan } from '../core/engine';
import { buildTemplates, recognizeArmy, type PortraitTemplates } from '../core/recognize';
import type { EnemyArmy, Rgba, TroopTable } from '../core/types';
import troopData from '../../data/troops.json';
import { CHANNEL, type ShowEvent, type ResultPayload, type SaveResult } from '../shared/ipc';
import { isValidHotkey, parseSettings, type Settings } from '../shared/settings';
import { t } from '../shared/strings';
import { captureGame, loadPng, toRgba } from './capture';
import { analyze } from './pipeline';
import { bgraToRgba } from '../shared/geometry';
import { loadRoster, loadSettings, saveRoster, saveSettings } from './settingsStore';
import { recognizeRoster } from '../core/roster';
import { planOptions, type SavedRoster } from '../shared/roster';

const TROOPS = (troopData as TroopTable).troops;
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

let overlay: BrowserWindow | null = null;
let tray: Tray | null = null;
let refreshTray: () => void = () => undefined;
/** A newer release the portable build found; it cannot update itself, so the tray offers the download. */
let newerVersion: string | null = null;
const RELEASES_URL = 'https://github.com/YihongGao/poe2-conqueror-tool/releases/latest';
let settings: Settings;
let settingsFile: string;
let roster: SavedRoster | null = null;
let rosterFile: string;
let templates: PortraitTemplates | null = null;
let templateError: string | null = null;
let visible = false;
let runId = 0;
let hideTimer: NodeJS.Timeout | null = null;
let rendererReady = false;
let pending: ShowEvent | null = null;

// Settings live under a fixed folder name, not the display name, so renaming the app keeps them.
// A dev run gets its own folder, so it never touches the installed copy's settings.
app.setPath('userData', path.join(app.getPath('appData'), app.isPackaged ? 'poe2-conqueror-tool' : 'poe2-conqueror-tool-dev'));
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
  if (ev.kind === 'message') {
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

function saveFrame(frame: Rgba, file: string): void {
  const bgra = Buffer.from(bgraToRgba(frame.data as Uint8Array, frame.width, frame.height).data);
  writeFileSync(file, nativeImage.createFromBitmap(bgra, { width: frame.width, height: frame.height }).toPNG());
  log('frame saved', { file, width: frame.width, height: frame.height });
}

async function onHotkey(): Promise<void> {
  if (visible) return hidePanel();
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
    log('captured', { ms: Math.round(captureMs), width: frame.width, height: frame.height });
    if (DEV_SAVE_FRAME) saveFrame(frame, DEV_SAVE_FRAME);
    if (id !== runId) return;
    const ev = analyze(frame, captureMs, display.size, TROOPS, settings, roster, {
      recognize: (f) => recognizeArmy(f, templates!),
      readRoster: (f) => recognizeRoster(f, templates!),
      plan: computeCounterPlan,
      now: () => performance.now(),
      isoNow: () => new Date().toISOString(),
    });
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
    roster: raw.roster ?? roster,
    screen: display.size,
    timings: raw.timings ?? null,
  };
  present({ kind: 'result', result }, display);
}

function registerHotkey(accel: string): boolean {
  try {
    return globalShortcut.register(accel, () => void onHotkey());
  } catch {
    return false;
  }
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
      { label: t(lang, 'tray.show'), click: () => void (visible ? null : onHotkey()) },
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
    if (newerVersion) {
      items.push({ type: 'separator' }, { label: t(lang, 'tray.update', { version: newerVersion }), click: () => void shell.openExternal(RELEASES_URL) });
    }
    items.push({ type: 'separator' }, { label: t(lang, 'tray.quit'), click: () => app.quit() });
    tray?.setContextMenu(Menu.buildFromTemplate(items));
  };
  refresh();
  tray.on('click', () => void (visible ? hidePanel() : onHotkey()));
  refreshTray = refresh;
}

function onSaveSettings(raw: unknown): SaveResult {
  const next = parseSettings(raw);
  // parseSettings drops a bad hotkey to the default, which would silently change it: refuse instead.
  const wanted = (raw as Partial<Settings> | null)?.hotkey;
  if (wanted !== undefined && !isValidHotkey(wanted)) return { ok: false, settings, error: 'msg.hotkeyFailed' };
  if (next.hotkey !== settings.hotkey) {
    globalShortcut.unregister(settings.hotkey);
    if (!registerHotkey(next.hotkey)) {
      registerHotkey(settings.hotkey);
      return { ok: false, settings, error: 'msg.hotkeyFailed' };
    }
  }
  settings = next;
  saveSettings(settingsFile, settings);
  refreshTray();
  return { ok: true, settings };
}

/** The NSIS installer leaves its uninstaller beside the exe; the portable zip has none. */
function isInstalled(): boolean {
  return fs.existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`));
}

async function checkForUpdates(): Promise<void> {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = await import('electron-updater');
    autoUpdater.on('error', (e) => log('update check failed', String(e)));
    if (isInstalled()) {
      await autoUpdater.checkForUpdatesAndNotify();
      return;
    }
    // The portable build only checks: installing the NSIS update would leave a second, installed copy.
    autoUpdater.autoDownload = false;
    const found = await autoUpdater.checkForUpdates();
    if (!found?.isUpdateAvailable) return;
    newerVersion = found.updateInfo.version;
    log('update available (portable)', newerVersion);
    refreshTray();
    tray?.displayBalloon({ title: app.getName(), content: t(settings.language, 'tray.update', { version: newerVersion }) });
  } catch (e) {
    log('update check failed', String(e));
  }
}

app.whenReady().then(() => {
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  settings = loadSettings(settingsFile);
  rosterFile = path.join(app.getPath('userData'), 'roster.json');
  roster = loadRoster(rosterFile, new Set(TROOPS.map((t) => t.id)));
  overlay = createOverlay();
  buildTemplatesFromDisk();
  buildTray();

  ipcMain.handle(CHANNEL.getSettings, () => settings);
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

  if (!registerHotkey(settings.hotkey)) log(`cannot register ${settings.hotkey}`);
  if (DEV_FIXTURE || DEV_FRAME || DEV_CAPTURE) void onHotkey();
  void checkForUpdates();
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
