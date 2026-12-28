export {};

declare global {
  interface Window {
    stockflowDesktop?: {
      onUpdateStatus: (callback: (payload: { status: string; message: string }) => void) => () => void;
      notifyLoginSuccess: () => void;
      installUpdate: () => void;
    };
  }
}
