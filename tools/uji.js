// Uji halaman di dalam Artz-Smart-Pro.exe, dalam Chromium. Guna: node tools/uji.js [sebahagian nama ujian]
// EXE tidak boleh dijalankan di Linux, jadi ujian ini meniru bekas WebView2 dan pelayan kemas kini.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), crypto = require('crypto')
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f))
const APP = 'https://artzsmart.invalid/index.html', OPEN = 'https://artzsmart.invalid/open', FEED = 'https://raw.githubusercontent.com/Firdauspeace/Artz-Smart-Pro/main/'
const sha = b => crypto.createHash('sha256').update(b).digest('hex')

// Sumber dalam EXE disimpan sebagai panjang 4 bait + isi.
const exe = read('Artz-Smart-Pro.exe')
const inside = start => { const i = exe.indexOf(start); return exe.subarray(i, i + exe.readUInt32LE(i - 4)) }
const page = inside('<!doctype html>'), selfTest = inside('(async()=>{\ntry{\n if(!isSecureContext').toString()
const current = /name="artz-version" content="([\d.]+)"/.exec(page)?.[1]

const make = (version, change = s => s) => Buffer.from(change(page.toString().replace(`content="${current}"`, `content="${version}"`)))
const feedOf = (version, html, hash = sha(html)) => ({ version, html, hash })
const broken = s => s.replace("const $=id=>document.getElementById(id)", 'const $=id=>(((')

async function open(browser, embedded = page) {
  const context = await browser.newContext(), env = { embedded, feed: null, project: undefined, downloads: 0, errors: [] }
  await context.route('**/*', r => {
    const url = r.request().url()
    if (url === APP && r.request().resourceType() === 'document') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: env.embedded })
    // Seperti OpenProject dalam windows/Studio.cs: fail dihantar sekali sahaja. undefined = EXE lama tanpa fungsi ini.
    if (url === OPEN && env.project !== undefined) {
      const p = env.project; env.project = null
      return r.fulfill(p ? { status: p.body ? 200 : 500, headers: { 'x-name': encodeURIComponent(p.name) }, contentType: 'application/octet-stream', body: p.body ?? '' } : { status: 204 })
    }
    const headers = { 'access-control-allow-origin': '*' }
    if (env.feed && url.startsWith(FEED + 'version.json')) return r.fulfill({ headers, body: JSON.stringify({ version: env.feed.version, sha256: env.feed.hash }) })
    if (env.feed && url.startsWith(FEED + 'Artz-Smart-Pro.html')) { env.downloads++; return r.fulfill({ headers, body: env.feed.html }) }
    return /^(blob|data):/.test(url) ? r.continue() : r.abort('internetdisconnected')
  })
  await context.addInitScript(() => { window.messages = []; (window.chrome ??= {}).webview = { postMessage: m => window.messages.push(m) } })
  env.launch = async () => {
    await env.page?.close()
    env.page = await context.newPage()
    env.page.on('pageerror', e => env.errors.push(String(e)))
    if (env.dialogs) env.page.on('dialog', d => { env.dialogs.push(d.message()); d.accept() })
    await env.page.goto(APP)
    return env.page
  }
  env.version = v => env.page.waitForFunction(v => window.artzUpdate?.started && artzUpdate.version === v && typeof askClose === 'function', v, { timeout: 15000 })
  env.ready = v => env.page.waitForFunction(v => { const b = document.getElementById('updateReady'); return b && !b.hidden && b.title.includes(v) }, v, { timeout: 15000 })
  env.settled = () => env.page.waitForFunction(() => window.artzUpdate?.started && !artzUpdate.busy, null, { timeout: 15000 })
  env.selfTest = async () => {
    await env.page.evaluate(() => { window.messages.length = 0 }); await env.page.evaluate(selfTest)
    await env.page.waitForFunction(() => window.messages.length, null, { timeout: 120000 })
    equal(await env.page.evaluate(() => window.messages[0]), 'PASS')
  }
  env.menu = async label => { await env.page.evaluate(l => [...document.querySelectorAll('#menus button')].find(b => b.dataset.label === l).click(), label) }
  env.addPhotos = n => env.page.evaluate(async n => {
    const c = new OffscreenCanvas(600, 400), x = c.getContext('2d'); x.fillStyle = '#b3342c'; x.fillRect(0, 0, 600, 400); const b = await c.convertToBlob({ type: 'image/jpeg' })
    await add(Array.from({ length: n }, (_, i) => new File([b], `IMG_${String(i + 1).padStart(4, '0')}.jpg`, { type: 'image/jpeg' })))
  }, n)
  await env.launch()
  return env
}
const equal = (a, b) => { if (a !== b) throw Error(`dapat ${JSON.stringify(a)}, sepatutnya ${JSON.stringify(b)}`) }
const has = (a, b) => { if (!a.includes(b)) throw Error(`${JSON.stringify(a)} tiada ${JSON.stringify(b)}`) }

