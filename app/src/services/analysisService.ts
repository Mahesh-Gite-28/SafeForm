import axios, { isAxiosError, isCancel } from 'axios';
import { File } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { VAULT_REGISTRY } from '@/constants/vaultRegistry';
import type { UploadLanguage, UploadPage } from '@/features/upload/UploadContext';
import type { FormAnalysis } from '@/types';
import { isValidFormAnalysis } from '@/utils/validateFormAnalysis';

/** Nominal pacing interval (ms) used for progress steps on AnalysisScreen. */
export const ANALYSIS_DELAY_MS = 12_000;

/** Hard client-side timeout for form analysis requests (120 seconds). */
export const ANALYSIS_TIMEOUT_MS = 120_000;

/** Maximum long-side dimension (px) when resizing pages before upload. */
export const MAX_UPLOAD_DIMENSION_PX = 2000;

/** JPEG compression quality (0–1) used when re-encoding pages before upload. */
export const UPLOAD_JPEG_QUALITY = 0.8;

const MAX_FORM_HINT_LENGTH = 100;

export type AnalysisErrorCode =
  | 'CANCELLED'
  | 'CONFIG_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'UNREADABLE_FORM'
  | 'RATE_LIMIT_EXCEEDED'
  | 'AI_QUOTA_EXCEEDED'
  | 'SERVER_ERROR'
  | 'GATEWAY_TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN_ERROR';

export class AnalysisError extends Error {
  readonly code: AnalysisErrorCode;
  readonly status?: number;

  constructor(code: AnalysisErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'AnalysisError';
    this.code = code;
    this.status = status;
  }
}

export function isAnalysisCancelled(error: unknown): boolean {
  return error instanceof AnalysisError && error.code === 'CANCELLED';
}

export type AnalyzeFormOptions = {
  /** Cancels the in-flight preprocessing or upload; rejects with `CANCELLED`. */
  signal?: AbortSignal;
  /** Optional short context hint for the form (max 100 characters). */
  formHint?: string;
  /** Optional subset of approved Vault key names (never values). */
  allowedVaultKeys?: string[];
  /** Dev-only: reject immediately to exercise the error state. */
  simulateError?: boolean;
};

type PreparedPage = {
  uri: string;
  name: string;
  type: 'image/jpeg';
  isTempFile: boolean;
};

type MultipartFilePart = {
  uri: string;
  name: string;
  type: string;
};

function createCancelledError(): AnalysisError {
  return new AnalysisError('CANCELLED', 'Analysis cancelled.');
}

function getApiBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_API_URL?.trim() ?? '';
  if (!raw) {
    throw new AnalysisError(
      'CONFIG_ERROR',
      'Server address is not configured. Set EXPO_PUBLIC_API_URL in app/.env and restart Expo.',
    );
  }
  return raw.replace(/\/+$/, '');
}

/**
 * Downsamples an image while decoding so its long side is at most 2000 px
 * (preserving aspect ratio, without upscaling) and re-encodes it to a fresh
 * JPEG (quality 0.8). Re-encoding drops EXIF/GPS/camera metadata on Android
 * (`Bitmap.compress`) and iOS (`UIImage.jpegData`).
 */
async function preprocessPage(
  page: UploadPage,
  pageIndex: number,
): Promise<PreparedPage> {
  const context = ImageManipulator.manipulate(page.uri, {
    maxWidth: MAX_UPLOAD_DIMENSION_PX,
    maxHeight: MAX_UPLOAD_DIMENSION_PX,
  });

  const rendered = await context.renderAsync();
  try {
    const saved = await rendered.saveAsync({
      compress: UPLOAD_JPEG_QUALITY,
      format: SaveFormat.JPEG,
    });

    return {
      uri: saved.uri,
      name: `page_${pageIndex + 1}.jpg`,
      type: 'image/jpeg',
      isTempFile: saved.uri !== page.uri,
    };
  } finally {
    rendered.release();
    context.release();
  }
}

async function deleteTempFile(uri: string): Promise<void> {
  if (!uri) {
    return;
  }

  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
    return;
  } catch {
    // Fall back to legacy deleteAsync for paths the File API cannot handle.
  }

  try {
    await LegacyFileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Best-effort cleanup of temporary manipulated image files.
  }
}

function getServerErrorCode(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) {
    return undefined;
  }
  const error = (data as Record<string, unknown>).error;
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const code = (error as Record<string, unknown>).code;
  return typeof code === 'string' ? code : undefined;
}

