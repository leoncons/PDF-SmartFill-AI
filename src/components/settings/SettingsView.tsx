import { useState, useRef, useEffect } from 'react';
import { X, Key, Chrome, CheckCircle2, AlertCircle, Loader2, ExternalLink, Unlink } from 'lucide-react';
import { handleAuthClick, revokeToken } from '../../services/googleDriveService';
import type { AppSettings } from '../../types';

interface SettingsViewProps {
  settings: AppSettings;
  onSave: (settings: AppSettings) => void;
  onClose: () => void;
}

export default function SettingsView({ settings, onSave, onClose }: SettingsViewProps) {
  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey);
  const [googleConnected, setGoogleConnected] = useState(settings.googleConnected);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const [saved, setSaved] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear the saved-feedback timer if the modal unmounts while it's running
  useEffect(() => () => { if (savedTimerRef.current) clearTimeout(savedTimerRef.current); }, []);

  function handleSave() {
    onSave({ geminiApiKey: geminiKey, googleConnected });
    setSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
  }

  async function connectGoogle() {
    setGoogleError('');
    setGoogleLoading(true);
    try {
      await handleAuthClick();
      setGoogleConnected(true);
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Failed to connect Google account.');
    } finally {
      setGoogleLoading(false);
    }
  }

  function disconnectGoogle() {
    revokeToken();
    setGoogleConnected(false);
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-slate-100 sticky top-0 bg-white rounded-t-2xl">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Settings</h2>
            <p className="text-sm text-slate-500 mt-0.5">Manage API keys and integrations</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Gemini API Key */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center">
                <Key className="w-4 h-4 text-purple-600" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Gemini API Key</h3>
                <p className="text-xs text-slate-500">Required for AI field mapping suggestions</p>
              </div>
            </div>
            <div className="space-y-2">
              <input
                type="password"
                placeholder="AIzaSy..."
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent font-mono"
              />
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-brand-600 hover:underline"
              >
                Get a Gemini API key <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </section>

          {/* Google Integration */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                <Chrome className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Google Integration</h3>
                <p className="text-xs text-slate-500">Required for Google Sheets import</p>
              </div>
            </div>

            {googleConnected ? (
              <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-xl">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                  <span className="text-sm text-green-800 font-medium">Connected to Google</span>
                </div>
                <button
                  onClick={disconnectGoogle}
                  className="flex items-center gap-1.5 text-xs text-red-600 hover:text-red-700 font-medium"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  onClick={connectGoogle}
                  disabled={googleLoading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors text-sm font-medium text-slate-700 disabled:opacity-50"
                >
                  {googleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                  )}
                  Connect Google Account
                </button>
                {googleError && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-100 rounded-xl">
                    <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-red-700">{googleError}</p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Environment Variables Info */}
          <section className="p-4 bg-slate-50 rounded-xl">
            <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">
              Environment Variables
            </h4>
            <p className="text-xs text-slate-500 mb-2">
              You can also configure these via a <code className="bg-slate-200 px-1 rounded">.env</code> file:
            </p>
            <div className="space-y-1 font-mono text-xs text-slate-600">
              <div>VITE_GOOGLE_CLIENT_ID=...</div>
              <div>VITE_GOOGLE_API_KEY=...</div>
              <div>VITE_GEMINI_API_KEY=...</div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 font-medium">
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-5 py-2 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700 transition-colors"
          >
            {saved && <CheckCircle2 className="w-4 h-4" />}
            {saved ? 'Saved!' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
