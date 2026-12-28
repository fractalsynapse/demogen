import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, extname, join } from 'node:path'
import { chromium, firefox, webkit } from 'playwright-core'

const dir = process.argv[2]
const id = basename(dir)
const archive = JSON.parse(readFileSync(join(dir, id + '.demogen'), 'utf8'))
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}
let ranges = 0
const server = createServer((req, res) => {
  const file = join(dir, 'web', basename(req.url))
  try {
    const size = statSync(file).size
    const headers = {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
    }
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    if (range) {
      const start = Number(range[1]),
        end = Math.min(Number(range[2] || size - 1), size - 1)
      if (start > end) {
        res.writeHead(416)
        res.end()
        return
      }
      ranges++
      res.writeHead(206, {
        ...headers,
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Content-Length': end - start + 1,
      })
      createReadStream(file, { start, end }).pipe(res)
    } else {
      res.writeHead(200, { ...headers, 'Content-Length': size })
      createReadStream(file).pipe(res)
    }
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
try {
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch()
    try {
      for (const mode of ['standalone', 'web']) {
        const started = performance.now()
        const page = await browser.newPage()
        const unexpected = []
        page.on('pageerror', (e) => unexpected.push(e.message))
        page.on('request', (r) => {
          if (r.url().startsWith('http') && !r.url().startsWith(url + '/')) unexpected.push(r.url())
        })
        if (mode === 'standalone') {
          await page.context().setOffline(true)
          await page.setContent(('<demogen-player controls scene="' + id + '"></demogen-player>').repeat(2))
          await page.addScriptTag({ path: join(dir, id + '.js') })
        } else await page.goto(url + '/index.html')
        await page.waitForFunction(
          () => document.querySelector('demogen-player')?.shadowRoot?.querySelector('canvas')?.width === 1920,
        )
        const result = await page.evaluate(async () => {
          const [p, second] = document.querySelectorAll('demogen-player')
          const canvas = p.shadowRoot.querySelector('canvas')
          if (!canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3])
            await new Promise((ok, fail) => {
              p.addEventListener('loadedmetadata', ok, { once: true })
              p.addEventListener('error', () => fail(Error('Player error')), { once: true })
            })
          let problem = ''
          p.addEventListener('error', (e) => {
            problem = String(e.detail)
          })
          const before = performance.now()
          await p.seek(1200)
          const seek = performance.now() - before
          if (second && second.currentTime !== 0) throw Error('Players share time')
          p.setPlaybackRate(1.25)
          p.play()
          for (let i = 0; i < 40 && p.currentTime <= 1200; i++) await new Promise((r) => setTimeout(r, 50))
          p.pause()
          if (p.currentTime <= 1200) throw Error('Clock did not advance ' + problem + ' ' + p.currentTime)
          return { duration: p.duration, seek, heap: performance.memory?.usedJSHeapSize }
        })
        assert.equal(result.duration, archive.duration)
        if (archive.chapters.length) {
          const t = await page.evaluate(async (title) => {
            const p = document.querySelector('demogen-player')
            await p.goToChapter(title)
            return p.currentTime
          }, archive.chapters[0].title)
          assert.equal(t, archive.chapters[0].time)
        }
        assert.deepEqual(unexpected, [])
        console.log(
          JSON.stringify({
            engine: engine.name(),
            mode,
            ...result,
            totalMs: performance.now() - started,
            ranges,
          }),
        )
        await page.close()
      }
    } finally {
      await browser.close()
    }
  }
  assert.ok(ranges > 0)
} finally {
  server.close()
}
