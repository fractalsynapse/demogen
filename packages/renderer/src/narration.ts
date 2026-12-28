import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { promisify } from 'node:util'
import { type Composition, service, webVtt } from '@demogen/core'

const exec = promisify(execFile)

async function mux(c: Composition, picture: string, output: string, format: 'mp4' | 'webm', silent: boolean) {
  const audio = silent ? [] : (c.narration ?? [])
  const captions = c.captions ?? []
  const inputs = ['-i', picture]
  const tracks = ['-map', '0:v:0', '-c:v', 'copy']
  const paths = new Map<string, string>()
  for (const { asset } of audio) {
    let path = paths.get(asset)
    if (!path) {
      const extension = extname(asset)
      if (!['.wav', '.mp3', '.m4a'].includes(extension)) throw Error('Unsupported narration audio format')
      path = '/work/voice-' + paths.size + extension
      writeFileSync(path, Buffer.from(c.assets[asset].data, 'base64'))
      paths.set(asset, path)
    }
    // Each cue needs an independent demuxer when it reuses a recording.
    inputs.push('-i', path)
  }
  if (audio.length) {
    const filters = audio.map(
      ({ start, duration }, index) =>
        '[' +
        (index + 1) +
        ':a:0]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=mono,' +
        'atrim=duration=' +
        duration / 1000 +
        ',asetpts=PTS-STARTPTS,adelay=' +
        Math.round(start * 48) +
        'S:all=1[voice' +
        index +
        ']',
    )
    const labels = audio.map((_, index) => '[voice' + index + ']').join('')
    filters.push(
      labels +
        'amix=inputs=' +
        audio.length +
        ':normalize=0,apad,atrim=duration=' +
        c.duration / 1000 +
        '[narration]',
    )
    tracks.push(
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[narration]',
      '-c:a',
      format === 'mp4' ? 'aac' : 'libopus',
      '-b:a',
      '112k',
    )
  }
  if (captions.length) {
    writeFileSync('/work/captions.vtt', webVtt(captions))
    inputs.push('-i', '/work/captions.vtt')
    tracks.push(
      '-map',
      String(audio.length + 1) + ':s:0',
      '-c:s',
      format === 'mp4' ? 'mov_text' : 'webvtt',
      '-disposition:s:0',
      '0',
    )
  }
  await exec('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    ...inputs,
    ...tracks,
    ...(format === 'mp4' ? ['-movflags', '+faststart'] : []),
    output,
  ])
}

export const narrationRenderer = service('narrationRenderer', [], () => ({ mux }))
