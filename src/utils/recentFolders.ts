import { ScanFolder } from '../types/simulator';

const STORAGE_KEY = 'prism.recentFolders.v1';
const MAX_RECENT_FOLDERS = 40;

export function normalizePathKey(rawPath: string): string {
  const trimmed = rawPath.length > 3 ? rawPath.replace(/[\\/]+$/, '') : rawPath;
  return trimmed.toLowerCase();
}

export function loadRecentFolders(fallback: ScanFolder[]): ScanFolder[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    const seen = new Set<string>();
    const out: ScanFolder[] = [];
    for (const item of parsed) {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof (item as ScanFolder).id !== 'string' ||
        typeof (item as ScanFolder).label !== 'string' ||
        typeof (item as ScanFolder).path !== 'string' ||
        typeof (item as ScanFolder).enabled !== 'boolean'
      ) {
        continue;
      }
      const f = item as ScanFolder;
      const key = normalizePathKey(f.path);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(f);
      if (out.length >= MAX_RECENT_FOLDERS) break;
    }
    return out;
  } catch {
    return fallback;
  }
}

export function saveRecentFolders(folders: ScanFolder[]): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(folders.slice(0, MAX_RECENT_FOLDERS))
    );
  } catch {
    // Ignore quota or private-mode storage errors
  }
}

export function clearRecentFoldersStorage(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, '[]');
  } catch {
    // Ignore storage errors
  }
}
