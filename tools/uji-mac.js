// Uji app Mac tanpa Mac: (1) isi dan tandatangan setiap DMG dalam mac/bin/, (2) kod mac/ dalam Electron untuk Linux.
// Guna selepas tools/bina-mac.sh: xvfb-run -a -s "-screen 0 1600x1000x24" node tools/uji-mac.js [dmg]
// Perlu 7z, python3 dan xdotool. Ia tidak membuktikan macOS sendiri menerima app; itu perlu dicuba pada Mac.
const { _electron, chromium } = require('playwright'), { execFileSync } = require('child_process'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path')
const root = path.join(__dirname, '..'), cache = process.env.ARTZ_MAC_CACHE || path.join(os.homedir(), '.cache/artz-mac'), temp = fs.mkdtempSync(path.join(os.tmpdir(), 'artz-mac-'))
const run = (file, ...args) => execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 })
const tryRun = (...a) => { try { return run(...a) } catch { return '' } }
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('base64'), sleep = ms => new Promise(r => setTimeout(r, ms))
const version = '45.8.2', page = fs.readFileSync(path.join(root, 'Artz-Smart-Pro.html'))
let failed = 0
const ok = (name, pass, note = '') => { if (!pass) failed++; console.log(pass ? 'LULUS ' : 'GAGAL ', name, pass ? '' : note) }

function checkDmg(name, cpu) {
  const dir = path.join(temp, cpu), img = dir + '.img'; fs.mkdirSync(dir)
  run(path.join(cache, 'libdmg/build/dmg/dmg'), 'extract', path.join(root, 'mac/bin', name), img)
  try { run('7z', 'x', '-y', '-snld', '-o' + dir, img) } catch {} // 7z menolak pautan /Applications, diperiksa di bawah
  const list = run('7z', 'l', '-slt', img).split('\n\n'), at = f => list.find(x => x.includes('Path = Artz Smart Pro/' + f + '\n')) || ''
  const app = path.join(dir, 'Artz Smart Pro/Artz Smart Pro.app'), main = path.join(app, 'Contents/MacOS/Artz Smart Pro')
  const target = tryRun('7z', 'e', '-so', img, 'Artz Smart Pro/Applications').trim() // isi pautan, tanpa mengikutinya
  ok(name + ': pautan Applications dan cara pasang', /Mode = l/.test(at('Applications')) && target === '/Applications' && !!at('CARA PASANG.txt'), target)
  ok(name + ': halaman sama dengan repo', page.equals(fs.readFileSync(path.join(app, 'Contents/Resources/app/index.html'))))
  ok(name + ': cip betul dan boleh dijalankan', run('file', main).includes(cpu) && /Mode = -rwxr-xr-x/.test(at('Artz Smart Pro.app/Contents/MacOS/Artz Smart Pro')), run('file', main))
  // Setiap bundle: tandatangan pada programnya, dan hash setiap fail dalam CodeResources
  const bad = [], read = `import plistlib,sys,json,base64
def value(v):
    if not isinstance(v,dict): return None
    return base64.b64encode(v["hash2"]).decode() if "hash2" in v else v.get("symlink")
print(json.dumps({k:value(v) for k,v in plistlib.load(open(sys.argv[1],"rb"))["files2"].items()}))`
  let sealed = 0
  for (const seal of run('find', app, '-path', '*_CodeSignature/CodeResources').trim().split('\n')) {
    const base = path.dirname(path.dirname(seal))
    for (const [f, want] of Object.entries(JSON.parse(run('python3', '-c', read, seal)))) {
      if (want === null) continue // program bersarang, ada tandatangannya sendiri
      const file = path.join(base, f), got = fs.lstatSync(file).isSymbolicLink() ? fs.readlinkSync(file) : sha(file)
      sealed++; if (got !== want) bad.push(f)
    }
  }
  const code = run('find', app, '-type', 'f').trim().split('\n').filter(f => /Mach-O/.test(run('file', '-b', f)))
  for (const f of code) {
    let text; try { text = run(path.join(cache, 'bin/rcodesign'), 'print-signature-info', f) } catch (e) { text = String(e.stderr) }
    if (!/ADHOC/.test(text) || !/identifier:/.test(text)) bad.push('tiada tandatangan: ' + path.basename(f))
  }
  ok(`${name}: tandatangan (${code.length} program, ${sealed} fail)`, code.length >= 9 && sealed > 20 && !bad.length, bad.slice(0, 5).join(' | '))
}

