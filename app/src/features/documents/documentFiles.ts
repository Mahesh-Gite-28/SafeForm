import { File, Paths } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';

import type { DocumentCategory, LocalDocument } from './DocumentsContext';

/**
 * Local file helpers for the Documents feature. Picked files are copied into the
 * app's document directory so their URIs stay valid across reloads and restarts,
 * and the document list itself is kept in a small JSON manifest beside them.
 *
 * Document providers on Android often return `content://` URIs (or `file://` URIs
 * with encoded characters) that the newer `File` API cannot always read, so the
 * copy, existence and delete paths fall back to the legacy API.
 */

const MANIFEST_NAME = 'documents.json';

const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/heic': '.heic',
  'image/heif': '.heif',
};

const EXTENSION_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
};

const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'identity',
  'education',
  'banking',
  'photo_signature',
  'other',
];

/** Logs a message with the underlying error, in development builds only. */
export function logDev(message: string, error: unknown): void {
  if (__DEV__) {
    console.warn(`[documents] ${message}`, error);
  }
}

/** Extension (with the leading dot) taken from a file name, or an empty string. */
export function fileNameExtension(fileName: string): string {
  const clean = fileName.split('?')[0];
  const dot = clean.lastIndexOf('.');
  if (dot <= 0 || dot === clean.length - 1) {
    return '';
  }
  const extension = clean.slice(dot);
  return /^\.[A-Za-z0-9]+$/.test(extension) ? extension.toLowerCase() : '';
}

/** A MIME type for the file: the provided one, or inferred from the extension. */
export function inferMimeType(fileName: string, mimeType?: string): string | undefined {
  if (mimeType && mimeType.trim().length > 0) {
    return mimeType;
  }
  return EXTENSION_MIME[fileNameExtension(fileName).replace('.', '')];
}

/** A safe destination extension: from the file name, else from the MIME type. */
function resolveExtension(fileName: string, mimeType?: string): string {
  const fromName = fileNameExtension(fileName);
  if (fromName) {
    return fromName;
  }
  return (mimeType && MIME_EXTENSIONS[mimeType.toLowerCase()]) || '';
}

/** True when the legacy API reports the file as present. */
async function legacyFileExists(uri: string): Promise<boolean> {
  try {
    const info = await LegacyFileSystem.getInfoAsync(uri);
    return info.exists;
  } catch (error) {
    logDev('legacy getInfoAsync failed', error);
    return false;
  }
}

/** True when a stored file still exists. Tries the modern API, then the legacy one. */
export async function localFileExists(uri: string): Promise<boolean> {
  if (!uri) {
    return false;
  }
  try {
    if (new File(uri).exists) {
      return true;
    }
  } catch (error) {
    logDev('File.exists check failed, falling back to legacy', error);
  }
  return legacyFileExists(uri);
}

function destinationHasContent(destination: File): boolean {
  try {
    return destination.exists && destination.size > 0;
  } catch {
    return false;
  }
}

/**
 * Deletes a stored file. Uses the modern API first and falls back to the legacy
 * deleter, ignoring errors when the file is already gone.
 */
export async function deleteDocumentFile(uri: string): Promise<void> {
  if (!uri) {
    return;
  }

  if (!(await localFileExists(uri))) {
    return;
  }

  try {
    new File(uri).delete();
    return;
  } catch (error) {
    logDev('File.delete failed, falling back to legacy deleteAsync', error);
  }

  try {
    await LegacyFileSystem.deleteAsync(uri, { idempotent: true });
  } catch (error) {
    logDev('legacy deleteAsync failed', error);
  }
}

/** Strategy 1: the modern `File` API (`source.copy`). */
async function copyWithFileApi(sourceUri: string, destination: File): Promise<boolean> {
  try {
    const source = new File(sourceUri);
    if (!source.exists) {
      return false;
    }
    await source.copy(destination, { overwrite: true });
    return destinationHasContent(destination);
  } catch (error) {
    logDev('File.copy failed, trying legacy copyAsync', error);
    return false;
  }
}

/** Strategy 2: the legacy native copier, which also accepts `content://` URIs. */
async function copyWithLegacyApi(sourceUri: string, destination: File): Promise<boolean> {
  try {
    await LegacyFileSystem.copyAsync({ from: sourceUri, to: destination.uri });
    return destinationHasContent(destination);
  } catch (error) {
    logDev('legacy copyAsync failed, trying fetch', error);
    return false;
  }
}

