# SafeForm

SafeForm helps people fill out **physical (paper) forms** correctly. You upload photos of a blank form, the backend analyzes it with Google Gemini, and the mobile app turns that into a clear, section-by-section **filling guide** — matching the form's fields against the personal details you keep in an on-device Vault.

> **Privacy first.** Your Vault values never leave the device. The backend only ever receives the _names_ of approved Vault keys (for example `full_name`), never the values themselves.

## Features

- **Capture or pick** up to 10 page images (JPG/PNG, ≤ 8 MB each) of a blank form.
- **AI form analysis** — Gemini returns a structured guide: sections, fields, field types, explanations, checkbox options, office-use-only / leave-blank flags, and required attachments.
- **Language-aware guidance** — explanations in English, Hindi, or Marathi.
- **On-device Vault** — personal/banking/education details stored locally, encrypted at rest (AES-256-GCM with a key held in `expo-secure-store`).
- **Sensitive data masking** — Aadhaar/PAN/bank numbers show only the last 4 digits in the UI.
- **Documents** — keep local copies of supporting documents for reference.
- **History** — revisit past analyses and guides.

## Repository layout

```
SafeForm/
├── app/       # Expo SDK 58 + TypeScript + Expo Router mobile app
├── backend/   # Node.js/Express API that talks to Google Gemini
└── ...
```

## Tech stack

- **App:** Expo SDK 58, React Native 0.88, TypeScript, Expo Router, `expo-secure-store`, `expo-local-authentication`, `expo-image-picker`, `expo-document-picker`.
- **Backend:** Node.js ≥ 20, Express 5, `@google/genai` (Gemini), `multer` (in-memory uploads), `zod` (schema validation), `helmet`, `express-rate-limit`.

## Prerequisites

- **Node.js ≥ 20** and npm.
- A **Google AI Studio (Gemini) API key**.
- **Expo tooling.** Some features use native modules (`expo-local-authentication`, `expo-secure-store`, `expo-screen-capture`), so a **development build** is required — these do **not** run in Expo Go. Use `npx expo run:android` / `npx expo run:ios` locally or an [EAS development build](https://docs.expo.dev/develop/development-builds/introduction/).

## Quick start

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # then set GEMINI_API_KEY (required)
npm run dev                 # or: npm start   -> http://localhost:3000
```

Verify it's up:

```bash
curl http://localhost:3000/health   # -> {"success":true}
```

The server **fails fast on startup** if `GEMINI_API_KEY` is missing.

### 2. Mobile app

```bash
cd app
npm install
cp .env.example .env        # then set EXPO_PUBLIC_API_URL
npx expo start
```

If you're testing on a **physical phone over Wi-Fi**, point `EXPO_PUBLIC_API_URL` at your computer's LAN IP (for example `http://192.168.1.20:3000`), not `localhost`.

## Environment variables

**`backend/.env`** (see [`backend/.env.example`](backend/.env.example)):

| Variable         | Required | Default            | Notes                                            |
| ---------------- | -------- | ------------------ | ------------------------------------------------ |
| `PORT`           | no       | `3000`             | HTTP port.                                       |
| `GEMINI_API_KEY` | **yes**  | —                  | From Google AI Studio; server won't start without it. |
| `GEMINI_MODEL`   | no       | `gemini-3.8-flash` | Gemini model id. Free tiers have daily request limits. |
| `MAX_PAGES`      | no       | `10`               | Max pages per upload.                            |
| `MAX_FILE_MB`    | no       | `8`                | Max size per page image.                         |

**`app/.env`** (see [`app/.env.example`](app/.env.example)):

| Variable              | Required | Notes                                                                 |
| --------------------- | -------- | --------------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL` | **yes**  | Base URL of the backend. Public value only — **never** put secrets in `EXPO_PUBLIC_*`. |

## API

| Method | Path                | Description                              |
| ------ | ------------------- | ---------------------------------------- |
| `GET`  | `/health`           | Liveness probe → `{ "success": true }`.  |
| `POST` | `/api/analyze-form` | Analyze uploaded blank form pages.       |

`POST /api/analyze-form` is `multipart/form-data`:

- `pages` — 1–`MAX_PAGES` JPG/PNG images.
- `language` — one of `en`, `hi`, `mr`.
- `allowed_vault_keys` — JSON string array of approved Vault **key names only** (no values).
- `form_hint` — optional ≤ 100-character context hint.

Success response:

```json
{ "success": true, "data": { "form_title": "…", "language": "hi", "page_count": 2, "sections": [], "supporting_documents": [], "warnings": [] } }
```

Errors use a consistent envelope:

```json
{ "success": false, "error": { "code": "AI_QUOTA_EXCEEDED", "message": "The daily AI analysis limit has been reached. Please try again later." } }
```

## Testing & checks

```bash
# Backend unit + integration tests
npm --prefix backend test

# App typecheck and lint
cd app
npx tsc --noEmit
npx expo lint
```

## Contributing

Contributions are welcome — please read [`CONTRIBUTING.md`](CONTRIBUTING.md) first. The most important rule: **never commit real KYC documents or personal data.**

## License

[MIT](LICENSE).
