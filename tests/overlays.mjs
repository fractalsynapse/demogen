// Run in the network-isolated desktop image against the installed CLI's welcome export.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium, firefox, webkit } from 'playwright-core'

// An independent pixel oracle catches errors shared by the renderer and the player.
// The black card is at (1100,280). The first inset turns blue inside a source hold.
// Its second instance should still be green. Seek backwards and revisit each boundary.
const samples = [
  [1600, 204, 'blue', 'green'],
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
  for (const peak of pixels.slice(4)) assert.ok(peak > 200, `${label} missing lettering at ${time} ms`)
}
// Both raw RGB and canvas RGBA use the same 640 by 380 crop.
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
  return [rgb(95, 60), rgb(216, 110), rgb(455, 80), rgb(455, 230), brightest(200), brightest(280)]
}
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage()
    await page.context().setOffline(true)
    await page.setContent('<demogen-player scene="welcome"></demogen-player>')
    await page.evaluate(() => {
      document.addEventListener(
        'loadedmetadata',
        (e) => {
          if (e.target.localName === 'demogen-player') window.ready = true
        },
        true,
      )
    })
    await page.addScriptTag({ path: '/samples/welcome.js' })
    await page.waitForFunction(() => window.ready)
    for (const sample of samples) {
      await page.evaluate(async (t) => document.querySelector('demogen-player').seek(t), sample[0])
      // The unobstructed desktop must have painted even on the first direct seek.
      assert.equal(
        await page.evaluate(
          () =>
            document
              .querySelector('demogen-player')
              .shadowRoot.querySelector('canvas')
              .getContext('2d')
              .getImageData(40, 40, 1, 1).data[3],
        ),
        255,
      )
      const crop = await page.evaluateHandle(() => ({
        bytes: document
          .querySelector('demogen-player')
          .shadowRoot.querySelector('canvas')
          .getContext('2d')
          .getImageData(1100, 280, 640, 380).data,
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
    const bytes = execFileSync('ffmpeg', [
      '-v',
      'error',
      '-ss',
      String((sample[0] - 1) / 1000),
      '-i',
      `/samples/welcome.${ext}`,
      '-frames:v',
      '1',
      '-vf',
      'crop=640:380:1100:280',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-',
    ])
    assert.equal(bytes.length, 640 * 380 * 3)
    check(ext, sample, probes({ bytes, stride: 3 }))
  }
  console.log(ext, 'overlay probes passed')
}
