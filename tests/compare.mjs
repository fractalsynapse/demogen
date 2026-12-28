// Run inside the desktop image. The only inputs are an existing trusted export directory and its scene id.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { chromium } from 'playwright-core'

const dir = process.argv[2]
const id = basename(dir)
const base = join(dir, id)
const c = JSON.parse(readFileSync(base + '.demogen', 'utf8'))
const frameAt = (t) =>
  Math.max(0, Math.min(Math.round((c.duration * c.fps) / 1000) - 1, Math.round((t * c.fps) / 1000)))
const frames = new Set([0, frameAt(c.duration - 100), ...c.chapters.map((x) => frameAt(x.time))])
for (const layer of [...c.layers, ...(c.layouts ?? [])]) {
  for (const dt of [layer.fadeIn / 2, layer.duration / 2, layer.duration - layer.fadeOut / 2]) {
    frames.add(frameAt(layer.start + dt))
  }
}
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.context().setOffline(true)
  await page.setContent('<demogen-player></demogen-player>')
  await page.addScriptTag({ path: base + '.js' })
  await page.evaluate(async (c) => document.querySelector('demogen-player').load(c), c)
  for (const frame of [...frames].sort((a, b) => a - b)) {
    const t = (frame * 1000) / c.fps
    const ref = await page.evaluate(async (t) => {
      const player = document.querySelector('demogen-player')
      await player.renderFrame(t)
      const canvas = document.createElement('canvas')
      canvas.width = 480
      canvas.height = 270
      const ctx = canvas.getContext('2d')
      ctx.drawImage(player.shadowRoot.querySelector('canvas'), 0, 0, 480, 270)
      return canvas.toDataURL('image/png').split(',')[1]
    }, t)
    const rgb = (args, input) =>
      execFileSync(
        'ffmpeg',
        [
          '-v',
          'error',
          ...args,
          '-frames:v',
          '1',
          '-vf',
          'scale=480:270:flags=bilinear',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-',
        ],
        { input },
      )
    const expected = rgb(['-i', 'pipe:0'], Buffer.from(ref, 'base64'))
    assert.equal(expected.length, 480 * 270 * 3)
    const result = { id, frame }
    for (const ext of ['mp4', 'webm']) {
      const actual = rgb(['-ss', String(Math.max(0, t - 1) / 1000), '-i', base + '.' + ext])
      assert.equal(actual.length, expected.length)
      const error = actual.reduce((sum, x, i) => sum + Math.abs(x - expected[i]), 0) / actual.length
      result[ext] = Number(error.toFixed(3))
      // Include canvas scaling, chroma subsampling and lossy codec variation.
      assert.ok(
        error < 8,
        'Large mean absolute channel error on ' + ext + ' at frame ' + frame + ': ' + error,
      )
    }
    console.log(JSON.stringify(result))
  }
} finally {
  await browser.close()
}
