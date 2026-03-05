/// <reference types="vite/client" />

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

export {};
