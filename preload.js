const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electron', {
  versions: process.versions,
  store: {
    load: () => ipcRenderer.invoke('store-load'),
    save: (data) => ipcRenderer.invoke('store-save', data)
  }
})
