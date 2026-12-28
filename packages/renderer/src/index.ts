import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { type Composition, service } from '@demogen/core'
import { chromium } from 'playwright-core'

type Mux = (
  c: Composition,
  picture: string,
  output: string,
  format: 'mp4' | 'webm',
  silent: boolean,
) => Promise<void>

async function render(format: 'mp4' | 'webm', silent: boolean, mux: Mux) {
  if (!['mp4', 'webm'].includes(format)) throw Error('Invalid encoding')
  const c: Composition = JSON.parse(readFileSync('/work/archive.json', 'utf8'))
  const frames = Math.max(1, Math.round((c.duration * c.fps) / 1000))
  const audio = !silent && !!c.narration?.length
  const captions = !!c.captions?.length
  const visual = { ...c, narration: undefined, captions: undefined }
  visual.assets = Object.fromEntries(Object.entries(c.assets).filter(([, a]) => !a.type.startsWith('audio/')))
  const path = '/work/movie.' + format
  const picture = audio || captions ? '/work/picture.' + format : path
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
    await page.context().setOffline(true)
    await page.setContent('<demogen-player></demogen-player>')
    await page.addScriptTag({ path: '/work/player.js' })
    await page.evaluate(async (c) => {
      await (document.querySelector('demogen-player') as any).load(c)
    }, visual)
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
        picture,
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
    if (audio || captions) await mux(c, picture, path, format, silent)
    const info = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], {
        encoding: 'utf8',
      }),
    )
    const stream = info.streams[0]
    if (
      info.streams.length !== 1 + Number(audio) + Number(captions) ||
      info.streams.filter((s: { codec_type: string }) => s.codec_type === 'audio').length !== Number(audio) ||
      info.streams.filter((s: { codec_type: string }) => s.codec_type === 'subtitle').length !==
        Number(captions) ||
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

export { narrationRenderer } from './narration'
export const renderer = service('renderer', ['narrationRenderer'], (ctx) => {
  const { mux }: { mux: Mux } = ctx.get('narrationRenderer')
  return { render: (format: 'mp4' | 'webm', silent: boolean) => render(format, silent, mux) }
})
