const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('updates', {
  state: () => ipcRenderer.invoke('update:state'),
  install: () => ipcRenderer.invoke('update:install'),
  onChange: tell => ipcRenderer.on('update', (event, state) => tell(state)),
});

contextBridge.exposeInMainWorld('guides', {
  read: url => ipcRenderer.invoke('guide:read', url),
  check: url => ipcRenderer.invoke('guide:check', url),
  take: () => ipcRenderer.invoke('guide:take'),
  close: () => ipcRenderer.invoke('guide:close'),
  onClosed: tell => ipcRenderer.on('guide:closed', () => tell()),
});

contextBridge.exposeInMainWorld('explainer', {
  hasKey: () => ipcRenderer.invoke('explain:has-key'),
  setKey: key => ipcRenderer.invoke('explain:set-key', key),
  explain: facts => ipcRenderer.invoke('explain:run', facts),
  stop: () => ipcRenderer.invoke('explain:stop'),
});
