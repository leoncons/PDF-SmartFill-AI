import { useState, useEffect } from 'react';
import Header from './components/layout/Header';
import Stepper from './components/layout/Stepper';
import AuthModal from './components/auth/AuthModal';
import SettingsView from './components/settings/SettingsView';
import PdfUploadStep from './components/steps/PdfUploadStep';
import FieldMappingStep from './components/steps/FieldMappingStep';
import DataSourceStep from './components/steps/DataSourceStep';
import ResultsStep from './components/steps/ResultsStep';
import { getSession, clearSession } from './services/authService';
import type {
  User, AppStep, PdfField, FieldGroup, DataSource,
  ColumnMapping, GeneratedFile, AppSettings
} from './types';
import { ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';

const SETTINGS_KEY = 'pdf_smartfill_settings';

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return {
    geminiApiKey: import.meta.env.VITE_GEMINI_API_KEY ?? '',
    googleConnected: false,
  };
}

function saveSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

const STEP_LABELS: Record<AppStep, string> = {
  1: 'Upload PDF',
  2: 'Map Fields',
  3: 'Data Source',
  4: 'Generate',
};

export default function App() {
  const [user, setUser] = useState<User | null>(getSession);
  const [showAuth, setShowAuth] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  // Wizard state
  const [currentStep, setCurrentStep] = useState<AppStep>(1);
  const [completedSteps, setCompletedSteps] = useState<AppStep[]>([]);

  // Step 1
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfFields, setPdfFields] = useState<PdfField[]>([]);

  // Step 2
  const [fieldGroups, setFieldGroups] = useState<FieldGroup[]>([]);

  // Step 3
  const [dataSource, setDataSource] = useState<DataSource | null>(null);
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({});

  // Step 4
  const [generatedFiles, setGeneratedFiles] = useState<GeneratedFile[]>([]);

  function handleSettingsSave(newSettings: AppSettings) {
    setSettings(newSettings);
    saveSettings(newSettings);
  }

  function handleSignOut() {
    clearSession();
    setUser(null);
  }

  // ─── Validation ────────────────────────────────────────────────────────────

  function canAdvanceFrom(step: AppStep): boolean {
    switch (step) {
      case 1: return pdfFile !== null && pdfFields.length > 0;
      case 2: return fieldGroups.length > 0;
      case 3: return dataSource !== null && dataSource.rows.length > 0;
      case 4: return true;
    }
  }

  function getStepError(step: AppStep): string {
    switch (step) {
      case 1:
        if (!pdfFile) return 'Please upload a PDF file to continue.';
        if (pdfFields.length === 0) return 'No form fields detected in this PDF.';
        return '';
      case 2:
        if (fieldGroups.length === 0) return 'Please create at least one field group.';
        return '';
      case 3:
        if (!dataSource) return 'Please import data to continue.';
        if (dataSource.rows.length === 0) return 'The data source is empty. Please add at least one row.';
        return '';
      case 4: return '';
    }
  }

  function advance() {
    if (!canAdvanceFrom(currentStep)) return;
    if (!completedSteps.includes(currentStep)) {
      setCompletedSteps((prev) => [...prev, currentStep]);
    }
    setCurrentStep((s) => Math.min(4, s + 1) as AppStep);
  }

  function goBack() {
    setCurrentStep((s) => Math.max(1, s - 1) as AppStep);
  }

  function goToStep(step: AppStep) {
    if (completedSteps.includes(step) || step === currentStep) {
      setCurrentStep(step);
    }
  }

  const stepError = getStepError(currentStep);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <Header
        user={user}
        onSignIn={() => setShowAuth(true)}
        onSignOut={handleSignOut}
        onSettings={() => setShowSettings(true)}
      />

      {/* Main content */}
      <main className="flex-1 flex flex-col">
        {/* Stepper */}
        <div className="bg-white border-b border-slate-200 px-4 py-6">
          <div className="max-w-3xl mx-auto">
            <Stepper
              currentStep={currentStep}
              completedSteps={completedSteps}
              onStepClick={goToStep}
            />
          </div>
        </div>

        {/* Step content */}
        <div className="flex-1 max-w-3xl w-full mx-auto px-4 py-8">
          {currentStep === 1 && (
            <PdfUploadStep
              pdfFile={pdfFile}
              pdfFields={pdfFields}
              onPdfLoaded={(file, fields) => {
                setPdfFile(file);
                setPdfFields(fields);
                setFieldGroups([]);
                setDataSource(null);
                setColumnMapping({});
                setGeneratedFiles([]);
                setCompletedSteps([]);
              }}
            />
          )}

          {currentStep === 2 && (
            <FieldMappingStep
              pdfFields={pdfFields}
              fieldGroups={fieldGroups}
              onGroupsChange={setFieldGroups}
              geminiApiKey={settings.geminiApiKey}
            />
          )}

          {currentStep === 3 && (
            <DataSourceStep
              fieldGroups={fieldGroups}
              dataSource={dataSource}
              columnMapping={columnMapping}
              onDataSourceChange={(ds) => {
                setDataSource(ds);
                setColumnMapping({});
                setGeneratedFiles([]);
              }}
              onColumnMappingChange={setColumnMapping}
              geminiApiKey={settings.geminiApiKey}
              googleConnected={settings.googleConnected}
            />
          )}

          {currentStep === 4 && pdfFile && dataSource && (
            <ResultsStep
              pdfFile={pdfFile}
              dataSource={dataSource}
              fieldGroups={fieldGroups}
              columnMapping={columnMapping}
              generatedFiles={generatedFiles}
              onGeneratedFilesChange={setGeneratedFiles}
            />
          )}
        </div>
      </main>

      {/* Sticky footer nav */}
      <footer className="sticky bottom-0 z-30 bg-white border-t border-slate-200 shadow-sm">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          {/* Step label */}
          <div className="text-sm text-slate-500 hidden sm:block">
            Step {currentStep} of 4 — <span className="font-medium text-slate-700">{STEP_LABELS[currentStep]}</span>
          </div>

          {/* Error hint */}
          {stepError && currentStep < 4 && (
            <div className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg flex-1 sm:flex-none">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span className="line-clamp-1">{stepError}</span>
            </div>
          )}

          <div className="flex items-center gap-3 ml-auto">
            {currentStep > 1 && (
              <button
                onClick={goBack}
                className="flex items-center gap-2 px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
            )}

            {currentStep < 4 && (
              <button
                onClick={advance}
                disabled={!canAdvanceFrom(currentStep)}
                className="flex items-center gap-2 px-5 py-2 bg-brand-600 text-white rounded-xl text-sm font-semibold hover:bg-brand-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Modals */}
      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onSuccess={(u) => { setUser(u); setShowAuth(false); }}
        />
      )}

      {showSettings && (
        <SettingsView
          settings={settings}
          onSave={handleSettingsSave}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
