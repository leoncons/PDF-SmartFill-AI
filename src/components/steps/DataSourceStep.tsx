import { useState, useRef, useCallback } from 'react';
import {
  Upload, Table, Chrome, Edit3, AlertCircle, Loader2, X,
  CheckCircle2, Plus, Trash2, RefreshCw, ArrowRight, Sparkles
} from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { fetchSheetData, openDrivePicker } from '../../services/googleDriveService';
import { suggestColumnMapping } from '../../services/aiService';
import type { DataSource, DataSourceType, FieldGroup, ColumnMapping, DataRow } from '../../types';

interface DataSourceStepProps {
  fieldGroups: FieldGroup[];
  dataSource: DataSource | null;
  columnMapping: ColumnMapping;
  onDataSourceChange: (ds: DataSource) => void;
  onColumnMappingChange: (mapping: ColumnMapping) => void;
  geminiApiKey: string;
  googleConnected: boolean;
}

// ─── CSV/Excel Import ─────────────────────────────────────────────────────────

function parseCSV(file: File): Promise<DataSource> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = results.data as DataRow[];
        const columns = results.meta.fields ?? [];
        resolve({ type: 'csv', columns, rows });
      },
      error: reject,
    });
  });
}

async function parseExcel(file: File): Promise<DataSource> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json<DataRow>(sheet, { defval: '' });
  const columns = data.length > 0 ? Object.keys(data[0]) : [];
  return { type: 'excel', columns, rows: data, sheetName };
}

// ─── Manual Grid ──────────────────────────────────────────────────────────────

interface ManualGridProps {
  columns: string[];
  rows: DataRow[];
  onColumnsChange: (cols: string[]) => void;
  onRowsChange: (rows: DataRow[]) => void;
}

