import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { type Composition, service } from '@demogen/core'
import { chromium } from 'playwright-core'
export async function render(format: 'mp4' | 'webm') {
  if (!['mp4', 'webm'].includes(format)) throw Error('Invalid encoding')
  const c: Composition = JSON.parse(readFileSync('/work/archive.json', 'utf8'))
  const frames = Math.round((c.duration * c.fps) / 1000)
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
    await page.context().setOffline(true)
    await page.setContent('<demogen-player></demogen-player>')
    await page.addScriptTag({ path: '/work/player.js' })
    await page.evaluate(async (c) => {
      await (document.querySelector('demogen-player') as any).load(c)
    }, c)
    const path = '/work/movie.' + format
    const codec =
      format === 'mp4'
        ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-movflags', '+faststart']
        : [
            '-c:v',
            'libvpx-vp9',
            '-deadline',
            'realtime',
            '-cpu-used',
            '5',
            '-row-mt',
            '1',
            '-crf',
            '23',
            '-b:v',
            '0',
          ]
    const encoder = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'image2pipe',
        '-framerate',
        '30',
        '-c:v',
        'mjpeg',
        '-i',
        'pipe:0',
        '-an',
        '-pix_fmt',
        'yuv420p',
        ...codec,
        path,
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    )
    const exit = once(encoder, 'close')
    encoder.stdin.on('error', () => {})
    try {
      for (let i = 0; i < frames; i++) {
        const data = await page.evaluate(
          async (t) => {
            const el = document.querySelector('demogen-player') as any
            await el.renderFrame(t)
            return el.shadowRoot.querySelector('canvas').toDataURL('image/jpeg', 0.98).split(',')[1] as string
          },
          (i * 1000) / c.fps,
        )
        if (encoder.exitCode !== null) throw Error('Encoder closed prematurely')
        if (!encoder.stdin.write(Buffer.from(data, 'base64')))
          await Promise.race([once(encoder.stdin, 'drain'), exit])
      }
      encoder.stdin.end()
      if ((await exit)[0] !== 0) throw Error('Encoding failed')
    } finally {
      if (encoder.exitCode === null) encoder.kill()
    }
    const info = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], {
        encoding: 'utf8',
      }),
    )
    const stream = info.streams[0]
    if (
      info.streams.length !== 1 ||
      stream.width !== 1920 ||
      stream.height !== 1080 ||
      stream.avg_frame_rate !== '30/1' ||
      Math.abs(Number(info.format.duration) * 1000 - c.duration) > 1000 / 30
    )
      throw Error('Invalid video geometry, timing or streams')
  } finally {
    await browser.close()
  }
}
export const renderer = service('renderer', [], () => ({ render }))
