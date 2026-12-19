import type { Edition, UpdateStatus } from './ipc';

/** What the one update button does: download and restart (installed build) or open the releases page (portable). */
export type UpdateAction = 'install' | 'download';
const actionFor = (edition: Edition): UpdateAction => (edition === 'installed' ? 'install' : 'download');
import type { StringKey } from './strings';

/** What the settings panel shows for an update status: a line of text and at most one action. */
export interface UpdateLine {
  /** Null before the first check: nothing to say yet. */
  key: StringKey | null;
  version?: string;
  percent?: number;
  action: UpdateAction | null;
  /** The check button is off while a check or a download runs, and when there is nothing to check. */
  canCheck: boolean;
}

export function updateLine(s: UpdateStatus, edition: Edition): UpdateLine {
  switch (s.state) {
    case 'idle':
      return { key: null, action: null, canCheck: true };
    case 'checking':
      return { key: 'update.checking', action: null, canCheck: false };
    case 'latest':
      return { key: 'update.latest', action: null, canCheck: true };
    case 'downloading':
      return { key: 'update.downloading', version: s.version, percent: s.percent, action: null, canCheck: false };
    case 'ready':
      return { key: 'update.ready', version: s.version, action: null, canCheck: false };
    case 'available':
      return { key: 'update.available', version: s.version, action: actionFor(edition), canCheck: true };
    case 'error':
      return { key: 'update.error', action: null, canCheck: true };
    case 'unsupported':
      return { key: 'update.unsupported', action: null, canCheck: false };
  }
}

/**
 * The bar at the top of the panel: a newer version is out (until the player puts it off for that version), or the
 * update the player asked for is downloading. Null when there is nothing to say.
 */
export function updatePrompt(s: UpdateStatus, edition: Edition, putOff: string | null): UpdateLine | null {
  if (s.state === 'available' && s.version === putOff) return null;
  if (s.state !== 'available' && s.state !== 'downloading' && s.state !== 'ready') return null;
  return updateLine(s, edition);
}

export const EDITION_KEY: Record<Edition, StringKey> = {
  installed: 'edition.installed',
  portable: 'edition.portable',
  dev: 'edition.dev',
};
