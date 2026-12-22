'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { VAULT_KEYS } = require('../src/config/vaultKeys');
const { SUPPORTED_LANGUAGES } = require('../src/schemas');
const { detectImageMimeType } = require('../src/utils/imageSignature');

const DEFAULT_TEST_FORMS_DIR = path.resolve(__dirname, '../test-forms');
const DEFAULT_LANGUAGE = 'en';
const DEFAULT_MAX_PAGES = 10;
const LOW_CONFIDENCE_THRESHOLD = 0.7;
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);

function naturalCompare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function parseCliArgs(argv) {
  const options = {
    dir: DEFAULT_TEST_FORMS_DIR,
    reportDir: null,
    language: DEFAULT_LANGUAGE,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--lang' && i + 1 < argv.length) {
      options.language = argv[i + 1];
      i += 1;
    } else if (arg === '--dir' && i + 1 < argv.length) {
      options.dir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--report-dir' && i + 1 < argv.length) {
      options.reportDir = path.resolve(argv[i + 1]);
      i += 1;
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }

  if (!SUPPORTED_LANGUAGES.includes(options.language)) {
    throw new Error(
      `Unsupported language "${options.language}". Use one of: ${SUPPORTED_LANGUAGES.join(', ')}.`,
    );
  }

  if (!options.reportDir) {
    options.reportDir = path.join(options.dir, '_reports');
  }

  return options;
}

/**
 * Discovers blank form subfolders and loads their valid JPG/PNG page images
 * in natural sorted filename order, ignoring empty files, non-image files,
 * hidden directories, and `_reports`.
 */
function discoverFormFolders(testFormsDir) {
  if (!fs.existsSync(testFormsDir)) {
    return { exists: false, folders: [], skipped: [] };
  }

  const stat = fs.statSync(testFormsDir);
  if (!stat.isDirectory()) {
    return { exists: false, folders: [], skipped: [] };
  }

  const entries = fs
    .readdirSync(testFormsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
    .sort((a, b) => naturalCompare(a.name, b.name));

  const folders = [];
  const skipped = [];

  for (const entry of entries) {
    const folderPath = path.join(testFormsDir, entry.name);
    const fileEntries = fs
      .readdirSync(folderPath, { withFileTypes: true })
      .filter((file) => file.isFile())
      .sort((a, b) => naturalCompare(a.name, b.name));

    const pages = [];
    for (const file of fileEntries) {
      const ext = path.extname(file.name).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        continue;
      }

      const filePath = path.join(folderPath, file.name);
      const fileStat = fs.statSync(filePath);
      if (fileStat.size === 0) {
        continue;
      }

      const buffer = fs.readFileSync(filePath);
      const detectedMime = detectImageMimeType(buffer);
      if (!detectedMime) {
        continue;
      }

      pages.push({
        fileName: file.name,
        pageNumber: pages.length + 1,
        mimeType: detectedMime,
        buffer,
      });
    }

    if (pages.length === 0) {
      skipped.push(entry.name);
      continue;
    }

    folders.push({
      name: entry.name,
      pages,
    });
  }

  return { exists: true, folders, skipped };
}

/**
 * Summarizes a normalized `FormAnalysis` result without retaining raw Gemini
 * text dumps, prompts, or image bytes.
 */
function summarizeFormAnalysis(folderName, analysis, durationMs) {
  const mappedKeys = [];
  const lowConfidenceFields = [];
  let fieldCount = 0;

  for (const section of analysis.sections) {
    for (const field of section.fields) {
      fieldCount += 1;

      if (field.vault_key !== null) {
        mappedKeys.push(field.vault_key);
      }

      if (field.confidence !== null && field.confidence < LOW_CONFIDENCE_THRESHOLD) {
        lowConfidenceFields.push({
          field_id: field.field_id,
          label: field.label,
          page_number: field.page_number,
          vault_key: field.vault_key,
          confidence: field.confidence,
        });
      }
    }
  }

  return {
    folder: folderName,
    status: 'ok',
    language: analysis.language,
    page_count: analysis.page_count,
    section_count: analysis.sections.length,
    field_count: fieldCount,
    mapped_key_count: mappedKeys.length,
    mapped_keys: mappedKeys,
    unique_mapped_keys: [...new Set(mappedKeys)].sort(),
    low_confidence_fields: lowConfidenceFields,
    warnings: [...analysis.warnings],
    duration_ms: durationMs,
    error: null,
  };
}

