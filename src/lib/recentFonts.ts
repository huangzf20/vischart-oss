import type { GoogleFontCategory } from './googleFonts';

const STORAGE_KEY = 'chart-canvas-recent-fonts';
const MAX_RECENT = 30;

export type RecentFontEntry = {
  category: GoogleFontCategory;
  family: string;
  value: string;
};

function isRecentFontEntry(value: unknown): value is RecentFontEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const entry = value as RecentFontEntry;
  return (
    typeof entry.family === 'string' &&
    typeof entry.value === 'string' &&
    typeof entry.category === 'string'
  );
}

function readRecent(): RecentFontEntry[] {
  if (typeof localStorage === 'undefined') {
    return [];
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isRecentFontEntry);
  } catch {
    return [];
  }
}

function writeRecent(entries: RecentFontEntry[]): void {
  if (typeof localStorage === 'undefined') {
    return;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

export function getRecentFonts(): RecentFontEntry[] {
  return readRecent();
}

export function addRecentFont(entry: RecentFontEntry): RecentFontEntry[] {
  const next = [
    entry,
    ...readRecent().filter((item) => item.value !== entry.value),
  ].slice(0, MAX_RECENT);

  writeRecent(next);
  return next;
}