/** Strategy 3: read the bytes through `fetch` and write them to the destination. */
async function copyViaFetch(sourceUri: string, destination: File): Promise<boolean> {
  try {
    const response = await fetch(sourceUri);
    if (!response.ok) {
      throw new Error(`request failed with status ${response.status}`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0) {
      return false;
    }
    destination.create({ overwrite: true, intermediates: true });
    await destination.write(bytes);
    return destinationHasContent(destination);
  } catch (error) {
    logDev('fetch copy failed, trying legacy base64 read', error);
    return false;
  }
}

/** Strategy 4: legacy base64 read + write, the last-resort native path. */
async function copyViaBase64(sourceUri: string, destination: File): Promise<boolean> {
  try {
    const base64 = await LegacyFileSystem.readAsStringAsync(sourceUri, { encoding: 'base64' });
    if (!base64) {
      return false;
    }
    await LegacyFileSystem.writeAsStringAsync(destination.uri, base64, { encoding: 'base64' });
    return destinationHasContent(destination);
  } catch (error) {
    logDev('legacy base64 copy failed', error);
    return false;
  }
}

/**
 * Copies a picked file into the app's document directory and returns the new URI
 * together with its size. Each attempt removes any partial copy it leaves behind,
 * and a user-friendly error is thrown when every strategy fails.
 */
export async function persistDocumentFile(
  id: string,
  sourceUri: string,
  fileName: string,
  mimeType?: string,
): Promise<{ uri: string; sizeBytes?: number }> {
  if (!sourceUri) {
    throw new Error('The selected file could not be read. Please pick it again.');
  }

  const destination = new File(Paths.document, `${id}${resolveExtension(fileName, mimeType)}`);

  let copied = await copyWithFileApi(sourceUri, destination);
  if (!copied) {
    await deleteDocumentFile(destination.uri);
    copied = await copyWithLegacyApi(sourceUri, destination);
  }
  if (!copied) {
    await deleteDocumentFile(destination.uri);
    copied = await copyViaFetch(sourceUri, destination);
  }
  if (!copied) {
    await deleteDocumentFile(destination.uri);
    copied = await copyViaBase64(sourceUri, destination);
  }

  if (!copied || !destinationHasContent(destination)) {
    await deleteDocumentFile(destination.uri);
    throw new Error(
      'This file could not be read from your device. Please pick it again, or try a different file.',
    );
  }

  const size = destination.size;
  return size > 0 ? { uri: destination.uri, sizeBytes: size } : { uri: destination.uri };
}

function manifestFile(): File {
  return new File(Paths.document, MANIFEST_NAME);
}

function isStoredDocument(value: unknown): value is LocalDocument {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.title === 'string' &&
    typeof record.fileName === 'string' &&
    typeof record.uri === 'string' &&
    typeof record.addedAt === 'string' &&
    typeof record.category === 'string' &&
    DOCUMENT_CATEGORIES.includes(record.category as DocumentCategory)
  );
}

/**
 * Reads the stored document list, dropping malformed entries and files that no
 * longer exist on disk so the list stays consistent after a restart.
 */
export async function loadStoredDocuments(): Promise<LocalDocument[]> {
  let raw: unknown;
  try {
    const file = manifestFile();
    if (!file.exists) {
      return [];
    }
    const text = await file.text();
    raw = text ? JSON.parse(text) : [];
  } catch (error) {
    logDev('failed to read documents manifest', error);
    return [];
  }

  if (!Array.isArray(raw)) {
    return [];
  }

  const candidates = raw.filter(isStoredDocument);
  const checks = await Promise.all(
    candidates.map(async (entry) => ((await localFileExists(entry.uri)) ? entry : null)),
  );
  return checks.filter((entry): entry is LocalDocument => entry !== null);
}

/** Writes the document list to the JSON manifest, ignoring write failures. */
export async function saveStoredDocuments(documents: LocalDocument[]): Promise<void> {
  try {
    const file = manifestFile();
    file.create({ overwrite: true, intermediates: true });
    await file.write(JSON.stringify(documents));
  } catch (error) {
    logDev('failed to save documents manifest', error);
  }
}
