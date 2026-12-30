const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aiRecruitDesktop", {
  isDesktop: true,
  getStatus: () => ipcRenderer.invoke("desktop:get-status"),
  setApiKey: (key) => ipcRenderer.invoke("desktop:set-api-key", key),
  clearApiKey: () => ipcRenderer.invoke("desktop:clear-api-key"),
  backupData: () => ipcRenderer.invoke("desktop:backup-data"),
  restoreData: () => ipcRenderer.invoke("desktop:restore-data"),
  checkForUpdates: () => ipcRenderer.invoke("desktop:check-updates"),
  getVersion: () => ipcRenderer.invoke("desktop:get-version"),
});
