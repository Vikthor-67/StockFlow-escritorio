export {};

declare global {
  interface Window {
    stockflowDesktop?: {
      onUpdateStatus: (callback: (payload: { status: string; message: string; percent?: number }) => void) => () => void;
      getUpdateStatus: () => Promise<{ status: string; message: string; percent?: number }>;
      notifyLoginSuccess: () => void;
      checkForUpdates: () => void;
      downloadUpdate: () => void;
    };
  }
}