function ManualGrid({ columns, rows, onColumnsChange, onRowsChange }: ManualGridProps) {
  function addColumn() {
    const name = `Column ${columns.length + 1}`;
    onColumnsChange([...columns, name]);
    onRowsChange(rows.map((r) => ({ ...r, [name]: '' })));
  }

  function removeColumn(col: string) {
    const newCols = columns.filter((c) => c !== col);
    onColumnsChange(newCols);
    onRowsChange(rows.map((r) => { const n = { ...r }; delete n[col]; return n; }));
  }

  function renameColumn(oldName: string, newName: string) {
    if (!newName.trim() || columns.includes(newName)) return;
    const newCols = columns.map((c) => (c === oldName ? newName : c));
    onColumnsChange(newCols);
    onRowsChange(rows.map((r) => {
      const n = { ...r };
      n[newName] = n[oldName];
      delete n[oldName];
      return n;
    }));
  }

  function addRow() {
    const newRow: DataRow = {};
    columns.forEach((c) => (newRow[c] = ''));
    onRowsChange([...rows, newRow]);
  }

  function removeRow(i: number) {
    onRowsChange(rows.filter((_, idx) => idx !== i));
  }

  function updateCell(rowIdx: number, col: string, val: string) {
    const newRows = [...rows];
    newRows[rowIdx] = { ...newRows[rowIdx], [col]: val };
    onRowsChange(newRows);
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50">
              <th className="w-10 px-3 py-2 text-left text-xs text-slate-400 font-medium border-b border-slate-200">#</th>
              {columns.map((col) => (
                <th key={col} className="px-3 py-2 border-b border-slate-200 min-w-32">
                  <div className="flex items-center gap-1">
                    <input
                      defaultValue={col}
                      onBlur={(e) => renameColumn(col, e.target.value)}
                      className="text-xs font-semibold text-slate-700 bg-transparent border-none outline-none w-full min-w-0"
                    />
                    {columns.length > 1 && (
                      <button onClick={() => removeColumn(col)} className="text-slate-300 hover:text-red-400 flex-shrink-0">
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="px-2 py-2 border-b border-slate-200">
                <button onClick={addColumn} className="text-brand-500 hover:text-brand-700">
                  <Plus className="w-4 h-4" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-slate-100 hover:bg-slate-50/50">
                <td className="px-3 py-1.5 text-xs text-slate-400">{i + 1}</td>
                {columns.map((col) => (
                  <td key={col} className="px-1 py-1">
                    <input
                      value={row[col] ?? ''}
                      onChange={(e) => updateCell(i, col, e.target.value)}
                      className="w-full px-2 py-1.5 text-sm text-slate-700 border border-transparent hover:border-slate-200 focus:border-brand-400 rounded-lg focus:outline-none transition-colors bg-transparent"
                    />
                  </td>
                ))}
                <td className="px-2 py-1">
                  <button onClick={() => removeRow(i)} className="text-slate-300 hover:text-red-400">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        onClick={addRow}
        className="flex items-center gap-2 text-sm text-brand-600 hover:text-brand-800 font-medium"
      >
        <Plus className="w-4 h-4" /> Add row
      </button>
    </div>
  );
}

// ─── Column Mapping UI ────────────────────────────────────────────────────────

interface ColumnMappingPanelProps {
  fieldGroups: FieldGroup[];
  dataColumns: string[];
  mapping: ColumnMapping;
  onMappingChange: (m: ColumnMapping) => void;
  geminiApiKey: string;
}

function ColumnMappingPanel({
  fieldGroups, dataColumns, mapping, onMappingChange, geminiApiKey
}: ColumnMappingPanelProps) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  async function runAiMapping() {
    setAiError('');
    setAiLoading(true);
    try {
      const result = await suggestColumnMapping(fieldGroups, dataColumns, geminiApiKey);
      onMappingChange({ ...mapping, ...result });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI mapping failed.');
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200">
        <h3 className="text-sm font-semibold text-slate-800">Map Columns to Field Groups</h3>
        <button
          onClick={runAiMapping}
          disabled={aiLoading || !geminiApiKey}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-medium hover:bg-purple-700 transition-colors disabled:opacity-50"
        >
          {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          AI Suggest
        </button>
      </div>
      {aiError && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-100 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5" />{aiError}
        </div>
      )}
      <div className="p-4 space-y-3">
        {fieldGroups.map((group) => (
          <div key={group.id} className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-700 truncate">{group.label}</p>
              <p className="text-xs text-slate-400">{group.pdfFields.length} PDF fields</p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
            <select
              value={mapping[group.id] ?? ''}
              onChange={(e) => onMappingChange({ ...mapping, [group.id]: e.target.value })}
              className="flex-1 min-w-0 text-sm border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
            >
              <option value="">— Not mapped —</option>
              {dataColumns.map((col) => (
                <option key={col} value={col}>{col}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

type TabType = DataSourceType;

const TABS: { id: TabType; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'csv', label: 'CSV / Excel', icon: Upload },
  { id: 'google_sheets', label: 'Google Sheets', icon: Chrome },
  { id: 'manual', label: 'Manual Entry', icon: Edit3 },
];

export default function DataSourceStep({
  fieldGroups,
  dataSource,
  columnMapping,
  onDataSourceChange,
  onColumnMappingChange,
  geminiApiKey,
  googleConnected,
}: DataSourceStepProps) {
  const [activeTab, setActiveTab] = useState<TabType>('csv');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Manual grid state
  const [manualColumns, setManualColumns] = useState(['Name', 'Email', 'Date']);
  const [manualRows, setManualRows] = useState<DataRow[]>([{ Name: '', Email: '', Date: '' }]);

  const handleFileUpload = useCallback(async (file: File) => {
    setError('');
    setLoading(true);
    try {
      let ds: DataSource;
      if (file.name.endsWith('.csv')) {
        ds = await parseCSV(file);
      } else {
        ds = await parseExcel(file);
      }
      onDataSourceChange(ds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse file.');
    } finally {
      setLoading(false);
    }
  }, [onDataSourceChange]);

  async function handleGoogleSheets() {
    setError('');
    setLoading(true);
    try {
      const sheet = await openDrivePicker();
      const ds = await fetchSheetData(sheet.id, 'Sheet1');
      onDataSourceChange(ds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import Google Sheet.');
    } finally {
      setLoading(false);
    }
  }

  function commitManualData() {
    onDataSourceChange({
      type: 'manual',
      columns: manualColumns,
      rows: manualRows.filter((r) => Object.values(r).some((v) => v.trim() !== '')),
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Import your data</h2>
        <p className="text-slate-500 mt-1">
          Choose a data source. Each row will generate one filled PDF.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === tab.id
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div>
        {/* CSV / Excel */}
        {activeTab === 'csv' && (
          <div className="space-y-4">
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFileUpload(f); }}
              className="border-2 border-dashed border-slate-300 rounded-xl p-10 text-center cursor-pointer hover:border-brand-400 hover:bg-slate-50 transition-all"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }}
                className="hidden"
              />
              {loading ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="w-8 h-8 text-brand-500 animate-spin" />
                  <p className="text-sm text-slate-500">Parsing file…</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
                    <Table className="w-6 h-6 text-slate-400" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-700">Drop CSV or Excel file here</p>
                    <p className="text-sm text-slate-400 mt-1">Supports .csv, .xlsx, .xls</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Google Sheets */}
        {activeTab === 'google_sheets' && (
          <div className="space-y-4">
            <div className="p-6 border border-slate-200 rounded-xl text-center">
              <div className="w-14 h-14 bg-green-100 rounded-xl flex items-center justify-center mx-auto mb-3">
                <Chrome className="w-7 h-7 text-green-600" />
              </div>
              {!googleConnected ? (
                <div className="space-y-3">
                  <p className="text-slate-600 font-medium">Connect your Google account first</p>
                  <p className="text-sm text-slate-400">
                    Go to <strong>Settings</strong> to connect your Google account and enable Sheets import.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-slate-600 font-medium">Select a Google Spreadsheet</p>
                  <p className="text-sm text-slate-400">A file picker will open to select your sheet</p>
                  <button
                    onClick={handleGoogleSheets}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition-colors disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Chrome className="w-4 h-4" />}
                    {loading ? 'Loading…' : 'Open Google Drive Picker'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Manual Entry */}
        {activeTab === 'manual' && (
          <div className="space-y-4">
            <ManualGrid
              columns={manualColumns}
              rows={manualRows}
              onColumnsChange={setManualColumns}
              onRowsChange={setManualRows}
            />
            <button
              onClick={commitManualData}
              className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Use this data
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
          <button onClick={() => setError('')} className="ml-auto text-red-400"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Loaded data preview */}
      {dataSource && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-xl">
            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-green-800">
                Data loaded: {dataSource.rows.length} rows × {dataSource.columns.length} columns
              </p>
              {dataSource.sheetName && (
                <p className="text-xs text-green-600">Sheet: {dataSource.sheetName}</p>
              )}
            </div>
            {dataSource.type === 'google_sheets' && dataSource.sheetId && (
              <button
                onClick={handleGoogleSheets}
                disabled={loading}
                className="text-green-600 hover:text-green-800 disabled:opacity-40"
                title="Re-fetch from Google Sheets"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          {/* Preview table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {dataSource.columns.map((col) => (
                    <th key={col} className="px-3 py-2 text-left text-xs font-semibold text-slate-600 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dataSource.rows.slice(0, 5).map((row, i) => (
                  <tr key={i} className="border-b border-slate-100 hover:bg-slate-50/50">
                    {dataSource.columns.map((col) => (
                      <td key={col} className="px-3 py-2 text-slate-700 text-xs max-w-32 truncate">
                        {row[col] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {dataSource.rows.length > 5 && (
              <div className="px-3 py-2 text-xs text-slate-400 text-center border-t border-slate-100">
                + {dataSource.rows.length - 5} more rows
              </div>
            )}
          </div>

          {/* Column mapping */}
          {fieldGroups.length > 0 && (
            <ColumnMappingPanel
              fieldGroups={fieldGroups}
              dataColumns={dataSource.columns}
              mapping={columnMapping}
              onMappingChange={onColumnMappingChange}
              geminiApiKey={geminiApiKey}
            />
          )}
        </div>
      )}
    </div>
  );
}
