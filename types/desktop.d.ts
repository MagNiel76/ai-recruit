export {};

declare global {
  interface Window {
    aiRecruitDesktop?: {
      isDesktop: true;
      getStatus: () => Promise<{
        version: string;
        dataRoot: string;
        apiKey: {
          configured: boolean;
          storageAvailable: boolean;
          updatedAt: string | null;
        };
        acl: {
          ok: boolean;
          skipped?: boolean;
          user?: string;
          broadAccess?: boolean;
          error?: string;
        } | null;
      }>;
      setApiKey: (key: string) => Promise<{
        ok: true;
        apiKey: {
          configured: boolean;
          storageAvailable: boolean;
          updatedAt: string | null;
        };
      }>;
      clearApiKey: () => Promise<{
        ok: true;
        apiKey: {
          configured: boolean;
          storageAvailable: boolean;
          updatedAt: string | null;
        };
      }>;
      backupData: () => Promise<{
        ok: boolean;
        canceled?: boolean;
        message?: string;
        path?: string;
      }>;
      restoreData: () => Promise<{
        ok: boolean;
        canceled?: boolean;
        message?: string;
      }>;
      checkForUpdates: () => Promise<{ ok: boolean; message: string }>;
      getVersion: () => Promise<string>;
    };
  }
}
