// Run in the network-isolated desktop image against the installed CLI's welcome export.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium, firefox, webkit } from 'playwright-core'

// An independent pixel oracle catches errors shared by the renderer and the player.
// The black card is at (1100,280). The first inset turns blue inside a source hold.
// Its second instance should still be green. Seek backwards and revisit each boundary.
const samples = [
  [1600, 204, 'blue', 'green'],
  [200, 0, 'black', 'black'],
  [750, 102, 'green', 'black'],
  [2250, 102, 'blue', 'blue'],
  [2500, 0, 'black', 'blue'],
  [500, 0, 'green', 'black'],
  [3000, 0, 'black', 'black'],
  [1600, 204, 'blue', 'green'],
]
const colors = { black: [0, 0, 0], green: [0, 255, 0], blue: [0, 0, 255], red: [255, 0, 0] }
function check(label, [time, gray, first, second], pixels) {
  const expected = [[gray, gray, gray], colors.red, colors[first], colors[second]]
  for (const [i, rgb] of expected.entries()) {
    const actual = pixels[i]
    assert.ok(
      rgb.every((v, c) => Math.abs(actual[c] - v) < 15),
      `${label} at ${time} ms, probe ${i}: expected ${rgb}, saw ${actual}`,
    )
  }
  const background =
    time < 400 ? [255, 255, 0] : time < 1900 ? colors.red : time < 2900 ? colors.green : colors.blue
  const border = time >= 500 && time < 1800 ? colors.green : background
  for (const [i, wanted] of [background, border, background].entries()) {
    const actual = pixels[6 + i]
    assert.ok(
      wanted.every((v, c) => Math.abs(actual[c] - v) < 15),
      `${label} layout at ${time} ms, probe ${i}: expected ${wanted}, saw ${actual}`,
    )
  }
  for (const peak of pixels.slice(4, 6)) assert.ok(peak > 200, `${label} missing lettering at ${time} ms`)
}
// Both raw RGB and canvas RGBA use the same 640 by 640 crop.
function probes({ bytes, stride }) {
  const rgb = (x, y) => {
    const i = (640 * y + x) * stride
    return [bytes[i], bytes[i + 1], bytes[i + 2]]
  }
  function brightest(top) {
    let peak = 0
    for (let y = top; y < top + 65; y++)
      for (let x = 60; x < 380; x++) peak = Math.max(peak, bytes[(y * 640 + x) * stride])
    return peak
  }
  return [
    rgb(95, 320),
    rgb(216, 370),
    rgb(455, 340),
    rgb(455, 490),
    brightest(460),
    brightest(540),
    // Background, top edge, and the outside of a rounded corner.
    rgb(60, 28),
    rgb(380, 28),
    rgb(184, 24),
  ]
}
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage()
    await page.context().setOffline(true)
    await page.setContent('<demogen-player scene="welcome"></demogen-player>'.repeat(2))
    await page.evaluate(() => {
      window.loaded = Promise.all(
        Array.from(
          document.querySelectorAll('demogen-player'),
          (player) =>
            new Promise((resolve) => {
              player.addEventListener('loadedmetadata', () => resolve('ready'), { once: true })
              player.addEventListener('error', (e) => resolve(String(e.detail)), { once: true })
            }),
        ),
      )
    })
    await page.addScriptTag({ path: '/samples/welcome.js' })
    assert.deepEqual(await page.evaluate(() => window.loaded), ['ready', 'ready'])
    for (const sample of samples) {
      await page.evaluate(async (t) => document.querySelector('demogen-player').seek(t), sample[0])
      if (sample[0] === 1600) {
        // A successful seek can still paint a blank video. Compare the frame interior
        // with the source scaled independently, clear of the overlay test card.
        const error = await page.evaluate(() => {
          const root = document.querySelector('demogen-player').shadowRoot
          const ref = document.createElement('canvas')
          ref.width = 576
          ref.height = 324
          const ctx = ref.getContext('2d')
          ctx.drawImage(root.querySelector('video'), 0, 0, 576, 324)
          const expected = ctx.getImageData(100, 70, 300, 140).data
          const actual = root.querySelector('canvas').getContext('2d').getImageData(1380, 110, 300, 140).data
          if (expected[3] !== 255) throw Error('Missing desktop frame')
          return actual.reduce((sum, v, i) => sum + Math.abs(v - expected[i]), 0) / actual.length
        })
        assert.ok(error < 3, `Unexpected framed desktop pixels in ${engine.name()}: ${error}`)
      }
      const crop = await page.evaluateHandle(() => ({
        bytes: document
          .querySelector('demogen-player')
          .shadowRoot.querySelector('canvas')
          .getContext('2d')
          .getImageData(1100, 20, 640, 640).data,
        stride: 4,
      }))
      check(engine.name(), sample, await crop.evaluate(probes))
      await crop.dispose()
    }
    assert.equal(
      await page.evaluate(() => {
        const player = document.querySelector('demogen-player')
        player.remove()
        return player.shadowRoot.querySelectorAll('video').length
      }),
      0,
    )
    console.log(engine.name(), 'overlay probes passed')
  } finally {
    await browser.close()
  }
}
for (const ext of ['mp4', 'webm']) {
  for (const sample of samples.slice(0, -1)) {
    const bytes = execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-ss',
        String((sample[0] - 1) / 1000),
        '-i',
        `/samples/welcome.${ext}`,
        '-frames:v',
        '1',
        '-vf',
        'crop=640:640:1100:20',
        '-pix_fmt',
        'rgb24',
        '-f',
        'rawvideo',
        '-',
      ],
      { maxBuffer: 2 * 1024 * 1024 },
    )
    assert.equal(bytes.length, 640 * 640 * 3)
    check(ext, sample, probes({ bytes, stride: 3 }))
  }
  console.log(ext, 'overlay probes passed')
}
