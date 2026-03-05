# PDF SmartFill AI — Project Overview

## Purpose

PDF SmartFill AI is a browser-based tool that automates bulk PDF form filling. Users upload a fillable PDF template, map its form fields to data columns using AI assistance, import a data source (CSV, Excel, Google Sheets, or manual entry), and generate one filled PDF per data row. All processing happens client-side — no backend server.

---

## Technology Stack

| Layer | Technology | Version |
|---|---|---|
| UI Framework | React | 18.3.1 |
| Language | TypeScript | 5.5.3 |
| Build Tool | Vite | 5.4.1 |
| Styling | Tailwind CSS | 3.4.10 |
| Icons | lucide-react | 0.441.0 |
| PDF Read/Write | pdf-lib | 1.17.1 |
| AI (field mapping) | @google/genai (Gemini 2.0 Flash) | 0.7.0 |
| CSV Parsing | papaparse | 5.4.1 |
| Excel Parsing | xlsx | 0.18.5 |
| ZIP Generation | jszip | 3.10.1 |

**Dev dependencies:** ESLint + TypeScript ESLint, `@vitejs/plugin-react`, postcss/autoprefixer.

---

## Project Structure

```
PDF-SmartFill-AI/
├── index.html                        # App shell, Google API/GIS script tags
├── src/
│   ├── main.tsx                      # React root mount
│   ├── App.tsx                       # Root component — all wizard state lives here
│   ├── index.css                     # Tailwind directives + brand color CSS vars
│   ├── vite-env.d.ts                 # Vite env type declarations
│   ├── types/
│   │   └── index.ts                  # All shared TypeScript interfaces/types
│   ├── constants/
│   │   └── fieldTypes.ts             # Tailwind color classes for each PDF field type
│   ├── services/
│   │   ├── aiService.ts              # Gemini AI: field group + column mapping suggestions
│   │   ├── pdfService.ts             # pdf-lib: field extraction + PDF filling
│   │   ├── authService.ts            # Mock auth + Google Sign-In (JWT decode)
│   │   └── googleDriveService.ts     # Google Drive Picker + Sheets API fetch
│   └── components/
│       ├── layout/
│       │   ├── Header.tsx            # App title bar + user menu
│       │   ├── Stepper.tsx           # 4-step progress indicator
│       │   └── UserMenu.tsx          # Auth state UI (avatar menu / sign-in button)
│       ├── auth/
│       │   └── AuthModal.tsx         # Sign-up / sign-in modal
│       ├── settings/
│       │   └── SettingsView.tsx      # Gemini API key + Google OAuth connection
│       └── steps/
│           ├── PdfUploadStep.tsx     # Step 1: drag-and-drop PDF upload, field list
│           ├── FieldMappingStep.tsx  # Step 2: field group management + AI auto-map
│           ├── DataSourceStep.tsx    # Step 3: CSV/Excel/Sheets/Manual import + column mapping
│           └── ResultsStep.tsx       # Step 4: generation progress, preview, download
```

---

## Environment Variables

| Variable | Purpose |
|---|---|
| `VITE_GEMINI_API_KEY` | Default Gemini API key (overridable in Settings UI) |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth2 client ID for sign-in and Drive access |
| `VITE_GOOGLE_API_KEY` | Google API key for Drive Picker and Sheets API |

All three can also be entered at runtime via the Settings modal and are persisted to `localStorage` under the key `pdf_smartfill_settings`.

---

## Wizard Workflow (4 Steps)

```
Step 1: Upload PDF
  └─► User drops a fillable .pdf
  └─► pdfService.getPdfFields() extracts PdfField[]

Step 2: Map Fields
  └─► AI (Gemini) suggests FieldGroup[] groupings  ← optional, requires API key
  └─► User can add/edit/delete groups manually
  └─► Each FieldGroup = one logical "data column"

Step 3: Data Source
  └─► Import via CSV, Excel (.xlsx/.xls), Google Sheets, or manual grid
  └─► AI suggests ColumnMapping (fieldGroupId → data column name)  ← optional
  └─► User confirms or adjusts mapping

Step 4: Generate
  └─► Sequential per-row: pdfService.fillPdf(template, row, groups, mapping)
  └─► Live progress bar, per-file status
  └─► Preview via iframe, single download, or bulk ZIP
```

Step navigation is gated: each step has a `canAdvanceFrom()` validation check enforced in `App.tsx`.
