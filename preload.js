const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lavachicken', {
  versions: () => ipcRenderer.invoke('versions'),
  start: (opts) => ipcRenderer.invoke('start', opts),
  command: (text) => ipcRenderer.invoke('command', text),
  folder: () => ipcRenderer.invoke('folder'),
  onLog: (fn) => ipcRenderer.on('log', (_e, t) => fn(t)),
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
});
