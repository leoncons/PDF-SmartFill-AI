import type { User } from '../types';

const STORAGE_KEY = 'pdf_smartfill_users';
const SESSION_KEY = 'pdf_smartfill_session';

interface StoredUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  provider: 'mock';
}

function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

function getStoredUsers(): StoredUser[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveStoredUsers(users: StoredUser[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
}

export function getSession(): User | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function persistSession(user: User, remember = true): void {
  const serialized = JSON.stringify(user);
  sessionStorage.setItem(SESSION_KEY, serialized);
  if (remember) localStorage.setItem(SESSION_KEY, serialized);
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}

// ─── Mock Auth ────────────────────────────────────────────────────────────────

export async function mockSignUp(
  email: string,
  password: string,
  name: string
): Promise<User> {
  const users = getStoredUsers();
  if (users.find((u) => u.email === email)) {
    throw new Error('An account with this email already exists.');
  }

  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    email,
    name,
    passwordHash: simpleHash(password),
    provider: 'mock',
  };
  saveStoredUsers([...users, newUser]);

  const user: User = { id: newUser.id, email, name, provider: 'mock' };
  persistSession(user);
  return user;
}

export async function mockSignIn(email: string, password: string): Promise<User> {
  const users = getStoredUsers();
  const stored = users.find((u) => u.email === email);
  if (!stored || stored.passwordHash !== simpleHash(password)) {
    throw new Error('Invalid email or password.');
  }

  const user: User = {
    id: stored.id,
    email: stored.email,
    name: stored.name,
    provider: 'mock',
  };
  persistSession(user);
  return user;
}

// ─── Google Auth ──────────────────────────────────────────────────────────────

export async function googleSignIn(): Promise<User> {
  return new Promise((resolve, reject) => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      reject(new Error('Google Client ID is not configured. Add VITE_GOOGLE_CLIENT_ID to your .env file.'));
      return;
    }

    if (typeof window.google === 'undefined' || !window.google?.accounts?.id) {
      reject(new Error('Google Identity Services not loaded.'));
      return;
    }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (response: { credential: string }) => {
        try {
          // Decode the JWT payload
          const parts = response.credential.split('.');
          const payload = JSON.parse(atob(parts[1]));

          const user: User = {
            id: payload.sub,
            email: payload.email,
            name: payload.name,
            avatar: payload.picture,
            provider: 'google',
          };
          persistSession(user);
          resolve(user);
        } catch {
          reject(new Error('Failed to parse Google credential.'));
        }
      },
    });

    window.google.accounts.id.prompt((notification: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean }) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        reject(new Error('Google sign-in was dismissed.'));
      }
    });
  });
}

export async function signOut(): Promise<void> {
  clearSession();
  if (typeof window.google !== 'undefined' && window.google?.accounts?.id) {
    window.google.accounts.id.disableAutoSelect();
  }
}

// ─── Global type declarations ─────────────────────────────────────────────────

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: object) => void;
          prompt: (callback: (n: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean }) => void) => void;
          disableAutoSelect: () => void;
        };
        oauth2: {
          initTokenClient: (config: object) => {
            requestAccessToken: (config?: object) => void;
          };
        };
      };
    };
    gapi?: {
      load: (lib: string, callback: () => void) => void;
      client: {
        init: (config: object) => Promise<void>;
        sheets: {
          spreadsheets: {
            values: {
              get: (params: object) => Promise<{ result: { values?: string[][] } }>;
            };
          };
        };
      };
    };
  }
}
