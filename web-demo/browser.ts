// Web stand-in for `wxt/browser`, used only by the public demo build of the dashboard.
// Storage lives in localStorage; tab and window calls do nothing because a web page has no tabs API.
import type { browser as extensionBrowser } from 'wxt/browser';
import pkg from '../package.json';
import * as repo from '@/lib/db/repo';

type Listener = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void;

const PREFIX = 'tabstyr-demo:';
const changeListeners = new Set<Listener>();

function read(key: string): unknown {
  const raw = localStorage.getItem(PREFIX + key);
  return raw === null ? undefined : JSON.parse(raw);
}

const local = {
  async get(keys?: string | string[] | null): Promise<Record<string, unknown>> {
    const names = keys == null
      ? Object.keys(localStorage).filter((key) => key.startsWith(PREFIX)).map((key) => key.slice(PREFIX.length))
      : [keys].flat();
    const result: Record<string, unknown> = {};
    for (const name of names) {
      const value = read(name);
      if (value !== undefined) result[name] = value;
    }
    return result;
  },
  async set(items: Record<string, unknown>): Promise<void> {
    const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
    for (const [name, value] of Object.entries(items)) {
      changes[name] = { oldValue: read(name), newValue: value };
      localStorage.setItem(PREFIX + name, JSON.stringify(value));
    }
    for (const listener of changeListeners) listener(changes, 'local');
  },
  async remove(keys: string | string[]): Promise<void> {
    for (const name of [keys].flat()) localStorage.removeItem(PREFIX + name);
  },
};

export const browser = {
  storage: {
    local,
    onChanged: {
      addListener: (listener: Listener) => changeListeners.add(listener),
      removeListener: (listener: Listener) => changeListeners.delete(listener),
    },
  },
  runtime: {
    id: 'web-demo',
    getURL: (path: string) => new URL(path.replace(/^\//, ''), new URL(import.meta.env.BASE_URL, location.origin)).href,
    getManifest: () => ({
      name: 'TabStyr',
      version: pkg.version,
      permissions: ['tabs', 'storage', 'idle', 'alarms', 'notifications', 'webNavigation', 'downloads', 'favicon', 'unlimitedStorage'],
      optional_permissions: [],
    }),
    async sendMessage(message: { type?: string }): Promise<void> {
      if (message?.type === 'wipe-data') await repo.wipeAll();
    },
    onMessage: { addListener: () => {}, removeListener: () => {} },
  },
  tabs: {
    query: async () => [],
    create: async ({ url }: { url: string }) => {
      window.open(url, '_blank', 'noopener');
      return {};
    },
    update: async () => undefined,
    remove: async () => {},
  },
  windows: {
    getAll: async () => [],
    update: async () => {},
  },
} as unknown as typeof extensionBrowser;
