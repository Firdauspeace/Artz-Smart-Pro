// Bekas Mac untuk Artz-Smart-Pro.html. Kelakuannya sama dengan windows/Studio.cs: halaman yang sama,
// soalan simpan sebelum tutup, dan fail .artz dibuka dengan klik dua kali.
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session } = require('electron')
const fs = require('fs'), path = require('path')
const home = 'artz://app/index.html'
let project = null // fail .artz yang menunggu tetingkap baharu mengambilnya

protocol.registerSchemesAsPrivileged([{ scheme: 'artz', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

// Halaman bertanya /open sekali semasa bermula: 200 dengan isi fail, 204 jika tiada fail, 500 jika gagal dibaca.
async function serve(request) {
  const url = new URL(request.url), headers = { 'Cache-Control': 'no-store' }
  if (url.pathname === '/index.html') return new Response(await fs.promises.readFile(path.join(__dirname, 'index.html')), { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } })
  if (url.pathname !== '/open') return new Response(null, { status: 404 })
  const file = project; project = null
  if (!file) return new Response(null, { status: 204, headers })
  headers['X-Name'] = encodeURIComponent(path.basename(file))
  try { return new Response(await fs.openAsBlob(file), { headers: { ...headers, 'Content-Type': 'application/octet-stream' } }) }
  catch { return new Response(null, { status: 500, headers }) }
}

function open() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 650, show: false, backgroundColor: '#c9ced6', title: 'Artz Smart Pro',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false },
  })
  const page = win.webContents
  win.maximize(); win.show()
  win.closing = false
  win.on('close', e => {
    if (win.closing) return
    e.preventDefault() // halaman bertanya dahulu, kemudian menghantar close23
    page.executeJavaScript('askClose()').catch(() => { win.closing = true; win.close() })
  })
  page.on('render-process-gone', (e, info) => {
    if (info.reason === 'clean-exit') return
    win.closing = true; dialog.showErrorBox('Artz Smart Pro', 'Editor berhenti secara tiba-tiba. Buka semula app.'); win.destroy()
  })
  page.setWindowOpenHandler(() => ({ action: 'deny' }))
  page.on('will-navigate', (e, url) => { if (url !== home) e.preventDefault() })
  win.loadURL(home)
  return win
}

ipcMain.on('page', (e, message) => {
  const win = BrowserWindow.fromWebContents(e.sender)
  if (win && message === 'close23') { win.closing = true; win.close() }
})

// Electron tiada prompt(). Halaman menunggu jawapan ini, sama seperti dalam pelayar.
ipcMain.on('prompt', (e, message, value) => {
  const parent = BrowserWindow.fromWebContents(e.sender)
  const box = new BrowserWindow({
    parent, modal: true, width: 440, height: 190, useContentSize: true, resizable: false, minimizable: false, maximizable: false, show: false, title: 'Artz Smart Pro',
    webPreferences: { preload: path.join(__dirname, 'prompt-preload.js'), contextIsolation: true, sandbox: true },
  })
  let answer = null
  const reply = (r, text) => { if (r.sender === box.webContents) { answer = text; box.close() } }
  ipcMain.on('prompt-reply', reply)
  box.on('closed', () => { ipcMain.removeListener('prompt-reply', reply); e.returnValue = answer; if (!parent.isDestroyed()) parent.focus() })
  box.once('ready-to-show', () => box.show())
  box.loadFile(path.join(__dirname, 'prompt.html'), { query: { message: String(message ?? ''), value: String(value ?? '') } })
})

// Menu Mac. Menu app sendiri kekal di dalam halaman; Edit di sini membolehkan Cmd+C dan Cmd+V dalam kotak teks.
Menu.setApplicationMenu(Menu.buildFromTemplate([
  { role: 'appMenu' },
  { label: 'Edit', submenu: ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].map(role => ({ role })) },
  { label: 'Window', submenu: ['minimize', 'zoom', 'togglefullscreen', 'close'].map(role => ({ role })) },
]))

const isProject = f => /\.artz$/i.test(f)
app.on('open-file', (e, file) => { e.preventDefault(); if (!isProject(file)) return; project = path.resolve(file); if (app.isReady()) open() })
app.on('window-all-closed', () => app.quit())
app.whenReady().then(() => {
  protocol.handle('artz', serve)
  // Benarkan Desktop, Documents dan Downloads dipilih sebagai folder eksport.
  session.defaultSession.on('file-system-access-restricted', (e, details, callback) => callback('allow'))
  project ??= process.argv.slice(app.isPackaged ? 1 : 2).find(isProject) ?? null
  open()
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open() }) // selepas open(), supaya permulaan tidak membuka dua tetingkap
})
