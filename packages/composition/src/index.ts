import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { type Composition, service, version } from '@demogen/core'
import { ms, type Plan } from '@demogen/scene'
import { archiveSchema } from './schema'

const mime: Record<string, string> = {
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
const marker = '/*DEMOGEN_DATA_V1*/'
export function atomic(path: string, data: Buffer | string) {
  const temp = path + '.' + randomUUID()
  writeFileSync(temp, data, { mode: 0o600 })
  renameSync(temp, path)
}
function validateLayouts(c: Composition) {
  let end = 0
  for (const l of c.layouts ?? []) {
    if (l.start < end - 0.001) throw Error('Screen layouts overlap at ' + l.start + 'ms')
    end = l.start + l.duration
    if (end > c.duration + 0.001) throw Error('Layout extends past the presentation')
    if (l.asset && !/^(image|video)\//.test(c.assets[l.asset]?.type ?? ''))
      throw Error('Invalid layout asset')
  }
}
export function compile(plan: Plan, dir: string): Composition {
  const meta = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'))
  if (meta.fingerprint !== plan.fingerprint || meta.version !== version)
    throw Error('Capture inputs changed. Run scene capture again')
  const events: Composition['events'] = meta.events
  const anchors = new Map(events.map((e) => [e.id, e.start]))
  anchors.set('start', 0)
  anchors.set('end', meta.duration)
  function position(value: number | string) {
    if (typeof value === 'number' || /^\d+(\.\d+)?m?s$/.test(value)) return ms(value)
    const [id, sign, delta] = value.split(/\s+/)
    const base = anchors.get(id)
    if (base === undefined) throw Error('Missing capture anchor ' + id)
    return base + (delta ? (sign === '+' ? 1 : -1) * ms(delta) : 0)
  }
  const { scene, theme } = plan
  const start = position(scene.trim?.start ?? 0),
    end = position(scene.trim?.end ?? 'end')
  if (!(start >= 0 && start < end && end <= meta.duration)) throw Error('Invalid trim range')
  const inserts = scene.layouts.filter((l) => l.pause ?? l.screen === false)
  const holds = [...scene.holds, ...inserts]
    .map((h) => ({ at: position(h.start), duration: ms(h.duration) }))
    .sort((a, b) => a.at - b.at)
  const clips: Composition['clips'] = []
  let from = start,
    duration = 0
  function append(at: number, span: number, freeze: boolean) {
    if (span > 0) {
      clips.push({ time: duration, start: at, duration: span, freeze })
      duration += span
    }
  }
  for (const h of holds) {
    if (h.at < from || h.at > end) throw Error('Hold outside trim')
    append(from, h.at - from, false)
    append(h.at, h.duration, true)
    from = h.at
  }
  append(from, end - from, false)
  const time = (v: string | number) => {
    const t = position(v)
    if (t < start || t > end) throw Error('Cue outside trim ' + v)
    return t - start + holds.filter((h) => h.at < t).reduce((s, h) => s + h.duration, 0)
  }
  const assets: Composition['assets'] = {}
  function add(path: string) {
    const ext = extname(path).toLowerCase()
    if (!mime[ext]) throw Error('Unsupported asset ' + ext)
    const bytes = readFileSync(path),
      hash = digest(bytes),
      id = hash + ext
    assets[id] = { hash, type: mime[ext], data: bytes.toString('base64') }
    return id
  }
  const source = add(join(dir, 'capture.webm'))
  const layers = scene.overlays.map((layer) => {
    const o = { ...theme, ...layer }
    const start = time(o.start),
      span = ms(o.duration)
    if (span <= 0 || start >= duration) throw Error('Empty overlay')
    return {
      kind: o.kind,
      start,
      duration: span,
      text: o.text,
      align: o.align,
      asset: o.asset ? add(plan.assets[o.asset]) : undefined,
      font: o.font ? add(plan.assets[o.font]) : undefined,
      x: o.x ?? 160,
      y: o.y ?? (o.kind === 'caption' ? 886 : 96),
      width: o.width ?? 1600,
      height: o.height ?? 116,
      size: o.size ?? 48,
      color: o.color ?? '#fff',
      background: o.background ?? 'rgba(20,30,48,0.93)',
      opacity: o.opacity ?? 1,
      fadeIn: ms(o.fadeIn ?? 0),
      fadeOut: ms(o.fadeOut ?? 0),
    }
  })
  const layouts: Composition['layouts'] = scene.layouts
    .map((l) => ({
      start: time(l.start),
      duration: ms(l.duration),
      fadeIn: ms(l.fadeIn ?? 0),
      fadeOut: ms(l.fadeOut ?? 0),
      background: l.background ?? '#000000',
      asset: l.asset ? add(plan.assets[l.asset]) : undefined,
      fit: l.fit ?? ('contain' as const),
      screen: l.screen,
    }))
    .sort((a, b) => a.start - b.start)
  const result: Composition = {
    version: 1,
    id: scene.id,
    width: 1920,
    height: 1080,
    fps: 30,
    duration,
    source,
    assets,
    layers,
    ...(layouts.length ? { layouts } : {}),
    events,
    clips,
    provenance: { version, capture: assets[source].hash },
    chapters: scene.chapters
      .map((c) => ({ title: c.title, time: time(c.start) }))
      .sort((a, b) => a.time - b.time),
  }
  validateLayouts(result)
  return result
}
export function extract(bytes: string): Composition {
  const offset = bytes.lastIndexOf(marker)
  const json =
    offset < 0
      ? bytes
      : bytes
          .slice(offset + marker.length)
          .trim()
          .replace(/\);$/, '')
  const parsed = archiveSchema.safeParse(JSON.parse(json))
  if (!parsed.success) throw Error('Invalid composition at ' + parsed.error.issues[0].path.join('.'))
  const c: Composition = parsed.data
  if (c.assets[c.source]?.type !== 'video/webm' || c.provenance.capture !== c.assets[c.source].hash)
    throw Error('Invalid capture')
  let cursor = 0
  for (const clip of c.clips) {
    if (Math.abs(cursor - clip.time) > 0.001) throw Error('Discontinuous composition')
    cursor += clip.duration
  }
  if (Math.abs(cursor - c.duration) > 0.001) throw Error('Inconsistent duration')
  validateLayouts(c)
  for (const layer of c.layers) {
    if (layer.start >= c.duration || (layer.font && c.assets[layer.font]?.type !== 'font/woff2'))
      throw Error('Invalid layer timing or font')
    if (layer.kind === 'image' || layer.kind === 'video') {
      if (!layer.asset || !c.assets[layer.asset]?.type.startsWith(layer.kind + '/'))
        throw Error('Invalid layer asset')
    } else if (!layer.text) throw Error('Missing layer text')
  }
  for (const [id, a] of Object.entries(c.assets)) {
    const ext = extname(id)
    if (
      !mime[ext] ||
      a.type !== mime[ext] ||
      id !== digest(Buffer.from(a.data, 'base64')) + ext ||
      a.hash !== id.slice(0, 64)
    )
      throw Error('Asset integrity failure')
  }
  return c
}
export function publish(c: Composition, dir: string, player: string, format: string) {
  mkdirSync(dir, { recursive: true })
  if (format === 'standalone') {
    const path = join(dir, c.id + '.js')
    const json = JSON.stringify(c).replaceAll('<', '\\u003c').replaceAll('/', '\\/')
    atomic(path, player + '\n;globalThis.Demogen.register(\n' + marker + json + ');')
    return path
  }
  const web = join(dir, 'web')
  mkdirSync(web, { recursive: true })
  const config = structuredClone(c)
  for (const [id, a] of Object.entries(config.assets)) {
    atomic(join(web, id), Buffer.from(a.data, 'base64'))
    a.data = ''
  }
  atomic(join(web, 'player.js'), player)
  atomic(join(web, 'manifest.json'), JSON.stringify(config))
  atomic(
    join(web, 'index.html'),
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Demo</title><script src="player.js"></script><demogen-player controls src="manifest.json"></demogen-player>',
  )
  return web
}
export const composition = service('composition', [], () => ({ compile, extract, publish }))
