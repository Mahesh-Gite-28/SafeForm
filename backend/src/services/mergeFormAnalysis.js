'use strict';

const { normalizeFormAnalysis } = require('../schemas');

const MAX_PAGES_PER_CHUNK = 3;
const DEFAULT_CHUNK_CONCURRENCY = 2;

const UNTITLED_SECTION = 'untitled section';
const BACK_PAGE_HINT_PATTERN =
  /\b(overleaf|reverse\s+side|back\s+page|turn\s+over|p\.?\s*t\.?\s*o\.?|continued\s+on\s+(?:the\s+)?(?:next|back|reverse)\s+page)\b/i;

const DOCUMENT_STATUS_RANK = Object.freeze({
  not_specified: 1,
  conditional: 2,
  required: 3,
});

/**
 * Splits an ordered array of page objects into contiguous groups of at most
 * `chunkSize` pages while preserving each page's original 1-based `pageNumber`.
 */
function chunkPages(pages, chunkSize = MAX_PAGES_PER_CHUNK) {
  const normalized = pages.map((page, idx) => ({
    ...page,
    pageNumber: page.pageNumber || idx + 1,
  }));

  const chunks = [];
  for (let i = 0; i < normalized.length; i += chunkSize) {
    chunks.push(normalized.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * Runs an async worker over `items` with at most `concurrency` in-flight calls.
 * Preserves input ordering in the returned array and rejects immediately on the
 * first failure (calling `onError` so callers can abort sibling work).
 */
async function runWithConcurrency(items, concurrency, worker, onError) {
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array(items.length);
  let nextIndex = 0;
  let failed = false;

  async function runWorker() {
    while (!failed) {
      const currentIndex = nextIndex;
      nextIndex += 1;

      if (currentIndex >= items.length) {
        return;
      }

      try {
        results[currentIndex] = await worker(items[currentIndex], currentIndex);
      } catch (err) {
        if (!failed) {
          failed = true;
          if (typeof onError === 'function') {
            onError(err);
          }
        }
        throw err;
      }
    }
  }

  const workers = Array.from({ length: limit }, () => runWorker());
  await Promise.all(workers);
  return results;
}

/**
 * Normalizes a section title for continuation matching across chunk boundaries.
 */
function normalizeSectionKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\s*\((?:cont(?:d|inued)?\.?)\)\s*$/i, '')
    .replace(/\s*[-–—]\s*continued\.?\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTextKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDocumentKey(name) {
  return normalizeTextKey(name).replace(/[.:;,\s]+$/, '');
}

/**
 * If a non-first chunk (e.g. pages 4..6) returned page numbers that are all
 * strictly within `1..chunk.length`, Gemini numbered relative to the batch;
 * remap them unambiguously to the original global page numbers.
 */
function remapBatchRelativePages(rawChunk, chunkPagesList) {
  if (!chunkPagesList || chunkPagesList.length === 0) {
    return rawChunk;
  }

  const firstPage = chunkPagesList[0].pageNumber;
  if (firstPage <= chunkPagesList.length) {
    return rawChunk;
  }

  const pageNumbers = [];
  for (const section of rawChunk.sections || []) {
    for (const field of section.fields || []) {
      pageNumbers.push(field.page_number);
    }
  }
  for (const doc of rawChunk.supporting_documents || []) {
    if (doc.source_page !== null && doc.source_page !== undefined) {
      pageNumbers.push(doc.source_page);
    }
  }

  if (pageNumbers.length === 0) {
    return rawChunk;
  }

  const allRelative = pageNumbers.every(
    (num) => Number.isInteger(num) && num >= 1 && num <= chunkPagesList.length,
  );
  if (!allRelative) {
    return rawChunk;
  }

  const offset = firstPage - 1;
  return {
    ...rawChunk,
    sections: rawChunk.sections.map((section) => ({
      ...section,
      fields: section.fields.map((field) => ({
        ...field,
        page_number: field.page_number + offset,
      })),
    })),
    supporting_documents: rawChunk.supporting_documents.map((doc) => ({
      ...doc,
      source_page: doc.source_page === null ? null : doc.source_page + offset,
    })),
  };
}

function getLastFieldPage(section) {
  if (!section.fields || section.fields.length === 0) {
    return null;
  }
  return section.fields.reduce((max, f) => Math.max(max, f.page_number), 0);
}

function getFirstFieldPage(section) {
  if (!section.fields || section.fields.length === 0) {
    return null;
  }
  return section.fields.reduce((min, f) => Math.min(min, f.page_number), Infinity);
}

function shouldJoinBoundarySections(prevSection, nextSection) {
  if (!prevSection || !nextSection) {
    return false;
  }

  const prevKey = normalizeSectionKey(prevSection.section_title);
  const nextKey = normalizeSectionKey(nextSection.section_title);

  if (prevKey && prevKey === nextKey) {
    return true;
  }

  // An "Untitled section" starting on the page immediately following the
  // previous section usually represents a heading-less continuation page.
  if (nextKey === UNTITLED_SECTION && nextSection.fields.length > 0) {
    const prevLastPage = getLastFieldPage(prevSection);
    const nextFirstPage = getFirstFieldPage(nextSection);
    if (prevLastPage !== null && nextFirstPage !== null && nextFirstPage === prevLastPage + 1) {
      return true;
    }
  }

  return false;
}

function mergeSupportingDocuments(chunks) {
  const merged = [];
  const indexByKey = new Map();

  for (const chunk of chunks) {
    for (const doc of chunk.supporting_documents || []) {
      const key = normalizeDocumentKey(doc.document_name);
      const existingIndex = indexByKey.get(key);

      if (existingIndex === undefined) {
        indexByKey.set(key, merged.length);
        merged.push({ ...doc });
        continue;
      }

      const existing = merged[existingIndex];
      const existingRank = DOCUMENT_STATUS_RANK[existing.status] || 0;
      const incomingRank = DOCUMENT_STATUS_RANK[doc.status] || 0;

      const betterReason =
        doc.reason && doc.reason.length > (existing.reason || '').length
          ? doc.reason
          : existing.reason;

      merged[existingIndex] = {
        document_name: existing.document_name,
        status: incomingRank > existingRank ? doc.status : existing.status,
        reason: betterReason,
        submission_type: existing.submission_type || doc.submission_type,
        source_page: existing.source_page !== null ? existing.source_page : doc.source_page,
      };
    }
  }

  return merged;
}

function deduplicateWarnings(warnings) {
  const seen = new Set();
  const result = [];

  for (const warning of warnings) {
    const trimmed = String(warning || '').trim();
    if (!trimmed) {
      continue;
    }
    const key = normalizeTextKey(trimmed);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

function collectPagesWithFields(sections) {
  const pagesWithFields = new Set();
  for (const section of sections) {
    for (const field of section.fields) {
      pagesWithFields.add(field.page_number);
    }
  }
  return pagesWithFields;
}

function hasBackPageHint(sections, supportingDocuments, warnings) {
  for (const section of sections) {
    if (BACK_PAGE_HINT_PATTERN.test(section.section_title)) {
      return true;
    }
    for (const field of section.fields) {
      if (
        BACK_PAGE_HINT_PATTERN.test(field.label) ||
        BACK_PAGE_HINT_PATTERN.test(field.explanation) ||
        BACK_PAGE_HINT_PATTERN.test(field.source_evidence)
      ) {
        return true;
      }
    }
  }
  for (const doc of supportingDocuments) {
    if (BACK_PAGE_HINT_PATTERN.test(doc.reason)) {
      return true;
    }
  }
  for (const warning of warnings) {
    if (BACK_PAGE_HINT_PATTERN.test(warning)) {
      return true;
    }
  }
  return false;
}

function pickFormTitle(chunks) {
  const genericTitles = new Set(['untitled', 'untitled form', 'form', 'unknown form']);
  let fallback = '';

  for (const chunk of chunks) {
    const title = String(chunk.form_title || '').trim();
    if (!title) {
      continue;
    }
    if (!fallback) {
      fallback = title;
    }
    if (!genericTitles.has(title.toLowerCase())) {
      return title;
    }
  }

  return fallback || 'Untitled form';
}

function stableSortByPage(sections) {
  const withSortedFields = sections.map((section, sectionIdx) => {
    const sortedFields = section.fields
      .map((field, fieldIdx) => ({ field, fieldIdx }))
      .sort((a, b) => a.field.page_number - b.field.page_number || a.fieldIdx - b.fieldIdx)
      .map((entry) => entry.field);

    const firstPage = sortedFields.length > 0 ? sortedFields[0].page_number : Infinity;
    return {
      section: { ...section, fields: sortedFields },
      firstPage,
      sectionIdx,
    };
  });

  // Preserve original chunk order when sections share a page or have no fields.
  return withSortedFields
    .sort((a, b) => {
      if (Number.isFinite(a.firstPage) && Number.isFinite(b.firstPage)) {
        if (a.firstPage !== b.firstPage) {
          return a.firstPage - b.firstPage;
        }
      }
      return a.sectionIdx - b.sectionIdx;
    })
    .map((entry) => entry.section);
}

/**
 * Merges ordered raw Gemini chunk results (each conforming to
 * `GeminiFormAnalysisSchema`) into a single validated `FormAnalysis` with
 * unique, stable server-owned IDs and orders.
 */
function mergeFormAnalyses(rawChunks, { language, pageCount, allowedVaultKeys } = {}) {
  const mergedSections = [];

  for (const chunk of rawChunks) {
    const chunkSections = chunk.sections || [];

    for (let i = 0; i < chunkSections.length; i += 1) {
      const incoming = {
        section_title: chunkSections[i].section_title,
        fields: chunkSections[i].fields.map((field) => ({ ...field })),
      };

      if (i === 0 && mergedSections.length > 0) {
        const previous = mergedSections[mergedSections.length - 1];
        if (shouldJoinBoundarySections(previous, incoming)) {
          previous.fields.push(...incoming.fields);
          continue;
        }
      }

      mergedSections.push(incoming);
    }
  }

  const orderedSections = stableSortByPage(mergedSections);
  const supporting_documents = mergeSupportingDocuments(rawChunks);

  const rawWarnings = [];
  for (const chunk of rawChunks) {
    if (Array.isArray(chunk.warnings)) {
      rawWarnings.push(...chunk.warnings);
    }
  }

  const pagesWithFields = collectPagesWithFields(orderedSections);
  if (pagesWithFields.size > 0) {
    for (let page = 1; page <= pageCount; page += 1) {
      if (!pagesWithFields.has(page)) {
        rawWarnings.push(
          `Page ${page} appears unclear or has no detectable form fields. Please check it manually.`,
        );
      }
    }
  }

  if (pageCount === 1) {
    rawWarnings.push(
      'Only 1 page was uploaded. If the form has a back page or reverse-side instructions, please upload it so no fields or required documents are missed.',
    );
  } else if (
    pageCount % 2 === 1 &&
    hasBackPageHint(orderedSections, supporting_documents, rawWarnings)
  ) {
    rawWarnings.push(
      `The form may have a missing back page (${pageCount} pages uploaded). Please check the reverse side of the last sheet for additional fields or document requirements.`,
    );
  }

  const mergedRaw = {
    form_title: pickFormTitle(rawChunks),
    sections: orderedSections,
    supporting_documents,
    warnings: deduplicateWarnings(rawWarnings),
  };

  return normalizeFormAnalysis(mergedRaw, {
    language,
    pageCount,
    allowedVaultKeys,
  });
}

module.exports = {
  MAX_PAGES_PER_CHUNK,
  DEFAULT_CHUNK_CONCURRENCY,
  chunkPages,
  runWithConcurrency,
  remapBatchRelativePages,
  mergeFormAnalyses,
};