function mapHttpStatusToError(status: number, serverCode?: string): AnalysisError {
  // The backend returns 429 for both per-minute rate limits and the daily AI
  // quota; distinguish them so the daily limit shows an accurate message
  // instead of a generic "try again in a minute".
  if (status === 429 && serverCode === 'AI_QUOTA_EXCEEDED') {
    return new AnalysisError(
      'AI_QUOTA_EXCEEDED',
      'The daily AI analysis limit has been reached. Please try again later.',
      status,
    );
  }

  switch (status) {
    case 413:
      return new AnalysisError(
        'FILE_TOO_LARGE',
        'One or more pages are too large (max 8 MB each). Please retake or choose smaller photos.',
        status,
      );
    case 415:
      return new AnalysisError(
        'UNSUPPORTED_MEDIA_TYPE',
        'Unsupported image format. Please upload JPG or PNG images only.',
        status,
      );
    case 422:
      return new AnalysisError(
        'UNREADABLE_FORM',
        'We could not read a valid form from these photos. Please upload clear, well-lit photos of a blank form.',
        status,
      );
    case 429:
      return new AnalysisError(
        'RATE_LIMIT_EXCEEDED',
        'Too many requests right now. Please wait a minute and try again.',
        status,
      );
    case 502:
      return new AnalysisError(
        'SERVER_ERROR',
        'The analysis service had trouble processing this form. Please try again in a moment.',
        status,
      );
    case 504:
      return new AnalysisError(
        'GATEWAY_TIMEOUT',
        'The analysis took too long on the server. Please try again, or upload fewer pages at a time.',
        status,
      );
    default:
      return new AnalysisError(
        'UNKNOWN_ERROR',
        'Could not analyze your form right now. Please try again.',
        status,
      );
  }
}

function mapRequestError(error: unknown, signal?: AbortSignal): AnalysisError {
  if (error instanceof AnalysisError) {
    return error;
  }

  if (signal?.aborted || isCancel(error)) {
    return createCancelledError();
  }

  if (isAxiosError(error)) {
    if (error.code === 'ERR_CANCELED') {
      return createCancelledError();
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new AnalysisError(
        'TIMEOUT',
        'The request timed out after 120 seconds. Check your connection or try fewer pages.',
      );
    }

    if (error.response) {
      return mapHttpStatusToError(
        error.response.status,
        getServerErrorCode(error.response.data),
      );
    }

    // No HTTP response received (offline, DNS failure, unreachable host, etc.).
    return new AnalysisError(
      'NETWORK_ERROR',
      'No internet connection or cannot reach the server. Check your network and try again.',
    );
  }

  return new AnalysisError(
    'UNKNOWN_ERROR',
    'Could not analyze your form right now. Please try again.',
  );
}

/**
 * Preprocesses blank form pages (resize <= 2000 px, JPEG ~0.8, EXIF stripped
 * via re-encoding), uploads them with `language` and approved Vault key names
 * ONLY (never Vault values), validates the `FormAnalysis` response, and deletes
 * temporary files afterwards.
 *
 * Never logs images, base64 data, Vault values, API keys, or request/response bodies.
 */
export async function analyzeForm(
  pages: UploadPage[],
  language: UploadLanguage,
  options: AnalyzeFormOptions = {},
): Promise<FormAnalysis> {
  const { signal, formHint, allowedVaultKeys, simulateError = false } = options;

  if (signal?.aborted) {
    throw createCancelledError();
  }

  if (simulateError) {
    throw new AnalysisError(
      'UNKNOWN_ERROR',
      'Simulated analysis failure (dev only). Please try again.',
    );
  }

  const baseUrl = getApiBaseUrl();
  const tempUris: string[] = [];

  try {
    const formData = new FormData();

    for (let i = 0; i < pages.length; i += 1) {
      if (signal?.aborted) {
        throw createCancelledError();
      }

      const prepared = await preprocessPage(pages[i], i);
      if (prepared.isTempFile) {
        tempUris.push(prepared.uri);
      }

      const filePart: MultipartFilePart = {
        uri: prepared.uri,
        name: prepared.name,
        type: prepared.type,
      };
      formData.append('pages', filePart as unknown as Blob);
    }

    if (signal?.aborted) {
      throw createCancelledError();
    }

    // Privacy rule: send canonical Vault key NAMES only, never Vault values.
    const keyNames =
      allowedVaultKeys ?? VAULT_REGISTRY.map((field) => field.key);

    formData.append('language', language);
    formData.append('allowed_vault_keys', JSON.stringify(keyNames));

    const trimmedHint = formHint?.trim();
    if (trimmedHint) {
      formData.append('form_hint', trimmedHint.slice(0, MAX_FORM_HINT_LENGTH));
    }

    const response = await axios.post(`${baseUrl}/api/analyze-form`, formData, {
      signal,
      timeout: ANALYSIS_TIMEOUT_MS,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    const body: unknown = response.data;
    if (
      typeof body !== 'object' ||
      body === null ||
      (body as Record<string, unknown>).success !== true ||
      !isValidFormAnalysis((body as Record<string, unknown>).data)
    ) {
      throw new AnalysisError(
        'INVALID_RESPONSE',
        'Received an unexpected response from the server. Please try again.',
      );
    }

    return (body as { success: true; data: FormAnalysis }).data;
  } catch (error) {
    throw mapRequestError(error, signal);
  } finally {
    // Always delete temporary resized JPEG files created during preprocessing.
    await Promise.all(tempUris.map((uri) => deleteTempFile(uri)));
  }
}
