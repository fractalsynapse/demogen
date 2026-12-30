import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { type Composition, type Keyframe, type Layer, service, version, webVtt } from '@demogen/core'
import { generatedVoice, matchDialogue } from '@demogen/narration'
import { chapterMoves, identifier, ms, type Plan } from '@demogen/scene'
import { z } from 'zod'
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
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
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
  for (const [index, l] of (c.layouts ?? []).entries()) {
    if (l.start < end - 0.001) throw Error('Screen layouts overlap at ' + l.start + 'ms')
    end = l.start + l.duration
    if (end > c.duration + 0.001) throw Error('Layout extends past the presentation')
    if (l.asset && !/^(image|video)\//.test(c.assets[l.asset]?.type ?? ''))
      throw Error('Invalid layout asset')
    if (!c.source && l.screen) throw Error('A screen frame requires a capture')
    if (l.transition) {
      const previous = c.layouts?.[index - 1]
      const isVideo = (asset?: string) => asset && c.assets[asset]?.type.startsWith('video/')
      if (
        c.source ||
        !previous ||
        Math.abs(previous.start + previous.duration - l.start) > 0.001 ||
        isVideo(l.asset) ||
        isVideo(previous.asset) ||
        l.fadeIn ||
        previous.fadeOut ||
        l.transition.duration > l.duration
      )
        throw Error(
          'Backdrop transition requires adjacent static composition layouts with no fades at the join',
        )
    }
  }
}
function validateTrack(cues: { start: number; duration: number }[], duration: number, name: string) {
  let end = 0
  for (const cue of cues) {
    if (cue.start < end - 0.001) throw Error(name + ' cues overlap at ' + cue.start + 'ms')
    end = cue.start + cue.duration
    if (end > duration + 0.001) throw Error(name + ' cue extends past the presentation')
  }
}

function validateNarration(c: Composition) {
  validateTrack(c.narration ?? [], c.duration, 'Narration')
  validateTrack(c.captions ?? [], c.duration, 'Caption')
  for (const cue of c.narration ?? []) {
    if (!c.assets[cue.asset]?.type.startsWith('audio/')) throw Error('Invalid narration audio asset')
  }
}

function clock(total: number, events: Composition['events']) {
  const anchors = new Map(events.map((e) => [e.id, e.start]))
  anchors.set('start', 0)
  anchors.set('end', total)
  return (value: number | string) => {
    const t = resolveAnchor(value, anchors)
    if (t === undefined) throw Error('Missing capture anchor ' + value)
    return t
  }
}

function resolveAnchor(value: number | string, anchors: Map<string, number>) {
  if (typeof value === 'number' || /^\d+(\.\d+)?m?s$/.test(value)) return ms(value)
  const [id, sign, delta] = value.split(/\s+/)
  const base = anchors.get(id)
  return base === undefined ? undefined : base + (delta ? (sign === '+' ? 1 : -1) * ms(delta) : 0)
}

const sourceMarkers = z
  .object({
    duration: z.number().positive(),
    events: z.array(
      z.object({
        id: identifier,
        action: z.string(),
        start: z.number().nonnegative(),
        end: z.number().nonnegative(),
      }),
    ),
  })
  .refine(({ duration, events }) => {
    const ids = new Set(['start', 'end'])
    return events.every((event) => {
      if (ids.has(event.id) || event.start > event.end || event.end > duration + 0.001) return false
      ids.add(event.id)
      return true
    })
  }, 'Source markers must be unique and inside the footage')

function compileShot(
  plan: Plan,
  shot: NonNullable<Plan['scene']['overlays'][number]['shot']>,
): NonNullable<Layer['shot']> {
  const source =
    shot.markers && sourceMarkers.parse(JSON.parse(readFileSync(plan.assets[shot.markers], 'utf8')))
  const start = source
    ? clock(source.duration, source.events)(shot.start ?? 0)
    : resolveAnchor(shot.start ?? 0, new Map())
  const duration = shot.duration === undefined ? undefined : ms(shot.duration)
  if (start === undefined) throw Error('Named shot start requires source markers')
  if (
    start < 0 ||
    (source && (start >= source.duration || start + (duration ?? 0) > source.duration + 0.001))
  )
    throw Error('Shot falls outside its source footage')
  return {
    start,
    ...(duration === undefined ? {} : { duration }),
    ...(shot.reframes
      ? {
          reframes: shot.reframes.map((frame) => ({
            ...frame,
            at: ms(frame.at),
            easing: frame.easing ?? 'linear',
          })),
        }
      : {}),
  }
}

