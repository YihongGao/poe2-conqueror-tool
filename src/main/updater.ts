// Checks the GitHub releases for a newer version, at startup and when the player asks, and only says so.
// When the player asks for the update, the installed build downloads it and restarts into it. The portable
// build cannot update itself: installing the NSIS update would leave a second, installed copy. It only
// reports the version, and the player downloads it from the releases page.
import { app, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { Edition, UpdateStatus } from '../shared/ipc';

export const RELEASES_URL = 'https://github.com/YihongGao/poe2-conqueror-tool/releases/latest';

/** The NSIS installer leaves its uninstaller beside the exe; the portable zip has none. */
export function edition(): Edition {
  if (!app.isPackaged) return 'dev';
  return fs.existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`)) ? 'installed' : 'portable';
}

export interface Updater {
  status(): UpdateStatus;
  /** Checks now, unless a check is running (then it waits for that one) or an update is already downloaded. */
  check(): Promise<UpdateStatus>;
  /** Downloads the newer version and restarts into it, or opens the releases page for the portable build. */
  apply(): void;
}

export function createUpdater(onChange: (s: UpdateStatus) => void, log: (msg: string, extra?: unknown) => void): Updater {
  const kind = edition();
  let status: UpdateStatus = kind === 'dev' ? { state: 'unsupported' } : { state: 'idle' };
  let running: Promise<UpdateStatus> | null = null;
  let updater: typeof import('electron-updater').autoUpdater | null = null;

  const set = (s: UpdateStatus): UpdateStatus => {
    status = s;
    onChange(s);
    return s;
  };

  const load = async () => {
    if (updater) return updater;
    const { autoUpdater } = await import('electron-updater');
    autoUpdater.autoDownload = false;
    autoUpdater.on('download-progress', (p) => {
      if (status.state === 'downloading') set({ ...status, percent: Math.floor(p.percent) });
    });
    autoUpdater.on('update-downloaded', (info) => {
      set({ state: 'ready', version: info.version });
      // Silent: the assisted installer would otherwise show its pages again; then start the new version.
      autoUpdater.quitAndInstall(true, true);
    });
    autoUpdater.on('error', (e) => log('updater error', String(e)));
    updater = autoUpdater;
    return autoUpdater;
  };

  const run = async (): Promise<UpdateStatus> => {
    try {
      const u = await load();
      set({ state: 'checking' });
      const found = await u.checkForUpdates();
      if (status.state === 'ready') return status;
      if (!found?.isUpdateAvailable) return set({ state: 'latest' });
      const version = found.updateInfo.version;
      log('update available', { version, edition: kind });
      return set({ state: 'available', version });
    } catch (e) {
      log('update check failed', String(e));
      return set({ state: 'error' });
    }
  };

  return {
    status: () => status,
    check() {
      if (status.state === 'unsupported' || status.state === 'downloading' || status.state === 'ready') return Promise.resolve(status);
      running ??= run().finally(() => (running = null));
      return running;
    },
    apply() {
      if (status.state !== 'available') return;
      if (kind !== 'installed') return void shell.openExternal(RELEASES_URL);
      const version = status.version;
      set({ state: 'downloading', version, percent: 0 });
      void load()
        .then((u) => u.downloadUpdate())
        .catch((e) => {
          log('update download failed', String(e));
          set({ state: 'error' });
        });
    },
  };
}
