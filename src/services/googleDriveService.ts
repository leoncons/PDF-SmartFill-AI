import type { DataSource, GoogleSheetInfo } from '../types';

const SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/spreadsheets.readonly';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFn = (...args: any[]) => any;

interface PickerDoc {
  id: string;
  name: string;
  url: string;
}

interface PickerData {
  action: string;
  docs?: PickerDoc[];
}

// Loose typings for the dynamically loaded Google Picker library
interface GooglePickerLib {
  picker: {
    DocsView: new (viewId: string) => {
      setMimeTypes: (types: string) => void;
    };
    PickerBuilder: new () => {
      addView: (view: unknown) => GooglePickerLib['picker']['PickerBuilder'] extends new () => infer T ? T : never;
      setOAuthToken: AnyFn;
      setDeveloperKey: AnyFn;
      setCallback: AnyFn;
      build: () => { setVisible: (v: boolean) => void };
    };
    ViewId: { SPREADSHEETS: string };
  };
}

let tokenClient: { requestAccessToken: (cfg?: object) => void } | null = null;
let accessToken: string | null = null;

// ─── GAPI Loading ─────────────────────────────────────────────────────────────

export async function loadGapi(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window.gapi === 'undefined') {
      reject(new Error('Google API (gapi) is not loaded. Make sure the script tag is in index.html.'));
      return;
    }

    window.gapi.load('client:picker', async () => {
      try {
        await window.gapi!.client.init({
          apiKey: import.meta.env.VITE_GOOGLE_API_KEY,
          discoveryDocs: ['https://sheets.googleapis.com/$discovery/rest?version=v4'],
        });
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });
}

// ─── OAuth Token ──────────────────────────────────────────────────────────────

export async function handleAuthClick(): Promise<void> {
  return new Promise((resolve, reject) => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      reject(new Error('Google Client ID is not configured.'));
      return;
    }

    if (!window.google?.accounts?.oauth2) {
      reject(new Error('Google Identity Services not loaded.'));
      return;
    }

    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: (tokenResponse: { access_token?: string; error?: string }) => {
        if (tokenResponse.error) {
          reject(new Error(`OAuth error: ${tokenResponse.error}`));
          return;
        }
        accessToken = tokenResponse.access_token ?? null;
        resolve();
      },
    });

    tokenClient!.requestAccessToken({ prompt: 'consent' });
  });
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function revokeToken(): void {
  if (accessToken && window.google?.accounts?.oauth2) {
    (window.google.accounts.oauth2 as unknown as {
      revoke: (token: string, done: () => void) => void;
    }).revoke(accessToken, () => {
      accessToken = null;
      tokenClient = null;
    });
  }
}

// ─── Google Drive Picker ──────────────────────────────────────────────────────

export async function openDrivePicker(): Promise<GoogleSheetInfo> {
  const apiKey = import.meta.env.VITE_GOOGLE_API_KEY;
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  if (!apiKey || !clientId) {
    throw new Error('Google API Key or Client ID not configured.');
  }

  if (!accessToken) {
    await handleAuthClick();
  }

  if (!window.gapi) {
    throw new Error('Google API Client not loaded.');
  }

  await loadGapi();

  return new Promise((resolve, reject) => {
    window.gapi!.load('picker', () => {
      const gp = (window as unknown as { google: GooglePickerLib }).google;
      if (!gp?.picker) {
        reject(new Error('Google Picker library not available.'));
        return;
      }

      const sheetsView = new gp.picker.DocsView(gp.picker.ViewId.SPREADSHEETS);
      sheetsView.setMimeTypes('application/vnd.google-apps.spreadsheet');

      // Use a fluent builder via unknown cast since methods chain differently
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pickerBuilder = new (gp.picker.PickerBuilder as any)();
      pickerBuilder
        .addView(sheetsView)
        .setOAuthToken(accessToken)
        .setDeveloperKey(apiKey)
        .setCallback((data: PickerData) => {
          if (data.action === 'picked' && data.docs?.[0]) {
            const doc = data.docs[0];
            resolve({ id: doc.id, name: doc.name, url: doc.url });
          } else if (data.action === 'cancel') {
            reject(new Error('Picker cancelled.'));
          }
        });

      const picker = pickerBuilder.build();
      picker.setVisible(true);
    });
  });
}

// ─── Fetch Sheet Data ─────────────────────────────────────────────────────────

export async function fetchSheetData(sheetId: string, sheetName = 'Sheet1'): Promise<DataSource> {
  if (!accessToken) {
    throw new Error('Not authenticated with Google. Please connect your Google account first.');
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(sheetName)}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (response.status === 401) {
    accessToken = null;
    throw new Error('Google token expired. Please reconnect your Google account.');
  }
  if (response.status === 403) {
    throw new Error('Permission denied. Make sure the sheet is accessible to your account.');
  }
  if (response.status === 400) {
    throw new Error('Invalid sheet ID or range. Please check the spreadsheet and try again.');
  }
  if (!response.ok) {
    throw new Error(`Failed to fetch sheet data: ${response.statusText}`);
  }

  const data = await response.json() as { values?: string[][] };
  const values = data.values ?? [];

  if (values.length === 0) {
    return { type: 'google_sheets', columns: [], rows: [], sheetName, sheetId };
  }

  const columns = values[0].map((col) => col?.trim() || '(empty)');
  const rows = values.slice(1).map((row) => {
    const dataRow: Record<string, string> = {};
    columns.forEach((col, i) => {
      dataRow[col] = row[i] ?? '';
    });
    return dataRow;
  });

  return { type: 'google_sheets', columns, rows, sheetName, sheetId };
}