function summarizeFormError(folderName, { language, pageCount, durationMs, err }) {
  return {
    folder: folderName,
    status: 'error',
    language,
    page_count: pageCount,
    section_count: 0,
    field_count: 0,
    mapped_key_count: 0,
    mapped_keys: [],
    unique_mapped_keys: [],
    low_confidence_fields: [],
    warnings: [],
    duration_ms: durationMs,
    error: {
      code: err && typeof err.code === 'string' ? err.code : 'UNKNOWN_ERROR',
      message: err && err.message ? err.message : 'Evaluation failed.',
    },
  };
}

function formatMarkdownReport(report) {
  const lines = [
    '# SafeForm Evaluation Report',
    '',
    `- **Generated at:** ${report.generated_at}`,
    `- **Language:** ${report.language}`,
    `- **Forms evaluated:** ${report.totals.forms}`,
    `- **Succeeded:** ${report.totals.succeeded}`,
    `- **Failed:** ${report.totals.failed}`,
    `- **Total time:** ${report.totals.total_duration_ms} ms`,
    '',
    '| Form | Status | Pages | Sections | Fields | Mapped Keys | Low-Conf | Warnings | Time (ms) |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const item of report.results) {
    lines.push(
      `| ${item.folder} | ${item.status} | ${item.page_count} | ${item.section_count} | ${item.field_count} | ${item.mapped_key_count} | ${item.low_confidence_fields.length} | ${item.warnings.length} | ${item.duration_ms} |`,
    );
  }

  for (const item of report.results) {
    lines.push('', `## ${item.folder}`);
    if (item.status === 'error') {
      lines.push(`- **Error:** \`${item.error.code}\` — ${item.error.message}`);
      continue;
    }

    lines.push(
      `- **Pages:** ${item.page_count} | **Language:** ${item.language} | **Time:** ${item.duration_ms} ms`,
      `- **Sections:** ${item.section_count} | **Fields:** ${item.field_count} | **Mapped keys (${item.mapped_key_count}):** ${
        item.mapped_keys.length > 0 ? item.mapped_keys.join(', ') : 'none'
      }`,
    );

    if (item.low_confidence_fields.length > 0) {
      lines.push('- **Low-confidence fields (< 0.7):**');
      for (const field of item.low_confidence_fields) {
        const mapped = field.vault_key ? ` -> \`${field.vault_key}\`` : '';
        lines.push(
          `  - [${field.field_id}] p.${field.page_number} "${field.label}" (confidence: ${field.confidence})${mapped}`,
        );
      }
    } else {
      lines.push('- **Low-confidence fields (< 0.7):** none');
    }

    if (item.warnings.length > 0) {
      lines.push('- **Warnings:**');
      for (const warning of item.warnings) {
        lines.push(`  - ${warning}`);
      }
    } else {
      lines.push('- **Warnings:** none');
    }
  }

  lines.push('');
  return lines.join('\n');
}

function printConsoleSummary(report, reportPaths) {
  console.log(`\nSafeForm Evaluation Summary (language=${report.language})`);
  console.log('------------------------------------------------------------');

  for (const item of report.results) {
    if (item.status === 'error') {
      console.log(
        `[FAIL] ${item.folder} | pages=${item.page_count} | ${item.duration_ms}ms | ${item.error.code}: ${item.error.message}`,
      );
      continue;
    }

    console.log(
      `[OK]   ${item.folder} | pages=${item.page_count} | sections=${item.section_count} | fields=${item.field_count} | mapped=${item.mapped_key_count} | low_conf=${item.low_confidence_fields.length} | warnings=${item.warnings.length} | ${item.duration_ms}ms`,
    );
    console.log(
      `       mapped_keys: ${item.mapped_keys.length > 0 ? item.mapped_keys.join(', ') : 'none'}`,
    );
    if (item.low_confidence_fields.length > 0) {
      for (const field of item.low_confidence_fields) {
        console.log(
          `       low_conf: ${field.field_id} (p.${field.page_number}) "${field.label}" conf=${field.confidence} key=${field.vault_key || 'null'}`,
        );
      }
    }
    if (item.warnings.length > 0) {
      for (const warning of item.warnings) {
        console.log(`       warning: ${warning}`);
      }
    }
  }

  console.log('------------------------------------------------------------');
  console.log(
    `Totals: ${report.totals.forms} form(s), ${report.totals.succeeded} ok, ${report.totals.failed} failed, ${report.totals.total_duration_ms}ms`,
  );
  console.log(`JSON report: ${reportPaths.jsonPath}`);
  console.log(`Markdown report: ${reportPaths.mdPath}`);
}

