# PDF SmartFill AI — Technical Recommendations

## Priority 1 — Correctness / Data Integrity

### 1.1 Google Sheets sheet name is hardcoded
**Location:** `src/services/googleDriveService.ts:164`, `src/components/steps/DataSourceStep.tsx:285`

After a user picks a spreadsheet from the Drive Picker, `fetchSheetData` is always called with `'Sheet1'` as the sheet name. Files with differently-named sheets (e.g. "Data", "Jan 2025") will silently return empty data.

**Fix:** After `openDrivePicker()` resolves, use the Sheets API to fetch `spreadsheets.get` and list available sheet names, then prompt the user to select one (or auto-select the first).

---

### 1.2 JWT credential decoded without verification
**Location:** `src/services/authService.ts:118-121`

```typescript
const payload = JSON.parse(atob(parts[1]));
```

The Google ID token payload is decoded client-side with no signature verification. This is acceptable for populating UI only, but if any auth decision is ever made server-side, the raw credential string (not the decoded payload) should be sent to the server for verification.

**Note:** This is fine for the current client-only use case. Document clearly that the mock auth system is not production-ready.

---

### 1.3 `simpleHash` is not a password hash
**Location:** `src/services/authService.ts:14-22`

The mock authentication uses a djb2-style numeric hash that can be reversed by brute force instantly. Passwords stored in `localStorage` are trivially extractable.

**Fix (if mock auth is kept):** Swap to `crypto.subtle.digest('SHA-256', ...)` for at minimum a deterrent, and note in code that this is a demo-only auth system. Long-term, replace with a real auth provider.

---

## Priority 2 — UX / Functional Gaps

### 2.1 PDF generation is sequential — no parallelism
**Location:** `src/components/steps/ResultsStep.tsx:86-108`

Each PDF is generated one at a time (`await fillPdf(...)` inside a `for` loop). For large batches this is slow.

**Fix:** Process in bounded parallel batches using a concurrency limiter:
```typescript
// Example: 4 concurrent PDFs
const CONCURRENCY = 4;
// chunk rows and process with Promise.all per chunk
```
Keep the abort mechanism (`abortRef.current`) working across batches.

---

### 2.2 Manual data entry state is lost on tab switch
**Location:** `src/components/steps/DataSourceStep.tsx:259-260`

`manualColumns` and `manualRows` are local state in `DataSourceStep`. Switching to a different data source tab (CSV, Google Sheets) and back resets the manual grid.

**Fix:** Either lift manual grid state to `App.tsx` alongside `dataSource`, or persist it with `useRef` so it survives re-renders without triggering them.

---

### 2.3 Google Sheets re-fetch always targets 'Sheet1'
Same as 1.1 above — also affects the refresh button on the loaded data preview.

---

### 2.4 No field validation before generation
**Location:** `src/components/steps/ResultsStep.tsx`

Required fields (if `PdfField.required` is set) are detected and stored in `pdfFields` but never validated against the data before generating. A partially filled required field silently produces an incomplete PDF.

**Fix:** Add a pre-generation check: warn if required PDF fields have no mapped column, or if mapped column is empty for any row.

---

## Priority 3 — Code Quality

### 3.1 `useEffect` dependency suppression in `ResultsStep`
**Location:** `src/components/steps/ResultsStep.tsx:67`, `src/components/steps/ResultsStep.tsx:76`

Two `useEffect` hooks use `// eslint-disable-line react-hooks/exhaustive-deps` to suppress missing dependency warnings. The initialization effect intentionally excludes `onGeneratedFilesChange` to avoid an infinite loop.

**Fix:** Wrap `onGeneratedFilesChange` in `useCallback` in `App.tsx` (it already accepts a stable setter function — just memoize the callback), then remove the eslint-disable comments and properly declare the dependency.

---

### 3.2 `GroupCard` local `labelValue` state can desync from prop
**Location:** `src/components/steps/FieldMappingStep.tsx:28`

`labelValue` is initialised from `group.label` once: `useState(group.label)`. If the parent updates the group label externally, `labelValue` becomes stale.

**Fix:** Add a `useEffect` that syncs `labelValue` when `group.label` changes, or use a controlled pattern that reads directly from `group.label` when not in edit mode (which the component already does for display — the `labelValue` state is only used during active editing, so the risk is minimal in practice).

---

### 3.3 `openDrivePicker` calls `loadGapi()` redundantly
**Location:** `src/services/googleDriveService.ts:127`, then again at line 130 (`gapi.load('picker', ...)`).

`loadGapi()` loads `client:picker`, then `openDrivePicker` immediately calls `window.gapi.load('picker', ...)` again. The second load is redundant since it was already loaded.

**Fix:** Remove the inner `gapi.load('picker', ...)` call in `openDrivePicker` — after `await loadGapi()`, the picker library is already available.

---

### 3.4 Type cast for Google Picker builder
**Location:** `src/services/googleDriveService.ts:142`

```typescript
const pickerBuilder = new (gp.picker.PickerBuilder as any)();
```

The `as any` cast was needed because of complex fluent-builder return type inference. The existing loose typings in the `GooglePickerLib` interface could be tightened or replaced with a proper `@types/google.picker` definition if available.

---

## Priority 4 — Security Observations

### 4.1 Gemini API key stored in localStorage
**Location:** `src/App.tsx:17`, `src/services/aiService.ts:9-13`

The Gemini API key is stored in `localStorage` and sent directly from the browser. Any JS running on the page (including browser extensions) can read it.

**Note:** This is a common pattern for developer-oriented tools. The key is user-supplied and user-managed. Document this clearly. For a production SaaS deployment, proxy the Gemini API through a backend to avoid key exposure.

### 4.2 Google OAuth access token stored in module-level variable
**Location:** `src/services/googleDriveService.ts:36`

`accessToken` is a module-level `let` variable. It persists for the lifetime of the page session and is not encrypted. Token expiry is not actively managed — the app handles 401 responses reactively by clearing the token and asking the user to reconnect.

This is acceptable for a client-only app. Token is never written to `localStorage`.
