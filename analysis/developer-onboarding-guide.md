# PDF SmartFill AI — Developer Onboarding Guide

## Getting Started

### Prerequisites
- Node.js 18+
- npm 9+

### Setup
```bash
git clone <repo>
cd PDF-SmartFill-AI
npm install
```

### Environment Variables
Create a `.env` file in the project root:
```env
VITE_GEMINI_API_KEY=AIzaSy...          # Optional — can be set in Settings UI at runtime
VITE_GOOGLE_CLIENT_ID=...apps.googleusercontent.com   # Required for Google Sign-In / Drive
VITE_GOOGLE_API_KEY=AIzaSy...          # Required for Google Drive Picker + Sheets API
```

All three env vars are optional for basic PDF upload/fill functionality (CSV import + manual entry + PDF generation work without any API keys).

### Run dev server
```bash
npm run dev
```

### Build
```bash
npm run build      # runs tsc then vite build
npm run preview    # serve the built output locally
```

### Lint
```bash
npm run lint
```

---

## Key Concepts

### The 4-Step Wizard
The app is a linear wizard. State for all steps is owned by `App.tsx`. Each step receives its needed data as props and reports back via callback props.

| Step | Component | What it does |
|---|---|---|
| 1 | `PdfUploadStep` | Upload PDF, extract form fields via `pdf-lib` |
| 2 | `FieldMappingStep` | Group PDF fields into logical columns (AI-assisted or manual) |
| 3 | `DataSourceStep` | Import tabular data (CSV/Excel/Google Sheets/manual grid), map columns to field groups |
| 4 | `ResultsStep` | Generate filled PDFs, preview, download |

Navigation between steps is gated by `canAdvanceFrom(step)` in `App.tsx`. Uploading a new PDF resets all downstream state.

### FieldGroup — The Core Abstraction
A `FieldGroup` bridges the gap between PDF field names and data column names:
```typescript
interface FieldGroup {
  id: string;
  label: string;       // "First Name"  ← column name in data
  pdfFields: string[]; // ["first_name", "FirstName", "fname"] ← PDF field names
  aiSuggested?: boolean;
}
```

During PDF fill, the app resolves: `columnMapping[group.id]` → `row[columnName]` → set on each `group.pdfFields[i]`.

### ColumnMapping
```typescript
interface ColumnMapping {
  [fieldGroupId: string]: string; // FieldGroup.id → data column name
}
```

This is the user-configured bridge between the PDF structure and the imported data.

---

## Working with the Services

### Adding AI features
`aiService.ts` wraps `@google/genai`. To add a new AI call:
1. Import `getClient(apiKey)` (internal helper — client is cached by key).
2. Call `client.models.generateContent({ model: 'gemini-2.0-flash', contents: prompt })`.
3. Use `extractJson(response.text)` if your prompt returns JSON.

### Extending PDF support
`pdfService.ts` uses `pdf-lib`. The `getPdfFields` function handles `PDFTextField`, `PDFCheckBox`, `PDFRadioGroup`, and `PDFDropdown`. To support additional field types, add a new `else if (field instanceof PDFXxx)` branch in both `getPdfFields` and the `fillPdf` value-application loop.

### Adding a new data source
1. Add a new value to `DataSourceType` in `src/types/index.ts`.
2. Write a parser function that returns `DataSource`.
3. Add a new tab entry to the `TABS` array in `DataSourceStep.tsx`.
4. Add the corresponding tab content in the tab content section.

---

## Styling

Tailwind CSS with a custom `brand` color scale. Colors are defined in `tailwind.config.js` and referenced throughout as `brand-500`, `brand-600`, `brand-700`, etc. The `index.css` imports Tailwind directives.

Field type badge colors are centralised in `src/constants/fieldTypes.ts` (`FIELD_TYPE_COLORS`).

---

## Auth System

The app ships with two auth modes:
- **Mock auth** (`mockSignUp` / `mockSignIn`) — stores user records in `localStorage`. Uses a weak numeric hash. For demo/development only.
- **Google Sign-In** — uses Google Identity Services. Decodes the returned JWT payload client-side to get user info.

Session is stored in `sessionStorage` (and optionally `localStorage`). Auth state is not required for any core functionality — the user can use the app without signing in.

---

## Common Development Tasks

### Test PDF generation without Google/AI keys
1. Run `npm run dev`
2. Upload any fillable PDF (e.g. IRS Form W-9 or a test PDF with `<input>` fields created in Adobe Acrobat)
3. Use "One field per group" button (Step 2) to skip AI
4. Use "Manual Entry" tab (Step 3) and enter data manually
5. Click "Use this data" then proceed to Step 4 and generate

### Troubleshooting "No form fields detected"
The PDF must have AcroForm fields (created with Acrobat, LibreOffice, or similar). Image-only PDFs or PDFs with non-standard form implementations won't work with `pdf-lib`.

### Troubleshooting Google Sheets import
1. Ensure `VITE_GOOGLE_CLIENT_ID` and `VITE_GOOGLE_API_KEY` are set.
2. The Google script tags in `index.html` must load (`gapi` and `google` globals).
3. The sheet must be named exactly `Sheet1` (first tab) — other sheet names are not currently selectable (see technical recommendations).
4. The first row of the sheet must be column headers.
