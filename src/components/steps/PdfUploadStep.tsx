import { useState, useRef, useCallback } from 'react';
import { Upload, FileText, X, AlertCircle, Loader2, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { getPdfFields } from '../../services/pdfService';
import type { PdfField } from '../../types';

interface PdfUploadStepProps {
  pdfFile: File | null;
  pdfFields: PdfField[];
  onPdfLoaded: (file: File, fields: PdfField[]) => void;
}

const FIELD_TYPE_COLORS: Record<string, string> = {
  text: 'bg-blue-100 text-blue-700',
  checkbox: 'bg-green-100 text-green-700',
  radio: 'bg-purple-100 text-purple-700',
  dropdown: 'bg-orange-100 text-orange-700',
  unknown: 'bg-slate-100 text-slate-600',
};

export default function PdfUploadStep({ pdfFile, pdfFields, onPdfLoaded }: PdfUploadStepProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showAllFields, setShowAllFields] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (file: File) => {
    if (!file.name.endsWith('.pdf')) {
      setError('Please upload a valid PDF file.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const fields = await getPdfFields(file);
      if (fields.length === 0) {
        setError('No fillable form fields found in this PDF. Please upload a PDF with fillable form fields.');
        return;
      }
      onPdfLoaded(file, fields);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse PDF. Please try another file.');
    } finally {
      setLoading(false);
    }
  }, [onPdfLoaded]);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  }

  const visibleFields = showAllFields ? pdfFields : pdfFields.slice(0, 8);
  const fieldTypeCount = pdfFields.reduce((acc, f) => {
    acc[f.type] = (acc[f.type] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Upload your PDF template</h2>
        <p className="text-slate-500 mt-1">Upload a fillable PDF form. We'll extract all form fields automatically.</p>
      </div>

      {/* Drop Zone */}
      {!pdfFile ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`
            relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer
            transition-all duration-200 group
            ${isDragging
              ? 'border-brand-500 bg-brand-50 scale-[1.01]'
              : 'border-slate-300 hover:border-brand-400 hover:bg-slate-50'
            }
          `}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            onChange={handleFileChange}
            className="hidden"
          />

          {loading ? (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-12 h-12 text-brand-500 animate-spin" />
              <p className="text-slate-600 font-medium">Analyzing PDF fields...</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-colors
                ${isDragging ? 'bg-brand-100' : 'bg-slate-100 group-hover:bg-brand-100'}`}>
                <Upload className={`w-8 h-8 transition-colors
                  ${isDragging ? 'text-brand-600' : 'text-slate-400 group-hover:text-brand-500'}`} />
              </div>
              <div>
                <p className="text-lg font-semibold text-slate-700">
                  {isDragging ? 'Drop your PDF here' : 'Drag & drop your PDF'}
                </p>
                <p className="text-sm text-slate-400 mt-1">or click to browse files</p>
              </div>
              <div className="flex items-center gap-2 px-4 py-2 bg-slate-100 rounded-full">
                <FileText className="w-4 h-4 text-slate-400" />
                <span className="text-xs text-slate-500">Supports fillable PDF forms</span>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* File loaded */
        <div className="space-y-4">
          <div className="flex items-center gap-4 p-4 bg-green-50 border border-green-200 rounded-xl">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <FileText className="w-5 h-5 text-green-700" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-green-800 truncate">{pdfFile.name}</p>
              <p className="text-xs text-green-600">
                {(pdfFile.size / 1024).toFixed(1)} KB • {pdfFields.length} form fields detected
              </p>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              <button
                onClick={() => {
                  fileInputRef.current?.click();
                }}
                className="text-xs text-slate-500 hover:text-slate-700 underline"
              >
                Change
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Field type summary */}
          <div className="flex flex-wrap gap-2">
            {Object.entries(fieldTypeCount).map(([type, count]) => (
              <span key={type} className={`px-3 py-1 rounded-full text-xs font-medium ${FIELD_TYPE_COLORS[type]}`}>
                {count} {type}
              </span>
            ))}
          </div>

          {/* Fields list */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-700">
                Detected Form Fields ({pdfFields.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {visibleFields.map((field) => (
                <div key={field.name} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium flex-shrink-0 ${FIELD_TYPE_COLORS[field.type]}`}>
                    {field.type}
                  </span>
                  <span className="text-sm text-slate-700 font-mono truncate">{field.name}</span>
                  {field.options && field.options.length > 0 && (
                    <span className="text-xs text-slate-400 flex-shrink-0">
                      {field.options.length} options
                    </span>
                  )}
                </div>
              ))}
            </div>
            {pdfFields.length > 8 && (
              <button
                onClick={() => setShowAllFields((s) => !s)}
                className="w-full flex items-center justify-center gap-2 py-3 text-sm text-brand-600 hover:bg-slate-50 border-t border-slate-200 transition-colors"
              >
                {showAllFields ? (
                  <><ChevronUp className="w-4 h-4" /> Show less</>
                ) : (
                  <><ChevronDown className="w-4 h-4" /> Show {pdfFields.length - 8} more fields</>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800">Upload failed</p>
            <p className="text-sm text-red-600 mt-0.5">{error}</p>
          </div>
          <button onClick={() => setError('')} className="ml-auto text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
