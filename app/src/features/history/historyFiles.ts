import { Directory, File, Paths } from 'expo-file-system';

import type { FormAnalysis, RecentForm } from '@/types';
import { isValidFormAnalysis } from '@/utils/validateFormAnalysis';

/**
 * Local file storage for analyzed form history.
 *
 * Stores ONLY:
 * - `history/index.json`: `RecentForm[]` metadata (id, title, date, page_count, language)
 * - `history/<id>.json`: validated `FormAnalysis` structure (no Vault values, no images)
 *
 * Never logs images, base64 data, Vault values, API keys, or analysis bodies.
 */

const HISTORY_DIR_NAME = 'history';
const INDEX_FILE_NAME = 'index.json';
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

function isSafeId(id: string): boolean {
  return SAFE_ID_PATTERN.test(id);
}

function getHistoryDirectory(): Directory {
  return new Directory(Paths.document, HISTORY_DIR_NAME);
}

function getIndexFile(): File {
  return new File(getHistoryDirectory(), INDEX_FILE_NAME);
}

function getAnalysisFile(id: string): File {
  return new File(getHistoryDirectory(), `${id}.json`);
}

function ensureHistoryDirectory(): void {
  const dir = getHistoryDirectory();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
}

function isStoredRecentForm(value: unknown): value is RecentForm {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  const languageValid =
    record.language === undefined || typeof record.language === 'string';

  return (
    typeof record.id === 'string' &&
    isSafeId(record.id) &&
    typeof record.title === 'string' &&
    record.title.length > 0 &&
    typeof record.date === 'string' &&
    typeof record.page_count === 'number' &&
    Number.isInteger(record.page_count) &&
    record.page_count >= 1 &&
    languageValid
  );
}

/** Reads the saved history index, dropping malformed entries or missing files. */
export async function loadHistoryIndex(): Promise<RecentForm[]> {
  try {
    const file = getIndexFile();
    if (!file.exists) {
      return [];
    }
    const text = await file.text();
    const raw: unknown = text ? JSON.parse(text) : [];
    if (!Array.isArray(raw)) {
      return [];
    }

    return raw.filter(isStoredRecentForm).filter((entry) => {
      try {
        return getAnalysisFile(entry.id).exists;
      } catch {
        return false;
      }
    });
  } catch {
    return [];
  }
}

/** Writes the history metadata manifest. */
export async function saveHistoryIndex(items: RecentForm[]): Promise<void> {
  ensureHistoryDirectory();
  const file = getIndexFile();
  file.create({ overwrite: true, intermediates: true });
  await file.write(JSON.stringify(items));
}

/** Writes a single validated `FormAnalysis` JSON file (no Vault values or images). */
export async function saveAnalysisFile(id: string, analysis: FormAnalysis): Promise<void> {
  if (!isSafeId(id)) {
    throw new Error('Invalid history entry ID.');
  }
  ensureHistoryDirectory();
  const file = getAnalysisFile(id);
  file.create({ overwrite: true, intermediates: true });
  await file.write(JSON.stringify(analysis));
}

/** Loads and validates a saved `FormAnalysis` JSON file by ID. */
export async function loadAnalysisFile(id: string): Promise<FormAnalysis | null> {
  if (!isSafeId(id)) {
    return null;
  }

  try {
    const file = getAnalysisFile(id);
    if (!file.exists) {
      return null;
    }
    const text = await file.text();
    const parsed: unknown = text ? JSON.parse(text) : null;
    return isValidFormAnalysis(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Deletes a single saved analysis file if present. */
export async function deleteAnalysisFile(id: string): Promise<void> {
  if (!isSafeId(id)) {
    return;
  }

  try {
    const file = getAnalysisFile(id);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Best-effort cleanup if the file was already removed.
  }
}

/** Removes the entire history directory and all saved analysis files. */
export async function clearHistoryFiles(): Promise<void> {
  try {
    const dir = getHistoryDirectory();
    if (dir.exists) {
      dir.delete();
    }
  } catch {
    // Best-effort cleanup.
  }
}
