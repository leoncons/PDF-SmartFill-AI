// ─── Auth ────────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  provider: 'mock' | 'google';
}

export interface AuthState {
  user: User | null;
  isLoading: boolean;
}

// ─── PDF ─────────────────────────────────────────────────────────────────────

export type PdfFieldType = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'unknown';

export interface PdfField {
  name: string;
  type: PdfFieldType;
  value?: string | boolean;
  options?: string[]; // for dropdowns/radios
  required?: boolean;
}

// ─── Field Mapping ────────────────────────────────────────────────────────────

export interface FieldGroup {
  id: string;
  label: string;          // Column name in the data source
  pdfFields: string[];    // Names of PDF fields that belong to this group
  aiSuggested?: boolean;
}

// ─── Data Source ─────────────────────────────────────────────────────────────

export type DataSourceType = 'csv' | 'excel' | 'google_sheets' | 'manual';

export interface DataRow {
  [column: string]: string;
}

export interface DataSource {
  type: DataSourceType;
  columns: string[];
  rows: DataRow[];
  sheetName?: string;
  sheetId?: string;
}

// ─── Column Mapping ──────────────────────────────────────────────────────────

export interface ColumnMapping {
  [fieldGroupId: string]: string; // fieldGroupId -> data column name
}

// ─── Generation ──────────────────────────────────────────────────────────────

export type GenerationStatus = 'pending' | 'loading' | 'completed' | 'error';

export interface GeneratedFile {
  id: string;
  rowIndex: number;
  fileName: string;
  status: GenerationStatus;
  blob?: Blob;
  error?: string;
  previewUrl?: string;
}

// ─── App State ───────────────────────────────────────────────────────────────

export type AppStep = 1 | 2 | 3 | 4;

export interface AppState {
  currentStep: AppStep;
  pdfFile: File | null;
  pdfFields: PdfField[];
  fieldGroups: FieldGroup[];
  dataSource: DataSource | null;
  columnMapping: ColumnMapping;
  generatedFiles: GeneratedFile[];
}

// ─── Settings ────────────────────────────────────────────────────────────────

export interface AppSettings {
  geminiApiKey: string;
  googleConnected: boolean;
}

// ─── Google Sheets ───────────────────────────────────────────────────────────

export interface GoogleSheetInfo {
  id: string;
  name: string;
  url: string;
}
