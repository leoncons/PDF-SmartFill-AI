import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play, Download, Eye, CheckCircle2, AlertCircle, Clock, Loader2,
  X, Archive, RotateCcw, FileText, ExternalLink
} from 'lucide-react';
import JSZip from 'jszip';
import { fillPdf } from '../../services/pdfService';
import type { GeneratedFile, GenerationStatus, DataSource, FieldGroup, ColumnMapping } from '../../types';

interface ResultsStepProps {
  pdfFile: File;
  dataSource: DataSource;
  fieldGroups: FieldGroup[];
  columnMapping: ColumnMapping;
  generatedFiles: GeneratedFile[];
  onGeneratedFilesChange: (files: GeneratedFile[]) => void;
}

const STATUS_CONFIG: Record<GenerationStatus, { label: string; color: string; icon: React.FC<{ className?: string }> }> = {
  pending: { label: 'Pending', color: 'text-slate-500', icon: Clock },
  loading: { label: 'Generating…', color: 'text-brand-600', icon: Loader2 },
  completed: { label: 'Completed', color: 'text-green-600', icon: CheckCircle2 },
  error: { label: 'Error', color: 'text-red-500', icon: AlertCircle },
};

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-z0-9._-]/gi, '_').substring(0, 60) || 'output';
}

function buildFilename(row: Record<string, string>, index: number): string {
  const nameFields = ['name', 'fullname', 'full_name', 'firstname', 'first_name', 'customer', 'applicant'];
  for (const key of Object.keys(row)) {
    if (nameFields.includes(key.toLowerCase()) && row[key]) {
      return sanitizeFilename(row[key]) + `_${index + 1}.pdf`;
    }
  }
  return `filled_form_${index + 1}.pdf`;
}

function makeInitialFiles(rows: DataSource['rows']): GeneratedFile[] {
  return rows.map((row, i) => ({
    id: crypto.randomUUID(),
    rowIndex: i,
    fileName: buildFilename(row, i),
    status: 'pending' as GenerationStatus,
  }));
}

