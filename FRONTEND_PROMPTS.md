# SafeForm Frontend: Step-by-Step Codex Prompts

## How to use

1. Put this file in the `SafeForm` folder, next to `AGENTS.MD`.
2. Run one step at a time. Tell Codex:
   `Read FRONTEND_PROMPTS.md. Follow "Common rules". Do Step 1 only.`
3. Test on your phone. If it works, commit: `git add . && git commit -m "step 1"`
4. Then move to the next step. If something breaks, fix it before going ahead.

---

## Common rules (apply to every step)

- Read `AGENTS.MD` and `app/AGENTS.md` first. If they conflict, `AGENTS.MD` wins.
- This is a frontend-first pass. This step order replaces the phase order in `AGENTS.MD`.
- Work only inside `app/`. Use TypeScript. Avoid `any`.
- Check the Expo SDK 58 docs before using any Expo API.
- Install packages only with `npx expo install`.
- No backend, API calls, Gemini, real authentication, database or encryption.
- Use fictional data only.
- Keep route files in `src/app/` thin. Put screen logic in `src/features/<name>/`.
- Reuse shared components. Take colors and spacing from the theme.
- Every screen must scroll, respect safe areas and work with the keyboard open.
- Do not show developer notes or implementation details in the UI.
- Do only the requested step.
- At the end, run `npx tsc --noEmit`, fix errors, and list the changed files.

---

## Step 1: Foundation

```
1. Remove the Expo demo screens, demo components and unused demo code.
2. Create src/components, src/constants, src/features, src/services,
   src/types and src/utils.
3. Set up Expo Router:
   - Tabs: Home, Vault
   - Stack screens: edit-vault, upload, analysis, guide, history,
     settings, lock
4. Theme (light only): primary #2563EB, background #F7F9FC, white cards,
   green, orange and blue status colors, spacing, radius, text sizes.
   Set userInterfaceStyle to "light" in app.json.
5. Set the app name to SafeForm in app.json.
6. Components: Screen, Header, Button (primary, secondary, disabled,
   loading), Card, Input (label, error, required/optional), Badge.
7. Each screen is a placeholder with a title.
```

**Check:** app opens, both tabs work, no TypeScript errors.

---

## Step 2: Types, dummy data and shared state

```
1. src/types: types for VaultKey, VaultField, FormAnalysis, Section,
   Field, SupportingDocument and RecentForm. Follow the JSON structure
   in AGENTS.MD section 9, using the same property names.
2. src/constants/vaultRegistry.ts: key, label, category, input type,
   sensitive, recommended. Use the key names from AGENTS.MD section 4.2.
3. src/features/vault: dummy Vault based on AGENTS.MD section 20.
   Leave some fields empty.
4. src/features/guide/mockAnalysis.ts: a dummy "SBI KYC Update Form" with
   3 pages and Hindi explanations. Include: a field with a Vault value,
   a field with a missing value, vault_key null, checkbox options,
   office_use_only, leave_blank, a signature field, supporting documents
   and one warning.
5. A React Context that holds the Vault in memory (no persistence).
6. utils: vaultCompletion() (recommended fields only) and
   mergeVaultWithForm() as described in AGENTS.MD section 10.
```

**Check:** `npx tsc --noEmit` passes.

---

## Step 3: Home screen

```
Build Home to match "UI DEMO/Home.png".
1. Header: SafeForm logo and name, settings icon (no notification bell).
2. Greeting using the first name from the Vault.
3. "Need Help Filling a Form?" card with Upload Form button.
4. Vault progress ring using vaultCompletion(), with "Complete Vault".
5. Privacy card: "Your Vault details stay on this device. Only blank form
   images, language and field names are sent for AI analysis."
6. Recent Forms with "View Results", an empty state and a "See all"
   link to History.
```

**Check:** all buttons open the right screen.

---

## Step 4: Upload screen

```
Build Upload to match "UI DEMO/Upload Form.png".
1. Warning: upload only blank, unfilled forms.
2. Take Photo and Choose from Gallery (multiple) using expo-image-picker.
3. Thumbnails with preview, move up, move down and remove.
4. Up to 10 pages, 8 MB each, JPG and PNG only. No PDF text.
5. Language dropdown: English, Hindi, Marathi.
6. Analyze Form button, disabled with no pages.
7. On press, confirm "Are these pages blank?", then open Analysis.
8. Keep selected pages and language in shared state.
Handle cancel and permission denied without crashing.
```