async function wrapper() {
  const linux = path.join(cache, 'electron-linux'), dir = path.join(temp, 'app'), profile = path.join(temp, 'profile'), file = path.join(temp, 'Majlis Ali & Siti é.artz')
  if (!fs.existsSync(linux)) {
    run('curl', '-fsSL', '-o', linux + '.zip', `https://github.com/electron/electron/releases/download/v${version}/electron-v${version}-linux-x64.zip`); run('unzip', '-q', linux + '.zip', '-d', linux)
  }
  fs.cpSync(path.join(root, 'mac'), dir, { recursive: true, filter: f => !/bin$/.test(f) }); fs.writeFileSync(path.join(dir, 'index.html'), page)
  let app, p; const errors = []
  const launch = async (...args) => {
    app = await _electron.launch({ executablePath: path.join(linux, 'electron'), args: ['--no-sandbox', '--user-data-dir=' + profile, dir, ...args] }); p = await app.firstWindow()
    p.on('pageerror', e => errors.push(String(e))); await p.waitForFunction(() => window.artzUpdate?.started)
  }
  const loaded = w => w.waitForFunction(() => typeof assets !== 'undefined' && assets.length === 6 && !wait.open, null, { timeout: 20000 }).then(() => true, () => false)
  const close = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  const kill = async () => { await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(w => w.destroy())).catch(() => {}); await app.close().catch(() => {}) }
  await launch()
  await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400; c.getContext('2d').fillRect(0, 0, 300, 400)
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg')); await add(Array.from({ length: 6 }, (_, i) => new File([b], i + '.jpg', { type: 'image/jpeg' })))
  })
  await p.selectOption('#qty', '6'); await p.click('#start'); await p.click('#random'); await p.click('#bw')
  ok('import, pengesan wajah, shuffle, hitam putih', await p.evaluate(() => !detectorError && boxes.length === 6 && s.items.every(x => x.bw)))
  ok('eksport 300 DPI', await p.evaluate(async () => { $('dpi').value = 300; return (await createImageBitmap(await jpg(0))).width === 7200 }))
  const ask = async (value, key) => {
    const box = app.waitForEvent('window'), answer = p.evaluate(v => prompt('Nama gaya', v), value), d = await box
    await d.waitForLoadState(); if (key === 'Enter') await d.fill('input', 'Senja 1'); await d.keyboard.press(key).catch(() => {}); return answer
  }
  ok('kotak nama: OK dan batal', await ask('Lama', 'Enter') === 'Senja 1' && await ask('Lama', 'Escape') === null)
  await p.click('#save') // dialog hanya dibenarkan selepas klik sebenar
  for (let i = 0; i < 20 && !/\d/.test(String(await sleep(200)) + tryRun('xdotool', 'search', '--onlyvisible', '--name', '^Save File$')); i++);
  run('xdotool', 'search', '--onlyvisible', '--name', '^Save File$', 'windowfocus', '--sync'); await sleep(300)
  run('xdotool', 'key', 'ctrl+a'); run('xdotool', 'type', '--delay', '15', path.join(temp, 'simpan.artz')); await sleep(300); run('xdotool', 'key', 'alt+s')
  await p.waitForFunction(() => handle23 && !saving23, null, { timeout: 8000 }).catch(() => {})
  ok('simpan melalui dialog sistem', fs.existsSync(path.join(temp, 'simpan.artz')) && await p.evaluate(() => !dirty), await p.evaluate(() => $('status').textContent))
  fs.writeFileSync(file, Buffer.from(await p.evaluate(async () => [...new Uint8Array(await project().arrayBuffer())])))
  await close(); await p.waitForFunction(() => exit23.open); await p.locator('dialog[open] button').nth(0).click(); const stays = await p.evaluate(() => !exit23.open)
  await close(); await p.waitForFunction(() => exit23.open); const gone = app.waitForEvent('close', { timeout: 8000 }).then(() => true, () => false)
  await p.locator('dialog[open] button').nth(1).click().catch(() => {}); ok('tutup: bertanya, boleh batal, kemudian berhenti', stays && await gone)
  await launch(file); ok('buka fail .artz', await loaded(p))
  const second = app.waitForEvent('window'); await app.evaluate(({ app }, f) => app.emit('open-file', { preventDefault() {} }, f), file)
  ok('fail kedua membuka tetingkap baharu', await loaded(await second) && await p.evaluate(() => assets.length === 6)); await kill()
  // Kemas kini automatik: versi baharu dimuat turun, kemudian diguna apabila app dibuka semula
  const next = Buffer.from(page.toString('latin1').replace(/(artz-version" content=")[\d.]+/, (m, start) => start + '99.0.0'), 'latin1')
  const info = JSON.stringify({ version: '99.0.0', sha256: crypto.createHash('sha256').update(next).digest('hex') })
  await launch(); await app.context().route('https://raw.githubusercontent.com/**', r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: r.request().url().includes('version.json') ? info : next }))
  await p.evaluate(() => artzUpdate.busy?.catch(() => {})); const ready = await p.evaluate(() => artzUpdate.check()).catch(String); await kill()
  await launch(); await p.waitForFunction(() => window.artzUpdate?.version === '99.0.0' && artzUpdate.started, null, { timeout: 15000 }).catch(() => {})
  ok('kemas kini automatik', ready === '99.0.0' && await p.evaluate(() => artzUpdate.version === '99.0.0' && !!chrome.webview), String(ready)); await kill()
  ok('tiada ralat pada halaman', !errors.length, errors.join(' | '))
}