export default function ResultsStep({
  pdfFile,
  dataSource,
  fieldGroups,
  columnMapping,
  generatedFiles,
  onGeneratedFilesChange,
}: ResultsStepProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewFile, setPreviewFile] = useState<GeneratedFile | null>(null);
  const [zipping, setZipping] = useState(false);
  const abortRef = useRef(false);

  // Initialize pending file list when the data source rows change
  useEffect(() => {
    if (generatedFiles.length === 0) {
      onGeneratedFilesChange(makeInitialFiles(dataSource.rows));
    }
  }, [dataSource.rows]); // eslint-disable-line react-hooks/exhaustive-deps

  // Revoke all blob object URLs when the component unmounts to prevent memory leaks
  useEffect(() => {
    return () => {
      for (const f of generatedFiles) {
        if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function startGeneration() {
    abortRef.current = false;
    setIsGenerating(true);

    const files = makeInitialFiles(dataSource.rows);
    onGeneratedFilesChange(files);

    const updated = [...files];

    for (let i = 0; i < dataSource.rows.length; i++) {
      if (abortRef.current) break;

      updated[i] = { ...updated[i], status: 'loading' };
      onGeneratedFilesChange([...updated]);

      try {
        const blob = await fillPdf(pdfFile, dataSource.rows[i], fieldGroups, columnMapping);
        const previewUrl = URL.createObjectURL(blob);
        updated[i] = { ...updated[i], status: 'completed', blob, previewUrl };
      } catch (err) {
        updated[i] = {
          ...updated[i],
          status: 'error',
          error: err instanceof Error ? err.message : 'Generation failed',
        };
      }

      onGeneratedFilesChange([...updated]);
    }

    setIsGenerating(false);
  }

  function stopGeneration() {
    abortRef.current = true;
    setIsGenerating(false);
  }

  function resetGeneration() {
    stopGeneration();
    // Revoke existing preview URLs before resetting
    for (const f of generatedFiles) {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    }
    onGeneratedFilesChange(makeInitialFiles(dataSource.rows));
    setPreviewFile(null);
  }

  async function downloadAll() {
    const completed = generatedFiles.filter((f) => f.status === 'completed' && f.blob);
    if (completed.length === 0) return;

    setZipping(true);
    try {
      const zip = new JSZip();
      for (const file of completed) {
        zip.file(file.fileName, file.blob!);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pdf_smartfill_${Date.now()}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  }

  function downloadSingle(file: GeneratedFile) {
    if (!file.blob) return;
    const url = URL.createObjectURL(file.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  const { completedCount, errorCount, pendingCount, totalCount } = useMemo(() => ({
    completedCount: generatedFiles.filter((f) => f.status === 'completed').length,
    errorCount: generatedFiles.filter((f) => f.status === 'error').length,
    pendingCount: generatedFiles.filter((f) => f.status === 'pending').length,
    totalCount: generatedFiles.length,
  }), [generatedFiles]);

  const progress = totalCount > 0 ? ((completedCount + errorCount) / totalCount) * 100 : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Generate filled PDFs</h2>
        <p className="text-slate-500 mt-1">
          {totalCount} PDF{totalCount !== 1 ? 's' : ''} will be generated from your {totalCount} data rows.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        {!isGenerating && pendingCount === totalCount && (
          <button
            onClick={startGeneration}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 text-white rounded-xl text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Play className="w-4 h-4" />
            Generate All PDFs
          </button>
        )}

        {isGenerating && (
          <button
            onClick={stopGeneration}
            className="flex items-center gap-2 px-5 py-2.5 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 transition-colors"
          >
            <X className="w-4 h-4" />
            Stop
          </button>
        )}

        {!isGenerating && completedCount > 0 && (
          <>
            <button
              onClick={downloadAll}
              disabled={zipping}
              className="flex items-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition-colors disabled:opacity-60"
            >
              {zipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
              {zipping ? 'Zipping…' : `Download All (${completedCount})`}
            </button>

            <button
              onClick={resetGeneration}
              className="flex items-center gap-2 px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Regenerate
            </button>
          </>
        )}
      </div>

      {/* Progress */}
      {(isGenerating || completedCount > 0 || errorCount > 0) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600 font-medium">
              {completedCount + errorCount} / {totalCount} processed
            </span>
            <div className="flex items-center gap-3">
              {completedCount > 0 && (
                <span className="text-green-600 font-medium">{completedCount} done</span>
              )}
              {errorCount > 0 && (
                <span className="text-red-500 font-medium">{errorCount} failed</span>
              )}
            </div>
          </div>
          <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-brand-500 transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* File list */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-700">Generated Files</h3>
        </div>
        <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
          {generatedFiles.map((file) => {
            const config = STATUS_CONFIG[file.status];
            const StatusIcon = config.icon;
            return (
              <div key={file.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <FileText className="w-4 h-4 text-slate-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{file.fileName}</p>
                  <p className="text-xs text-slate-400">Row {file.rowIndex + 1}</p>
                </div>
                <div className={`flex items-center gap-1.5 text-xs font-medium ${config.color} flex-shrink-0`}>
                  <StatusIcon className={`w-4 h-4 ${file.status === 'loading' ? 'animate-spin' : ''}`} />
                  {file.error ? (
                    <span title={file.error} className="cursor-help">{config.label}</span>
                  ) : (
                    config.label
                  )}
                </div>
                {file.status === 'completed' && (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => setPreviewFile(file)}
                      className="p-1.5 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
                      title="Preview"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => downloadSingle(file)}
                      className="p-1.5 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                )}
                {file.status === 'error' && file.error && (
                  <span className="text-xs text-red-500 max-w-32 truncate" title={file.error}>
                    {file.error}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* PDF Preview Modal */}
      {previewFile && previewFile.previewUrl && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-500" />
                <h3 className="font-semibold text-slate-800 truncate">{previewFile.fileName}</h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewFile.previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in new tab
                </a>
                <button
                  onClick={() => downloadSingle(previewFile)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  onClick={() => setPreviewFile(null)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-hidden rounded-b-2xl">
              <iframe
                src={previewFile.previewUrl}
                className="w-full h-full"
                title={previewFile.fileName}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
