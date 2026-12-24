// Uji halaman di dalam Artz-Smart-Pro.exe, dalam Chromium. Guna: node tools/uji.js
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
  'EXE lebih baharu daripada kemas kini tersimpan: guna EXE': async b => {
    const e = await open(b); e.feed = feedOf('90.1.0', make('90.1.0')); await e.launch(); await e.ready('90.1.0')
    e.embedded = make('90.10.0'); await e.launch(); await e.version('90.10.0')
  },
}

;(async () => {
  const browser = await chromium.launch(), queue = Object.entries(tests); let failed = 0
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