// Label dan kekunci Mac pada halaman
async function keys() {
  const browser = await chromium.launch(), p = await browser.newPage()
  await p.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }))
  await p.route('https://**/*', r => r.request().url().endsWith('/index.html') ? r.fulfill({ contentType: 'text/html', body: page }) : r.abort())
  await p.goto('https://artzsmart.invalid/index.html'); await p.waitForFunction(() => window.artzUpdate?.started)
  const out = {}
  for (const language of ['ms', 'en']) out[language] = await p.evaluate(async l => {
    prefs.language = l; setPrefs(); await new Promise(r => setTimeout(r, 100)); return [...document.querySelectorAll('#menus kbd,#selectedCount,aside small')].map(x => x.textContent).join(' ')
  }, language)
  ok('label Cmd, bukan Ctrl', Object.values(out).every(t => /Cmd\+S/.test(t) && !/Ctrl/.test(t)), JSON.stringify(out).slice(0, 300))
  await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 300, 200); const b = await new Promise(r => c.toBlob(r))
    await add(Array.from({ length: 6 }, (_, i) => new File([b], i + '.png', { type: 'image/png' }))); $('qty').value = 6; $('start').click(); select(1)
  })
  await p.keyboard.press('Backspace'); const cut = await p.evaluate(() => s.items.length); await p.keyboard.press('Meta+z')
  ok('kekunci padam dan Cmd+Z', cut === 5 && await p.evaluate(() => s.items.length) === 6, String(cut)); await browser.close()
}

(async () => {
  try {
    if (process.argv[2] !== 'dmg') { await keys(); await wrapper() }
    checkDmg('Artz-Smart-Pro-Mac-Apple-M.dmg', 'arm64'); checkDmg('Artz-Smart-Pro-Mac-Intel.dmg', 'x86_64')
  } catch (e) { failed++; console.log('GAGAL ', e.stack.slice(0, 900)) } finally { fs.rmSync(temp, { recursive: true, force: true }) }
  console.log(failed ? `\n${failed} ujian gagal` : '\nSemua ujian lulus'); process.exit(failed ? 1 : 0)
})()
