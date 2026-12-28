import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium, firefox, webkit } from 'playwright-core'

const checks = [
  [0, 220, 120, [210, 34, 34]],
  [300, 220, 120, [255, 255, 255]],
  [700, 220, 120, [210, 34, 34]],
  [700, 790, 120, [255, 255, 255]],
  [1250, 20, 20, [122, 51, 122]],
  [2250, 100, 20, [34, 68, 210]],
  [2250, 1800, 20, [34, 210, 68]],
  [3250, 100, 20, [235, 172, 34]],
  [3250, 1800, 20, [34, 210, 68]],
]
function similar(actual, expected, tolerance) {
  assert.ok(
    expected.every((value, i) => Math.abs(actual[i] - value) <= tolerance),
    'Expected ' + expected + ' but got ' + actual,
  )
}
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ offline: true })
    await page.setContent('<demogen-player scene="art"></demogen-player>')
    await page.evaluate(() => {
      window.ready = new Promise((resolve) =>
        document.querySelector('demogen-player').addEventListener('loadedmetadata', resolve, { once: true }),
      )
    })
    await page.addScriptTag({ path: '/sample/art.js' })
    await page.evaluate(() => window.ready)
    const player = page.locator('demogen-player')
    assert.equal(await player.evaluate((el) => el.shadowRoot.querySelectorAll('video').length), 0)
    for (const [time, x, y, expected] of [...checks, checks[1]]) {
      const pixel = await player.evaluate(
        async (el, [time, x, y]) => {
          await el.seek(time)
          return [...el.shadowRoot.querySelector('canvas').getContext('2d').getImageData(x, y, 1, 1).data]
        },
        [time, x, y],
      )
      similar(pixel, expected, 3)
    }
    console.log(engine.name(), 'composition frame and seek checks passed')
  } finally {
    await browser.close()
  }
}
for (const [time, x, y, expected] of checks.slice(4)) {
  const pixel = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-ss',
    String(time / 1000),
    '-i',
    '/sample/art.mp4',
    '-vf',
    'format=rgb24,crop=1:1:' + x + ':' + y,
    '-frames:v',
    '1',
    '-f',
    'rawvideo',
    '-threads',
    '1',
    '-',
  ])
  similar(pixel, expected, 32)
}
console.log('Encoded composition transitions passed')
