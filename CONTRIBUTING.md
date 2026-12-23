# Contributing to SafeForm

Thanks for your interest in improving SafeForm! This guide covers local setup, the checks we run, and the few hard rules we enforce.

## Code of conduct

Be respectful and constructive. Assume good intent. Harassment or discrimination of any kind is not tolerated.

## Non-negotiable data rules

These rules exist because SafeForm handles highly sensitive personal information.

1. **Never commit real KYC documents or personal data.** No real Aadhaar/PAN/passport images, bank statements, filled forms, or screenshots of someone's identity documents. Use your own **synthetic or redacted** samples only, and keep them out of the repository when in doubt.
2. **Never commit real secrets.** No API keys, tokens, or credentials. `.env` files are git-ignored — commit changes to `.env.example` instead, using safe placeholder values only.
3. **Never commit generated test artifacts or temporary scan files** (for example the `backend/test-forms/` directory, which is git-ignored).

If you accidentally commit a secret or real document, rotate/revoke the secret and open an issue or PR to remove it — deleting it in a later commit is not enough.

## Local setup

### Backend

```bash
cd backend
npm install
cp .env.example .env     # set GEMINI_API_KEY (required)
npm run dev              # http://localhost:3000
```

### Mobile app

```bash
cd app
npm install
cp .env.example .env     # set EXPO_PUBLIC_API_URL
npx expo start
```

Native-dependent features (app lock, secure storage) require a development build, not Expo Go. See the [README](README.md) for details.

## Running checks

Please run these before opening a pull request.

```bash
# Backend tests (node:test)
npm --prefix backend test

# App typecheck + lint
cd app
npx tsc --noEmit
npx expo lint
```

All of the above must pass.

## Coding guidelines

- **App:** TypeScript, no `any`. Follow Expo Router conventions (`src/app/` holds routes; feature logic lives in `src/features/<name>/`). Reuse shared components and theme tokens.
- **Backend:** CommonJS, `'use strict'`, 2-space indentation. Keep error responses in the shared `{ success, error: { code, message } }` envelope.
- **Privacy:** never log Vault values, OCR text, base64 images, full API payloads, or API keys. Keep uploaded images in memory only.
- **Scope:** keep changes focused and avoid unrelated refactors.

## Testing expectations

- Add or update tests for backend behavior changes. Mock the Gemini client (`createGeminiService({ client })`) instead of making real API calls.
- If you change an API response shape, update the frontend caller in `app/` in the same pull request.

## Pull request process

1. Fork the repository and create a topic branch (for example `fix/daily-quota-429`).
2. Make your change with tests and run all checks locally.
3. Fill out the [pull request template](.github/pull_request_template.md).
4. Keep pull requests small and focused; describe the change and how you verified it.
5. A maintainer will review. Please address review comments with follow-up commits.

## Reporting bugs

Open an issue with steps to reproduce, expected vs. actual behavior, and your environment (OS, Node version, Expo SDK/device). **Do not attach real personal documents** to issues — redact or use synthetic samples.