function validateEditorial(c: Composition) {
  const beats = new Set<string>()
  for (const beat of c.beats ?? []) {
    if (beats.has(beat.id) || beat.time >= c.duration)
      throw Error('Invalid or repeated story beat ' + beat.id)
    beats.add(beat.id)
  }
  const layers = new Map<string, Layer>()
  for (const camera of Object.values(c.cameras ?? {})) {
    if (
      camera.animation.some(
        (frame, i, frames) =>
          frame.at + camera.start > c.duration + 0.001 ||
          (i === 0 ? frame.at !== 0 : frame.at <= frames[i - 1].at),
      )
    )
      throw Error('Invalid camera keyframe timing')
  }
  for (const layer of c.layers) {
    if (layer.group && (!c.cameras || !Object.hasOwn(c.cameras, layer.group)))
      throw Error('Undefined camera group ' + layer.group)
    if (layer.id) {
      if (layers.has(layer.id)) throw Error('Duplicate layer ' + layer.id)
      layers.set(layer.id, layer)
    }
    if ((layer.kind === 'path') !== !!layer.stroke || (layer.kind === 'path' && layer.asset))
      throw Error('Invalid layer path')
    if (layer.shot && layer.kind !== 'video') throw Error('Only video layers can define a shot')
    if (
      layer.shot?.reframes?.some(
        (frame, i, frames) =>
          frame.at > layer.duration || (i === 0 ? frame.at !== 0 : frame.at <= frames[i - 1].at),
      )
    )
      throw Error('Invalid reframe timing')
  }
  for (const layer of c.layers) {
    const ports = layer.stroke?.points.filter((point) => point.layer !== undefined) ?? []
    if (ports.length && layer.animation?.some(({ x, y, scale, rotate }) => x || y || scale !== 1 || rotate))
      throw Error('Attached paths take their position from their ports')
    for (const { layer: name } of ports) {
      const node = layers.get(name!)
      if (!node || node.kind === 'path' || node.follow || node.group !== layer.group)
        throw Error('Invalid connector port ' + name + '. Use a node in the same camera group')
    }
    if (layer.follow) {
      const path = layers.get(layer.follow.path)
      if (layer.kind === 'path' || !path?.stroke || path.group !== layer.group)
        throw Error('Invalid follow path ' + layer.follow.path + '. Use a path in the same camera group')
      if (
        layer.follow.keyframes.some(
          (frame, i, frames) =>
            frame.at < 0 || frame.at > layer.duration || (i > 0 && frame.at <= frames[i - 1].at),
        )
      )
        throw Error('Follow keyframes must increase and fit the layer duration')
    }
  }
}

function timeline(plan: Plan, dir?: string) {
  if (!plan.env) {
    const duration = ms(plan.scene.duration)
    const position = clock(duration, [])
    return {
      duration,
      events: [],
      clips: [],
      time(value: number | string) {
        const t = position(value)
        if (t < 0 || t > duration) throw Error('Cue outside composition duration: ' + value)
        return t
      },
    }
  }
  if (!dir) throw Error('Run scene capture ' + plan.scene.id + ' first')
  const meta = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'))
  if (meta.fingerprint !== plan.fingerprint || meta.version !== version)
    throw Error('Capture inputs changed. Run scene capture again')
  const events: Composition['events'] = meta.events
  const position = clock(meta.duration, events)
  const { scene } = plan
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
  return {
    clips,
    duration,
    events,
    time(value: number | string) {
      const t = position(value)
      if (t < start || t > end) throw Error('Cue outside trim ' + value)
      return t - start + holds.filter((h) => h.at < t).reduce((s, h) => s + h.duration, 0)
    },
  }
}

const rest: Keyframe = { at: 0, x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, reveal: 1, easing: 'linear' }

function keyframes(frames: NonNullable<Plan['scene']['overlays'][number]['animation']>) {
  let previous = rest
  const result = ms(frames[0].at) ? [previous] : []
  for (const frame of frames) {
    previous = { ...previous, ...frame, at: ms(frame.at), easing: frame.easing ?? 'linear' }
    result.push(previous)
  }
  return result
}

function chapterKeyframes(
  layer: Plan['scene']['overlays'][number],
  moves: ReturnType<typeof chapterMoves>,
  start: number,
  lifetime: number,
  time: (value: string | number) => number,
) {
  const entries = (moves.get(layer.id ?? '') ?? [])
    .map((move) => ({ ...move, at: time(move.start) - start }))
    .sort((a, b) => a.at - b.at)
  if (!layer.initialPose && !entries.length) return undefined

  let previous: Keyframe = { ...rest, ...layer.poses?.[layer.initialPose ?? ''] }
  const frames = [previous]
  for (const move of entries) {
    const requested = Math.max(0, move.at)
    const end = Math.min(lifetime, move.at + ms(move.duration))
    const context = `chapter "${move.chapter}" on layer "${layer.id}"`
    if (move.at < -0.001 || move.at + ms(move.duration) > lifetime + 0.001 || end <= requested)
      throw Error(`Transition for ${context} falls outside the layer lifetime`)
    // Touching windows can differ by a few floating-point units after retiming.
    if (requested < previous.at - 1e-7 || end <= previous.at)
      throw Error(`Overlapping transition for ${context}`)
    const at = Math.max(requested, previous.at)
    if (at > previous.at) frames.push({ ...previous, at })
    previous = { ...rest, ...move.pose, at: end, easing: move.easing ?? 'ease-in-out' }
    frames.push(previous)
  }
  return frames
}