function printMissingInstructions(testFormsDir) {
  console.log(`No blank form folders with valid JPG/PNG images found in:\n  ${testFormsDir}`);
  console.log('');
  console.log('Add one subfolder per blank form (never real filled forms):');
  console.log('  backend/test-forms/');
  console.log('    bank-kyc-en/');
  console.log('      page1.jpg');
  console.log('      page2.jpg');
  console.log('    scholarship-hi/');
  console.log('      page1.png');
  console.log('');
  console.log('Then run: node scripts/evaluate.js --lang en');
}

async function runEvaluation(options = {}) {
  const testFormsDir = options.dir || DEFAULT_TEST_FORMS_DIR;
  const reportDir = options.reportDir || path.join(testFormsDir, '_reports');
  const language = options.language || DEFAULT_LANGUAGE;
  const maxPages = options.maxPages || DEFAULT_MAX_PAGES;
  const logger = options.logger || console;

  const { exists, folders, skipped } = discoverFormFolders(testFormsDir);

  if (skipped.length > 0) {
    for (const name of skipped) {
      logger.log(`[SKIP] ${name} (no valid non-empty JPG/PNG images found)`);
    }
  }

  if (!exists || folders.length === 0) {
    if (options.printInstructions !== false) {
      printMissingInstructions(testFormsDir);
    }
    return { report: null, reportPaths: null, skipped };
  }

  // Loaded lazily so missing/empty `test-forms/` exits cleanly even without GEMINI_API_KEY.
  const analyzeFormPages =
    options.analyzeFormFn || require('../src/services/geminiService').analyzeFormPages;

  const results = [];
  let totalDurationMs = 0;

  for (const folder of folders) {
    const start = Date.now();
    try {
      if (folder.pages.length > maxPages) {
        const err = new Error(`Folder contains ${folder.pages.length} images (max ${maxPages}).`);
        err.code = 'TOO_MANY_PAGES';
        throw err;
      }

      const analysis = await analyzeFormPages({
        pages: folder.pages.map(({ pageNumber, mimeType, buffer }) => ({
          pageNumber,
          mimeType,
          buffer,
        })),
        language,
        allowedVaultKeys: [...VAULT_KEYS],
        formHint: null,
      });

      const durationMs = Date.now() - start;
      totalDurationMs += durationMs;
      results.push(summarizeFormAnalysis(folder.name, analysis, durationMs));
    } catch (err) {
      const durationMs = Date.now() - start;
      totalDurationMs += durationMs;
      results.push(
        summarizeFormError(folder.name, {
          language,
          pageCount: folder.pages.length,
          durationMs,
          err,
        }),
      );
    }
  }

  const succeeded = results.filter((r) => r.status === 'ok').length;
  const report = {
    generated_at: new Date().toISOString(),
    language,
    totals: {
      forms: results.length,
      succeeded,
      failed: results.length - succeeded,
      total_duration_ms: totalDurationMs,
    },
    results,
  };

  fs.mkdirSync(reportDir, { recursive: true });
  const jsonPath = path.join(reportDir, 'evaluation-report.json');
  const mdPath = path.join(reportDir, 'evaluation-report.md');
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  fs.writeFileSync(mdPath, formatMarkdownReport(report), 'utf8');

  const reportPaths = { jsonPath, mdPath };
  if (options.printSummary !== false) {
    printConsoleSummary(report, reportPaths);
  }

  return { report, reportPaths, skipped };
}

async function main() {
  let options;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[error] ${err.message}`);
    process.exitCode = 1;
    return;
  }

  await runEvaluation(options);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`[error] Evaluation failed: ${err && err.code ? err.code : 'UNKNOWN_ERROR'}`);
    process.exitCode = 1;
  });
}

module.exports = {
  LOW_CONFIDENCE_THRESHOLD,
  parseCliArgs,
  discoverFormFolders,
  summarizeFormAnalysis,
  formatMarkdownReport,
  runEvaluation,
};