**Check:** add 3 photos, reorder, remove one, deny permission once.

---

## Step 5: AI Analysis screen

```
Build Analysis to match "UI DEMO/AI Analysis.png".
1. Show the real page count and language from Upload.
2. Steps: reading pages, identifying sections, detecting fields,
   preparing explanations, finding documents.
3. Create services/analysisService.ts with analyzeForm(pages, language)
   that waits 3 seconds and returns the mock analysis.
4. Show a spinner and step list. No fake percentage.
5. States: loading, success, error with Retry, and Cancel.
   Add a development-only flag to test the error state.
6. On success, replace this screen with Guide, so Back does not
   return to the loading screen.
The mock explanations stay in Hindi for now.
```

**Check:** success, retry and cancel all work.

---

## Step 6: Form Filling Guide (most important)

```
Build Guide to match "UI DEMO/Form Filling Guide.png".
Follow AGENTS.MD section 11.
1. Header: form title, page count, language, warnings.
2. All sections and fields in original order. Not collapsed by default.
3. Keep original labels in English. Explanations in the mock language.
4. Field card types:
   - Vault value: green "Vault से उपलब्ध", full value, Copy button
   - Missing or no key: orange "खुद भरें", explanation, no empty input
   - Office use: "केवल कार्यालय उपयोग के लिए"
   - Leave blank: orange "खाली छोड़ें"
   - Signature or photo: blue "महत्वपूर्ण निर्देश"
5. Show checkbox options.
6. "Documents to Attach" at the bottom, with status and reason.
7. Copy uses expo-clipboard and shows a short confirmation.
8. Use FlatList or SectionList. Text must be easy to read on a phone.
```

**Check:** every mock field appears, copy works, long Hindi text is not cut.

---

## Step 7: My Vault

```
Build the Vault tab to match "UI DEMO/My Vault.png".
1. Completion card from vaultCompletion().
2. Category cards built from vaultRegistry, including Banking.
3. Filled / total counts calculated from data.
4. Mask Aadhaar, PAN and account number on this screen.
5. Search by field label.
6. Edit opens edit-vault for that category.
```

**Check:** counts and percentage match the dummy data.

---

## Step 8: Edit Vault Details

```
Build edit-vault to match "UI DEMO/Edit Vault Details.png".
1. Show fields of the selected category from vaultRegistry.
2. Correct keyboard type for each field.
3. Validators in utils/validators.ts: mobile, email, date, Aadhaar
   (12 digits), PAN, PIN code, IFSC, account number.
4. One "Save details" button. Partial details are allowed.
5. Delete a value, and add a custom field (label and value).
6. Warn before leaving with unsaved changes.
7. Save to the in-memory Context only.
Do not log any value.
```

**Check:** after saving, Vault, Home and Guide show the new value.

---

## Step 9: History and Settings

```
There are no demo images for these. Match the Home screen style.
History: list of forms with title, date, page count, "View Results",
delete with confirmation, and an empty state.
Settings: auto-lock timeout, default language (used by Upload),
privacy information (text from AGENTS.MD section 16.8), app version,
"Clear local data" with confirmation (resets in-memory data).
```

**Check:** default language changes the Upload screen.

---

## Step 10: Lock screen (UI only)

```
Build lock using "UI DEMO/Secure App Lock.png" if present.
Show only: logo, "Unlock SafeForm", one short line, and one
"Unlock" button. No flow diagram or technical text.
The button opens Home. Add a comment that real authentication
is not implemented yet. Show this screen on app start.
```

**Check:** app starts on the lock screen, and Back does not return to it.

---

## Step 11: Polish and check

```
1. Test every screen on a small Android screen and with large font size.
2. Fix cut text, overlap and keyboard problems.
3. Make headers, spacing, buttons and empty states consistent.
4. Add accessibility labels to icon buttons.
5. Remove unused files and packages.
6. Run npx tsc --noEmit and npx expo-doctor.
Report anything that still does not work. Add no new features.
```

---

## After the frontend

Next: native app lock and encrypted Vault, then backend and Gemini.
Do not put real personal details in the app until encryption is done.
