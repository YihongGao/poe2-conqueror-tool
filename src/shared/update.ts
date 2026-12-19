import type { Edition, UpdateStatus } from './ipc';
import type { StringKey } from './strings';

/** What the settings panel shows for an update status: a line of text and at most one action. */
export interface UpdateLine {
  /** Null before the first check: nothing to say yet. */
  key: StringKey | null;
  version?: string;
  action: 'restart' | 'download' | null;
  /** The check button is off while a check or a download runs, and when there is nothing to check. */
  canCheck: boolean;
}

export function updateLine(s: UpdateStatus): UpdateLine {
  switch (s.state) {
    case 'idle':
      return { key: null, action: null, canCheck: true };
    case 'checking':
      return { key: 'update.checking', action: null, canCheck: false };
    case 'latest':
      return { key: 'update.latest', action: null, canCheck: true };
    case 'downloading':
      return { key: 'update.downloading', version: s.version, action: null, canCheck: false };
    case 'ready':
      return { key: 'update.ready', version: s.version, action: 'restart', canCheck: false };
    case 'available':
      return { key: 'update.available', version: s.version, action: 'download', canCheck: true };
    case 'error':
      return { key: 'update.error', action: null, canCheck: true };
    case 'unsupported':
      return { key: 'update.unsupported', action: null, canCheck: false };
  }
}

export const EDITION_KEY: Record<Edition, StringKey> = {
  installed: 'edition.installed',
  portable: 'edition.portable',
  dev: 'edition.dev',
};
