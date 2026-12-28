// Halaman menggunakan chrome.webview, sama seperti dalam EXE Windows. Electron sudah mempunyai window.chrome
// yang kosong, jadi webview ditambah padanya; exposeInMainWorld('chrome') akan gagal.
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('artzHost', {
  postMessage: message => ipcRenderer.send('page', String(message)),
  prompt: (message, value) => ipcRenderer.sendSync('prompt', String(message ?? ''), String(value ?? '')),
})
contextBridge.executeInMainWorld({ func: () => {
  window.chrome = { ...window.chrome, webview: window.artzHost }
  window.prompt = (message, value) => window.artzHost.prompt(message, value) // Electron tiada prompt()
} })
