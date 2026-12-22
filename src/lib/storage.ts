/**
 * On-device preferences, stored in localStorage.
 *
 * Privacy contract: only tool IDs, open-counts, favourite tool IDs and
 * recent file *names* are kept — never file contents, never anything that
 * leaves this browser. The UI states this wherever these lists appear.
 */

const FAVOURITES_KEY = 'kavach:favourites';
const USAGE_KEY = 'kavach:usage';
const RECENTS_KEY = 'kavach:recents';
const MAX_RECENTS = 8;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked — preferences are a nicety, never an error.
  }
}

export function loadFavourites(): string[] {
  const value = read<unknown>(FAVOURITES_KEY, []);
  return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
}

export function saveFavourites(ids: string[]): void {
  write(FAVOURITES_KEY, ids);
}

export function loadUsage(): Record<string, number> {
  const value = read<unknown>(USAGE_KEY, {});
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'number' && v > 0) out[k] = v;
  }
  return out;
}

export function recordToolOpen(id: string): Record<string, number> {
  const usage = loadUsage();
  usage[id] = (usage[id] ?? 0) + 1;
  write(USAGE_KEY, usage);
  return usage;
}

export interface RecentFile {
  /** File name only — contents are never stored. */
  name: string;
  tool: string;
  at: number;
}

export function loadRecents(): RecentFile[] {
  const value = read<unknown>(RECENTS_KEY, []);
  if (!Array.isArray(value)) return [];
  return value.filter(
    (r): r is RecentFile =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as RecentFile).name === 'string' &&
      typeof (r as RecentFile).tool === 'string' &&
      typeof (r as RecentFile).at === 'number',
  );
}

export function recordRecent(name: string, tool: string): RecentFile[] {
  const rest = loadRecents().filter((r) => !(r.name === name && r.tool === tool));
  const next = [{ name, tool, at: Date.now() }, ...rest].slice(0, MAX_RECENTS);
  write(RECENTS_KEY, next);
  return next;
}

export function clearRecents(): void {
  try {
    localStorage.removeItem(RECENTS_KEY);
  } catch {
    // ignore
  }
}
