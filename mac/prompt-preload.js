const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('reply', text => ipcRenderer.send('prompt-reply', text))
