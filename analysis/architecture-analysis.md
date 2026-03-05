# PDF SmartFill AI — Architecture Analysis

## Architectural Pattern

**Single-Page Application (SPA) with a Linear Wizard**

The application is a client-only React SPA. There is no backend — all PDF processing, AI API calls, data parsing, and file generation run entirely in the browser. State is managed with React `useState` hooks lifted to the root `App.tsx` component and passed down via props (prop drilling).

---

## Component Architecture

```
App.tsx  (wizard orchestrator — owns all shared state)
├── Header.tsx
│   └── UserMenu.tsx / GuestMenu
├── Stepper.tsx                (visual step indicator)
├── [Step Content — conditional render by currentStep]
│   ├── PdfUploadStep.tsx      (step 1)
│   ├── FieldMappingStep.tsx   (step 2)
│   │   └── GroupCard          (inline sub-component)
│   ├── DataSourceStep.tsx     (step 3)
│   │   ├── ManualGrid         (inline sub-component)
│   │   └── ColumnMappingPanel (inline sub-component)
│   └── ResultsStep.tsx        (step 4)
├── AuthModal.tsx              (modal, conditional)
└── SettingsView.tsx           (modal, conditional)
```

Sub-components (`GroupCard`, `ManualGrid`, `ColumnMappingPanel`) are defined as local functions within their parent step file rather than separate files. This keeps related UI logic co-located.

---

## Data Flow

```
User Action
    │
    ▼
Step Component (local UI state: loading, error, dragging, etc.)
    │
    ├─► Service call (pdfService / aiService / googleDriveService)
    │         │
    │         ▼
    │     External API / Browser API
    │         │
    │         ▼
    │     Resolved data
    │
    └─► Callback prop (onPdfLoaded / onGroupsChange / onDataSourceChange / etc.)
              │
              ▼
           App.tsx (updates shared state)
              │
              ▼
           Prop passed back to step components on next render
```

**No global state management library** (no Redux, Zustand, or Context). All shared state (pdfFile, pdfFields, fieldGroups, dataSource, columnMapping, generatedFiles) lives in `App.tsx` as individual `useState` calls.

---

## Service Layer

Each service is a pure module of async functions — no classes, no singletons (except the Gemini client cache).

### `pdfService.ts`
- **`getPdfFields(file)`** — Loads PDF with `pdf-lib`, iterates `form.getFields()`, returns typed `PdfField[]`.
- **`fillPdf(file, row, fieldGroups, columnMapping)`** — Reloads original PDF bytes, builds a `fieldName → value` map from the column mapping, applies values to each field type (text/checkbox/radio/dropdown), flattens the form (makes fields non-editable), returns a `Blob`.

### `aiService.ts`
- **`suggestFieldGroups(fields, apiKey)`** — Sends field names/types to Gemini with a structured prompt. Parses JSON response into `FieldGroup[]`.
- **`suggestColumnMapping(fieldGroups, dataColumns, apiKey)`** — Sends group labels and data column names to Gemini. Returns a `Record<groupId, columnName>` mapping.
- Caches `GoogleGenAI` client instances by API key (`clientCache: Map<string, GoogleGenAI>`).
- `extractJson()` helper strips markdown code fences from model responses.

### `authService.ts`
- **Mock auth** — Users/passwords stored in `localStorage` (`pdf_smartfill_users`). Password "hashed" with a djb2-style numeric hash (not cryptographically secure — intentionally a mock).
- **Google Sign-In** — Uses Google Identity Services (`window.google.accounts.id`). Decodes the returned JWT credential payload with `atob()` to extract user info. No server-side token verification.
- **Session persistence** — Stored in `sessionStorage` (and optionally `localStorage` for "remember me") under `pdf_smartfill_session`.

### `googleDriveService.ts`
- **`loadGapi()`** — Loads `gapi.client` with Sheets API discovery doc.
- **`handleAuthClick()`** — Requests an OAuth2 access token via `google.accounts.oauth2.initTokenClient`. Stores token in module-level `accessToken` variable.
- **`openDrivePicker()`** — Opens Google Drive Picker filtered to spreadsheets.
- **`fetchSheetData(sheetId, sheetName)`** — Fetches sheet values via Sheets API v4 REST endpoint with Bearer token. Converts 2D array to `DataSource` with typed rows.

---

## State Transitions

When a new PDF is uploaded (Step 1 `onPdfLoaded`), all downstream state is reset:
```
setPdfFile(file)
setPdfFields(fields)
setFieldGroups([])        ← reset
setDataSource(null)       ← reset
setColumnMapping({})      ← reset
setGeneratedFiles([])     ← reset
setCompletedSteps([])     ← reset
```

When data source changes (Step 3 `onDataSourceChange`):
```
setDataSource(ds)
setColumnMapping({})      ← reset
setGeneratedFiles([])     ← reset
```

---

## Settings & Configuration

`AppSettings` (`{ geminiApiKey, googleConnected }`) is persisted to `localStorage` under key `pdf_smartfill_settings`. It is loaded once on app start (`loadSettings()`), managed in `App.tsx`, and saved on user action. The Gemini API key can alternatively be pre-seeded via the `VITE_GEMINI_API_KEY` env variable.

---

## PDF Generation Loop (Step 4)

Generation runs sequentially, not in parallel:

```typescript
for (let i = 0; i < dataSource.rows.length; i++) {
  if (abortRef.current) break;         // abort flag (useRef, not useState)
  updated[i] = { ...updated[i], status: 'loading' };
  onGeneratedFilesChange([...updated]); // triggers re-render with loading state
  blob = await fillPdf(...)             // sequential — one at a time
  updated[i] = { ...updated[i], status: 'completed', blob, previewUrl };
  onGeneratedFilesChange([...updated]); // triggers re-render with result
}
```

Abort uses a `useRef<boolean>` (not `useState`) to avoid stale closure issues — the abort flag is checked synchronously each iteration without needing React re-renders to propagate it.

Blob object URLs are created per completed file and cleaned up on component unmount or on reset.

---

## Patterns & Conventions

| Pattern | Location | Notes |
|---|---|---|
| `useMemo` for derived sets | `FieldMappingStep` | `fieldMap` (Map), `assignedFields` (Set), `unassignedFields` — prevents O(n²) re-computation |
| `useCallback` for handlers | `PdfUploadStep`, `DataSourceStep` | `processFile`, `handleFileUpload` — stable refs passed as props |
| Inline sub-components | All step files | `GroupCard`, `ManualGrid`, `ColumnMappingPanel` defined in same file |
| Service client cache | `aiService.ts:7` | Avoids re-instantiating `GoogleGenAI` on every AI call |
| `crypto.randomUUID()` | Group/file ID generation | Browser native, no external dependency |
| Conditional rendering | `App.tsx:148-198` | Steps rendered as `{currentStep === N && <StepComponent />}`, not hidden/show |
| Tailwind brand colors | All components | Custom `brand-*` color scale (defined in `tailwind.config.js`) |