export function compile(plan: Plan, dir?: string, checkOnly = false): Composition {
  const { scene, theme } = plan
  const { clips, duration, events, time: captureTime } = timeline(plan, dir)
  const beats = scene.beats
    .map(({ at, ...beat }) => ({ ...beat, time: ms(at) }))
    .sort((a, b) => a.time - b.time)
  const anchors = new Map(beats.map((beat) => [beat.id, beat.time]))
  const time = (value: string | number) => {
    // A bare numeric time in a captured scene retains its source-clock semantics.
    const t =
      typeof value === 'string' && anchors.has(value.split(/\s+/)[0])
        ? resolveAnchor(value, anchors)
        : undefined
    if (t === undefined) return captureTime(value)
    if (t < 0 || t > duration) throw Error('Cue outside presentation: ' + value)
    return t
  }
  const assets: Composition['assets'] = {}
  function add(path: string, dialogueDuration?: number) {
    const ext = extname(path).toLowerCase()
    if (!mime[ext]) throw Error('Unsupported asset ' + ext)
    let bytes = readFileSync(path)
    if (scene.dialogueLevel !== undefined && dialogueDuration !== undefined) {
      if (ext !== '.wav') throw Error('Dialogue matching requires 16-bit PCM WAV narration')
      bytes = matchDialogue(bytes, dialogueDuration, scene.dialogueLevel)
    }
    const hash = digest(bytes),
      id = hash + ext
    assets[id] = { hash, type: mime[ext], data: bytes.toString('base64') }
    return id
  }
  const source = plan.env && dir ? add(join(dir, 'capture.webm')) : undefined
  const windows = scene.narration
    .map((cue) => ({ start: time(cue.start), duration: ms(cue.duration), cue }))
    .sort((a, b) => a.start - b.start)
  validateTrack(windows, duration, 'Narration')
  const narration: NonNullable<Composition['narration']> = []
  const phraseCaptions: NonNullable<Composition['captions']> = []
  for (const { cue, start, duration: span } of windows) {
    const generated = 'voice' in cue && !checkOnly ? generatedVoice(plan, cue) : undefined
    const length = generated?.duration ?? span
    const path = 'asset' in cue ? plan.assets[cue.asset] : generated?.path
    if (path) narration.push({ start, duration: length, asset: add(path, length) })
    if (cue.id) anchors.set(cue.id, start)
    if (cue.phrases) {
      const phrases = cue.phrases.map((phrase) => ({
        id: phrase.id,
        start: ms(phrase.at),
        duration: ms(phrase.duration),
        text: phrase.text,
      }))
      validateTrack(phrases, length, 'Narration phrase')
      for (const { id, start: offset, ...phrase } of phrases) {
        anchors.set(id, start + offset)
        phraseCaptions.push({ ...phrase, start: start + offset })
      }
    } else if ('voice' in cue) phraseCaptions.push({ start, duration: length, text: cue.text })
  }
  const cameras = Object.fromEntries(
    Object.entries(scene.cameras).map(([name, camera]) => [
      name,
      {
        start: time(camera.start),
        animation: keyframes(camera.animation).map(({ at, x, y, scale, easing }) => ({
          at,
          x,
          y,
          scale,
          easing,
        })),
      },
    ]),
  )
  const moves = chapterMoves(scene)
  const layers = scene.overlays.map((layer) => {
    const o = { ...theme, ...layer }
    const start = time(o.start),
      span = ms(o.duration)
    if (span <= 0 || start >= duration) throw Error('Empty overlay')
    if (!source && start + span > duration + 0.001)
      throw Error('Overlay extends past the composition duration')
    const width = o.width ?? 1600
    const height = o.height ?? 116
    const focus = o.focus && scene.focusPoints[o.focus.anchor]
    const animation = o.animation
      ? keyframes(o.animation)
      : chapterKeyframes(o, moves, start, Math.min(span, duration - start), time)
    return {
      kind: o.kind,
      ...(o.id ? { id: o.id } : {}),
      ...(o.group ? { group: o.group } : {}),
      start,
      duration: span,
      text: o.text,
      align: o.align,
      asset: o.asset ? add(plan.assets[o.asset]) : undefined,
      font: o.font ? add(plan.assets[o.font]) : undefined,
      x: focus ? focus.x - width * (o.focus?.point?.x ?? 0.5) : (o.x ?? 160),
      y: focus ? focus.y - height * (o.focus?.point?.y ?? 0.5) : (o.y ?? (o.kind === 'caption' ? 886 : 96)),
      width,
      height,
      size: o.size ?? 48,
      color: o.color ?? '#fff',
      background: o.background ?? 'rgba(20,30,48,0.93)',
      opacity: o.opacity ?? 1,
      fadeIn: ms(o.fadeIn ?? 0),
      fadeOut: ms(o.fadeOut ?? 0),
      ...(animation ? { animation } : {}),
      ...(o.shot ? { shot: compileShot(plan, o.shot) } : {}),
      ...(o.stroke ? { stroke: o.stroke } : {}),
      ...(o.follow
        ? {
            follow: {
              path: o.follow.path,
              keyframes: o.follow.keyframes.map((frame) => ({
                at: time(frame.at) - start,
                progress: frame.progress,
                easing: frame.easing ?? 'linear',
              })),
            },
          }
        : {}),
    }
  })
  const layouts: Composition['layouts'] = scene.layouts
    .map((l) => ({
      start: source ? captureTime(l.start) : time(l.start),
      duration: ms(l.duration),
      fadeIn: ms(l.fadeIn ?? 0),
      fadeOut: ms(l.fadeOut ?? 0),
      background: l.background ?? (scene.mode === 'composition' ? scene.background : '#000000'),
      asset: l.asset ? add(plan.assets[l.asset]) : undefined,
      fit: l.fit ?? ('contain' as const),
      screen: l.screen,
      ...('transition' in l && l.transition
        ? {
            transition: {
              kind: l.transition.kind,
              duration: ms(l.transition.duration),
              easing: l.transition.easing ?? ('ease-in-out' as const),
            },
          }
        : {}),
    }))
    .sort((a, b) => a.start - b.start)
  const captions = scene.captions.map((cue) => ({
    start: time(cue.start),
    duration: ms(cue.duration),
    text: cue.text,
  }))
  captions.push(...phraseCaptions)
  captions.sort((a, b) => a.start - b.start)
  const result: Composition = {
    version: 1,
    id: scene.id,
    width: 1920,
    height: 1080,
    fps: 30,
    duration,
    ...(source ? { source } : {}),
    ...(scene.mode === 'composition' ? { background: scene.background } : {}),
    assets,
    layers,
    ...(beats.length ? { beats } : {}),
    ...(Object.keys(cameras).length ? { cameras } : {}),
    ...(narration.length ? { narration } : {}),
    ...(captions.length ? { captions } : {}),
    ...(layouts.length ? { layouts } : {}),
    events,
    clips,
    provenance: source ? { version, capture: assets[source].hash } : { version },
    chapters: scene.chapters
      .map((c) => ({ title: c.title, time: time(c.start) }))
      .sort((a, b) => a.time - b.time),
  }
  validateLayouts(result)
  validateNarration(result)
  validateEditorial(result)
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
  if (c.source) {
    if (c.assets[c.source]?.type !== 'video/webm' || c.provenance.capture !== c.assets[c.source].hash)
      throw Error('Invalid capture')
    let cursor = 0
    for (const clip of c.clips) {
      if (Math.abs(cursor - clip.time) > 0.001) throw Error('Discontinuous composition')
      cursor += clip.duration
    }
    if (Math.abs(cursor - c.duration) > 0.001) throw Error('Inconsistent duration')
  } else if (!c.background || c.clips.length || c.events.length || c.provenance.capture) {
    throw Error('Invalid composition-only archive background or capture metadata')
  }
  validateLayouts(c)
  validateNarration(c)
  validateEditorial(c)
  for (const layer of c.layers) {
    if (layer.start >= c.duration || (layer.font && c.assets[layer.font]?.type !== 'font/woff2'))
      throw Error('Invalid layer timing or font')
    if (!c.source && layer.start + layer.duration > c.duration + 0.001)
      throw Error('Overlay extends past the composition duration')
    if (
      layer.animation?.some(
        (frame, i, frames) =>
          frame.at > layer.duration || (i === 0 ? frame.at !== 0 : frame.at <= frames[i - 1].at),
      )
    )
      throw Error('Invalid animation keyframe timing')
    if (layer.kind === 'image' || layer.kind === 'video') {
      if (!layer.asset || !c.assets[layer.asset]?.type.startsWith(layer.kind + '/'))
        throw Error('Invalid layer asset')
    } else if (layer.kind !== 'path' && !layer.text) throw Error('Missing layer text')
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
  if (c.captions?.length) atomic(join(web, 'captions.vtt'), webVtt(c.captions))
  atomic(
    join(web, 'index.html'),
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Demo</title><script src="player.js"></script><demogen-player controls src="manifest.json"></demogen-player>',
  )
  return web
}
export const composition = service('composition', [], () => ({ compile, extract, publish }))