const tests = {
  'fail dalam repo sepadan: EXE, HTML, version.json': async () => {
    equal(page.equals(read('Artz-Smart-Pro.html')), true)
    const v = JSON.parse(read('version.json')); equal(v.version, current); equal(v.sha256, sha(page))
  },
  'tanpa internet: app berjalan seperti biasa': async b => {
    const e = await open(b); await e.version(current); await e.settled()
    const says = async text => { await e.menu('Check for Updates…'); await e.page.waitForFunction(t => document.getElementById('helpContent').textContent === t, text, { timeout: 10000 }); await e.page.evaluate(() => helpBox.close()) }
    await says('Tidak dapat menyemak kemas kini. Cuba lagi sebentar.')
    await e.selfTest(); await e.page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())) // ujian kendiri menukar bahasa ke Inggeris
    await says('Could not check for updates. Try again shortly.'); equal(e.errors.join(), '')
  },
  'sudah terkini: tiada muat turun': async b => {
    const e = await open(b); e.feed = feedOf(current, page); await e.launch(); await e.version(current); await e.settled()
    equal(e.downloads, 0); equal(await e.page.isVisible('#updateReady'), false)
    await e.menu('Check for Updates…'); await e.page.waitForFunction(() => document.getElementById('helpContent').textContent.includes('versi terkini'))
    await e.page.evaluate(() => helpBox.close()); await e.menu('About Artz Smart Pro'); equal(await e.page.textContent('#helpTitle'), 'Artz Smart Pro ' + current)
  },
  'versi baharu: dimuat turun, diguna, kekal, dan app penuh berfungsi': async b => {
    const e = await open(b); e.feed = feedOf('90.1.0', make('90.1.0')); await e.launch(); await e.version(current); await e.ready('90.1.0')
    await e.page.click('#updateReady'); await e.version('90.1.0'); equal(e.page.url(), APP); await e.settled()
    equal(await e.page.isVisible('#updateReady'), false); await e.selfTest()
    await e.launch(); await e.version('90.1.0'); await e.settled(); equal(e.downloads, 1)
    e.feed = feedOf('90.2.0', make('90.2.0')); await e.launch(); await e.version('90.1.0'); await e.ready('90.2.0')
    await e.launch(); await e.version('90.2.0'); equal(e.errors.join(), '')
    await e.page.evaluate(() => { finish23() }); equal(await e.page.evaluate(() => window.messages.at(-1)), 'close23')
  },
  'kemas kini tidak memadam projek yang belum disimpan': async b => {
    const e = await open(b); e.feed = feedOf('90.1.0', make('90.1.0')); await e.launch(); await e.selfTest(); await e.ready('90.1.0')
    await e.page.evaluate(() => { dirty = true }); let asked = 0
    e.page.on('dialog', d => { asked++; d.dismiss() }); await e.page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()) })
    await e.page.click('#updateReady'); equal(asked, 1); await e.version(current); equal(await e.page.evaluate(() => assets.length), 6)
  },
  'muat turun rosak: ditolak': async b => {
    const e = await open(b); e.feed = feedOf('90.1.0', make('90.1.0'), sha(page)); await e.launch(); await e.version(current); await e.settled()
    equal(e.downloads, 1); equal(await e.page.isVisible('#updateReady'), false); await e.launch(); await e.version(current)
  },
  'kemas kini yang gagal berjalan: kembali ke versi lama, kemudian terima pembaikan': async b => {
    const e = await open(b); e.feed = feedOf('90.1.0', make('90.1.0', broken)); await e.launch(); await e.ready('90.1.0')
    await e.launch(); await e.version(current); await e.settled(); equal(e.downloads, 1); equal(await e.page.isVisible('#updateReady'), false)
    e.feed = feedOf('90.1.1', make('90.1.1')); await e.launch(); await e.ready('90.1.1'); await e.launch(); await e.version('90.1.1')
  },
  'kemas kini yang membuat app tergantung: ditinggalkan selepas dua cubaan': async b => {
    const e = await open(b); e.feed = feedOf('90.1.0', make('90.1.0')); await e.launch(); await e.ready('90.1.0')
    await e.page.evaluate(() => { const s = JSON.parse(localStorage.artzUpdate); s.tries = 2; localStorage.artzUpdate = JSON.stringify(s) })
    await e.launch(); await e.version(current); await e.settled(); equal(e.downloads, 1)
  },
  'klik dua kali fail .artz: projek dibuka sekali sahaja': async b => {
    const e = await open(b); e.project = null; await e.launch(); await e.version(current); await e.selfTest()
    const body = Buffer.from(await e.page.evaluate(async () => { document.getElementById('name').value = 'Kahwin Ali & Siti'; return [...new Uint8Array(await project().arrayBuffer())] }))
    const opened = () => e.page.waitForFunction(() => assets.length === 6 && !document.getElementById('studio').hidden && document.getElementById('name').value === 'Kahwin Ali & Siti' && !document.querySelector('dialog[open]'), null, { timeout: 15000 })
    e.project = { name: 'Album Ali & Siti é.artz', body }; await e.launch(); await opened()
    equal(await e.page.evaluate(() => recentProjects[0].name), 'Album Ali & Siti é.artz'); equal(await e.page.evaluate(() => dirty), false)
    await e.page.evaluate(() => { newProject() }); await e.version(current); await e.settled(); equal(await e.page.evaluate(() => assets.length), 0)
    // Semasa kemas kini yang sudah dimuat turun sedang dipasang, projek tetap dibuka.
    e.feed = feedOf('90.1.0', make('90.1.0')); await e.launch(); await e.ready('90.1.0')
    e.project = { name: 'a.artz', body }; await e.launch(); await e.version('90.1.0'); await opened(); equal(e.errors.join(), '')
  },
  'klik dua kali fail yang rosak: mesej jelas, app masih boleh digunakan': async b => {
    const e = await open(b), said = []
    for (const body of [Buffer.from('bukan projek'), null]) {
      e.project = { name: 'rosak.artz', body }; await e.page.close(); e.page = null
      e.dialogs = said; await e.launch(); await e.version(current); await e.settled(); await e.page.waitForFunction(() => !document.querySelector('dialog[open]'))
    }
    equal(said.length, 2); said.forEach(m => has(m, 'Gagal.')); await e.selfTest()
  },
  'warna dan nama hamparan: ikut gambar, hamparan, undur dan fail .artz': async b => {
    const e = await open(b), p = e.page; await e.version(current); await e.addPhotos(8); await p.click('#start')
    const bw = () => p.evaluate(() => s.items.map(i => i.bw ? 1 : 0).join(''))
    const colour = () => p.evaluate(async () => { const c = await createImageBitmap(await jpg(0)), k = new OffscreenCanvas(1, 1).getContext('2d'); [x, y, w, h] = rects(current(0), c.width, c.height)[0]; k.drawImage(c, -x - w / 2, -y - h / 2); const d = [...k.getImageData(0, 0, 1, 1).data].slice(0, 3); return Math.max(...d) - Math.min(...d) > 40 })
    await p.evaluate(() => { $('dpi').value = 96 }); equal(await colour(), true)
    await p.click('#bw'); equal(await bw(), '11110000'); equal(await colour(), false)
    await p.evaluate(() => { sel = 1; refresh() }); await p.keyboard.press('b'); equal(await bw(), '10110000'); await p.click('#toneAll'); equal(await bw(), '00000000')
    await p.selectOption('#look', 'Hangat'); equal(await p.evaluate(() => s.items[1].warm), 35); await p.click('#undo'); equal(await p.evaluate(() => s.items[1].warm || 0), 0)
    await p.keyboard.press('F2'); await p.keyboard.type('Akad b'); await p.keyboard.press('Enter'); equal(await bw(), '00000000')
    const names = () => p.evaluate(() => { if (s.names.length !== count()) throw Error('names'); return s.names.join('|') })
    equal(await names(), 'Akad b|'); await p.evaluate(() => splitPage(0, 2)); equal(await names(), 'Akad b||'); await p.evaluate(() => mergePage(1)); equal(await names(), 'Akad b|')
    await p.click('#plus'); equal(await names(), 'Akad b||'); await p.evaluate(async () => { sel = 0; setTone({ warm: 20 }, [s.items[0]]); await load(new File([project()], 'a.artz')) })
    equal(await names(), 'Akad b||'); equal(await p.evaluate(() => s.items[0].warm), 20)
    // Projek daripada versi lama tidak ada nama hamparan.
    await p.evaluate(async () => { delete s.names; await load(new File([project()], 'lama.artz')) }); equal(await names(), '||'); equal(e.errors.join(), '')
  },
  'pemegang panel: boleh ditarik ke semua arah dan kekal selepas minimize dan buka semula': async b => {
    const e = await open(b), p = e.page; await e.version(current); await p.setViewportSize({ width: 1920, height: 1000 }); await e.addPhotos(24)
    await p.selectOption('#qty', '8'); await p.click('#start'); const wrong = []
    const size = () => p.evaluate(() => [$('film').offsetHeight, document.querySelector('#workspace aside:last-child').offsetWidth])
    const first = (await size()).join()
    // Seret dari titik `at` pemegang (0 hingga 1) dan semak panel berubah sebanyak jarak tetikus.
    const pull = async (id, by, at, note) => {
      const box = await p.locator('#' + id).boundingBox(), side = id === 'sideGrip', x = box.x + (side ? 5 : box.width * at), y = box.y + (side ? box.height * at : 5), from = (await size())[+side]
      await p.mouse.move(x, y); await p.mouse.down()
      for (let i = 1; i <= 8; i++) await p.mouse.move(x + (side ? by * i / 8 : 0), y + (side ? 0 : by * i / 8))
      await p.mouse.up(); await p.waitForTimeout(60); const moved = (await size())[+side] - from
      if (Math.abs(moved + by) > 7) wrong.push(`${id} ${by} (${note}): bergerak ${-moved}`)
    }
    for (const at of [.3, .5]) { await pull('grip', -200, at, 'naik'); await pull('grip', -120, at, 'naik lagi'); await pull('grip', 300, at, 'turun') }
    for (const at of [.3, .75, .95]) { await pull('sideGrip', -200, at, 'lebar'); await pull('sideGrip', 180, at, 'kecil') }
    await p.evaluate(() => getSelection().selectAllChildren(document.body)) // teks yang terpilih tidak boleh ikut terseret
    for (const at of [.3, .75]) { await pull('sideGrip', -150, at, 'teks terpilih'); await pull('sideGrip', 150, at, 'teks terpilih') }
    await pull('grip', -200, .5, 'teks terpilih'); equal(wrong.join('; '), '')
    const chosen = (await size()).join(); await p.setViewportSize({ width: 160, height: 28 }); await p.waitForTimeout(100); await p.setViewportSize({ width: 1920, height: 1000 }); await p.waitForTimeout(100)
    equal((await size()).join(), chosen); equal(await p.evaluate(() => s.items.length), 24)
    await p.reload(); await e.addPhotos(24); await p.selectOption('#qty', '8'); await p.click('#start') // app dibuka semula
    equal((await size()).join(), chosen); await p.evaluate(() => resetPanels('tray', 'side')); equal((await size()).join(), first); equal(e.errors.join(), '')
  },
  'kelajuan: klik tidak membina semula foto, seret tidak menulis semula label': async b => {
    const e = await open(b), p = e.page; await e.version(current); await e.addPhotos(24); await p.selectOption('#qty', '8')
    await p.evaluate(() => { prefs.language = 'en'; setPrefs() }); await p.click('#start'); await p.waitForTimeout(200)
    const out = await p.evaluate(async () => {
      const wait = () => new Promise(r => setTimeout(r, 60)), nodes = () => [...$('strip').children, ...$('activeStrip').children]
      const before = nodes(); select(2); await wait(); const kept = nodes().every((n, i) => n === before[i]); turn(1); await wait()
      const keptPage = nodes().every((n, i) => n === before[i]); startFrame(base()); await wait()
      let writes = 0; const seen = new MutationObserver(r => writes += r.filter(x => x.target.closest?.('aside') || x.target.parentElement?.closest('aside')).length)
      seen.observe(document.body, { subtree: true, childList: true, characterData: true }); for (let i = 0; i < 5; i++) { controls(); draw() } await wait(); seen.disconnect()
      const english = $('which').textContent; prefs.language = 'ms'; setPrefs(); await wait(); return { kept, keptPage, writes, english, malay: $('which').textContent }
    })
    equal(JSON.stringify(out), JSON.stringify({ kept: true, keptPage: true, writes: 0, english: 'Photo 9', malay: 'Gambar 9' })); equal(e.errors.join(), '')
  },
  'pilihan klien: senarai daripada gallery dipadankan dengan foto': async b => {
    const e = await open(b), p = e.page; await e.version(current)
    const files = ['IMG_0001.jpg', 'IMG_0012.JPG', 'IMG_0045.png', 'Ali & Siti-7.jpg']
    const match = text => p.evaluate(([t, n]) => { const r = clientMatch(t, n); return r.hits.map(i => n[i]).join() + '/' + r.missing.join() }, [text, files])
    equal(await match('IMG_0012.jpg, IMG_0045.jpg; IMG_0099.jpg'), 'IMG_0012.JPG,IMG_0045.png/IMG_0099.jpg')
    equal(await match('No,Filename,Date\n1,"IMG_0012.CR3",2026-12-01 10:00'), 'IMG_0012.JPG/') // nombor baris bukan nama fail
    equal(await match('1. IMG_0012\n2. IMG_0045'), 'IMG_0012.JPG,IMG_0045.png/'); equal(await match('12, 0045\n#7 99'), 'IMG_0012.JPG,IMG_0045.png,Ali & Siti-7.jpg/99')
    await e.addPhotos(6); p.on('dialog', d => d.accept()); await p.click('#pickClient'); await p.fill('#clientList', '2 5 77'); await p.click('#clientHere')
    has(await p.textContent('#helpContent'), '77'); await p.click('#helpClose'); equal(await p.evaluate(() => s.items.map(i => assets[i.id].name).join()), 'IMG_0002.jpg,IMG_0005.jpg')
    await p.click('#start'); equal(await p.evaluate(() => assets.length), 6); await p.evaluate(async () => load(new File([project()], 'k.artz'))); equal(await p.evaluate(() => assets.map(a => +a.client).join('')), '010010'); equal(e.errors.join(), '')
  },
  'branding: kekal selepas ditutup, pada album, watermark hanya untuk semakan': async b => {
    const e = await open(b), p = e.page; await e.version(current); await p.click('header strong'); await p.fill('#studioName', 'Studio Ali'); await p.selectOption('#studioPlace', '1')
    const png = await p.evaluate(async () => { const c = new OffscreenCanvas(1500, 500); c.getContext('2d').fillRect(0, 0, 1500, 500); return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())] })
    await p.setInputFiles('#logoFile', { name: 'l.png', mimeType: 'image/png', buffer: Buffer.from(png) }); await p.waitForFunction(() => $('studioLogo').value); await p.click('#okPrefs')
    const again = await e.launch(); await e.version(current); await again.evaluate(() => logoReady); equal(await again.textContent('#brandName'), 'Studio Ali'); equal(await again.evaluate(() => logo.width), 1000)
    await e.addPhotos(8); await again.click('#start'); await again.evaluate(() => { s.names[1] = 'Sanding: A/B'; $('dpi').value = 96 })
    equal(await again.evaluate(async () => { const size = async (...a) => (await jpg(...a)).size, sum = []; const place = v => { prefs.studioPlace = v }; for (const p of [0, 1]) { place('0'); const plain = await size(p); place('1'); sum.push(await size(p) !== plain) } sum.push(await size(0, -1, 'jpg', false, true) !== await size(0)); return sum.join() }), 'false,true,true')
    await again.click('#export'); await again.selectOption('#purpose', { index: 1 }); equal(await again.inputValue('#outName'), 'Album saya - semakan'); await again.click('#cancelOut'); await again.click('#export')
    equal(await again.evaluate(() => [$('purpose').selectedIndex, $('dpi').value, $('quality').value].join()), '0,300,95')
    await again.selectOption('#dpi', '96'); const made = await again.evaluate(async () => { const all = []; exportDir = { name: 'x', getFileHandle: async (n, o) => { if (!o) throw Object.assign(Error(), { name: 'NotFoundError' }); all.push(n); return { createWritable: async () => ({ write() {}, close() {} }) } } }; await makeExport(); return all.join() })
    equal(made, 'Album saya-001.jpg,Album saya-002-Sanding- A-B.jpg'); equal(e.errors.join(), '')
  },
  'EXE lebih baharu daripada kemas kini tersimpan: guna EXE': async b => {
    const e = await open(b); e.feed = feedOf('90.1.0', make('90.1.0')); await e.launch(); await e.ready('90.1.0')
    e.embedded = make('90.10.0'); await e.launch(); await e.version('90.10.0')
  },
}

;(async () => {
  const browser = await chromium.launch(), queue = Object.entries(tests).filter(([name]) => name.includes(process.argv[2] || '')); let failed = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next; next = queue.shift();) {
      const [name, run] = next, opened = []
      try { await run({ newContext: async () => { const c = await browser.newContext(); opened.push(c); return c } }); console.log('LULUS ', name) }
      catch (e) { failed++; console.log('GAGAL ', name, '\n        ' + String(e.message).split('\n')[0]) }
      for (const c of opened) await c.close()
    }
  }))
  await browser.close(); console.log(failed ? `\n${failed} ujian gagal` : '\nSemua ujian lulus'); process.exit(failed ? 1 : 0)
})()
