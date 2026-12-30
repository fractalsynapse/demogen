import { service } from '@demogen/core'
import { z } from 'zod'
export const identifier = z.string().regex(/^[a-zA-Z0-9][\w-]*$/)
const file = z.string().min(1)
const duration = z.union([z.number().nonnegative(), z.string().regex(/^\d+(?:\.\d+)?(?:ms|s)$/)])
export function ms(t: number | string) {
  return typeof t === 'number' ? t : parseFloat(t) * (t.endsWith('ms') ? 1 : 1000)
}
const positiveDuration = duration.refine((value) => ms(value) > 0, 'Expected a positive duration')
const unit = z.number().min(0).max(1)
export const easing = z.enum(['linear', 'ease-in', 'ease-out', 'ease-in-out'])
export const transitionKind = z.enum(['dissolve', 'wipe-left', 'wipe-right', 'slide-left', 'slide-right'])
const motion = z.strictObject({
  at: duration,
  x: z.number().optional(),
  y: z.number().optional(),
  scale: z.number().positive().optional(),
  rotate: z.number().optional(),
  opacity: unit.optional(),
  reveal: unit.optional(),
  easing: easing.optional(),
})
const pose = motion.omit({ at: true, easing: true })
const transition = z.strictObject({
  kind: transitionKind,
  duration: positiveDuration,
  easing: easing.optional(),
})
const time = z.union([duration, z.string().regex(/^[\w-]+(?:\s+[+-]\s+\d+(?:\.\d+)?(?:ms|s))?$/)])
const chapterTransition = z.strictObject({
  start: time.optional(),
  duration: positiveDuration,
  easing: easing.optional(),
  poses: z
    .record(identifier, identifier)
    .refine((targets) => Object.keys(targets).length > 0, 'Choose at least one layer pose'),
})
export const normalizedPoint = z.strictObject({ x: unit, y: unit })
export const cropFields = { x: unit, y: unit, width: unit.positive(), height: unit.positive() }
export const cropFits = ({ x, y, width, height }: z.infer<z.ZodObject<typeof cropFields>>) =>
  x + width <= 1.000001 && y + height <= 1.000001
const reframe = z
  .strictObject({ ...cropFields, at: duration, easing: easing.optional() })
  .refine(cropFits, 'Crop must fit within the source frame')
const shot = z.strictObject({
  start: time.optional(),
  duration: positiveDuration.optional(),
  markers: file.regex(/\.json$/i).optional(),
  reframes: z.array(reframe).min(1).optional(),
})
export const stroke = z.strictObject({
  points: z
    .array(normalizedPoint.extend({ layer: identifier.optional() }))
    .min(2)
    .max(256),
  width: z.number().positive(),
})
export const followKeyframeFields = { progress: unit, easing }
const locator = {
  role: z.string().optional(),
  name: z.string().optional(),
  label: z.string().optional(),
  text: z.string().optional(),
  css: z.string().optional(),
  testId: z.string().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  index: z.number().int().nonnegative().optional(),
}
function target<T extends z.ZodRawShape>(extras: T) {
  return z.strictObject({ ...locator, ...extras }).refine((v) => {
    const t = v as Target
    return (
      [t.role, t.label, t.text, t.css, t.testId, t.x !== undefined && t.y !== undefined].filter(Boolean)
        .length === 1
    )
  }, 'Provide exactly one target, by role, label, text, css, testId or x/y')
}
export type Target = z.infer<z.ZodObject<typeof locator>>
const element = target({})
const styles = {
  color: z.string().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  background: z.string().optional(),
  size: z.number().positive().optional(),
  font: file.optional(),
}
const overlay = z
  .strictObject({
    kind: z.enum(['text', 'caption', 'image', 'video', 'path']),
    id: identifier.optional(),
    group: identifier.optional(),
    text: z.string().optional(),
    asset: file.optional(),
    start: time,
    duration: positiveDuration,
    animation: z.array(motion).min(1).optional(),
    poses: z.record(identifier, pose).optional(),
    initialPose: identifier.optional(),
    shot: shot.optional(),
    stroke: stroke.optional(),
    follow: z
      .strictObject({
        path: identifier,
        keyframes: z
          .array(
            z.strictObject({
              ...followKeyframeFields,
              at: time,
              easing: easing.optional(),
            }),
          )
          .min(2),
      })
      .optional(),
    focus: z.strictObject({ anchor: identifier, point: normalizedPoint.optional() }).optional(),
    fadeIn: duration.optional(),
    fadeOut: duration.optional(),
    opacity: z.number().min(0).max(1).optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
    ...styles,
  })
  .refine((o) => {
    if (o.kind === 'path') return !!o.stroke && !o.asset
    return !o.stroke && (['image', 'video'].includes(o.kind) ? !!o.asset : !!o.text)
  }, 'Layer requires the matching text, asset or path stroke')
  .refine(({ kind, shot }) => !shot || kind === 'video', 'Only video layers can define a shot')
  .refine(({ poses, id, animation }) => !poses || (!!id && !animation), {
    path: ['poses'],
    message: 'Named poses require a layer ID and replace local animation',
  })
  .refine(
    ({ poses, initialPose }) => !initialPose || (poses !== undefined && Object.hasOwn(poses, initialPose)),
    {
      path: ['initialPose'],
      message: 'Initial pose must name a declared layer pose',
    },
  )
  .refine(
    ({ shot, duration }) =>
      shot?.reframes?.every(
        (frame, i, frames) =>
          ms(frame.at) <= ms(duration) &&
          (i === 0 ? ms(frame.at) === 0 : ms(frame.at) > ms(frames[i - 1].at)),
      ) ?? true,
    {
      path: ['shot', 'reframes'],
      message: 'Reframes must start at zero, increase and fit the layer duration',
    },
  )
  .refine(
    ({ animation, duration }) =>
      animation?.every(
        (frame, i) => ms(frame.at) <= ms(duration) && (i === 0 || ms(frame.at) > ms(animation[i - 1].at)),
      ) ?? true,
    { path: ['animation'], message: 'Keyframe times must increase and fit the layer duration' },
  )
export const solid = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a six-digit hex color')
export const screen = z.union([
  z.literal(false),
  z
    .strictObject({
      x: z.number().nonnegative().optional(),
      y: z.number().nonnegative().optional(),
      width: z.number().positive().max(1920),
      height: z.number().positive().max(1080).optional(),
      radius: z.number().nonnegative().optional(),
      border: z.number().nonnegative().optional(),
      borderColor: solid.optional(),
    })
    .refine((f) => {
      const h = f.height ?? (f.width * 9) / 16
      return (
        (f.x ?? 0) + f.width <= 1920 &&
        (f.y ?? 0) + h <= 1080 &&
        (f.border ?? 0) * 2 < (Math.min(f.width, (h * 16) / 9) * 9) / 16
      )
    }, 'Screen frame must fit the canvas and leave space inside the border'),
])
const layout = z.strictObject({
  start: time,
  duration: positiveDuration,
  background: solid.optional(),
  asset: z
    .string()
    .regex(/\.(svg|png|jpg|jpeg|webp|mp4|webm)$/i)
    .optional(),
  fit: z.enum(['contain', 'cover']).optional(),
  screen,
  pause: z.boolean().optional(),
  fadeIn: duration.optional(),
  fadeOut: duration.optional(),
  transition: transition.optional(),
})
const actions = {
  navigate: file,
  back: z.literal(true),
  forward: z.literal(true),
  reload: z.literal(true),
  click: element,
  doubleClick: element,
  hover: element,
  move: element,
  check: element,
  uncheck: element,
  drag: z.strictObject({ from: element, to: element }),
  type: target({ value: z.string() }),
  select: target({ option: file }),
  upload: target({ file }),
  download: target({ saveAs: z.string().regex(/^[\w-][\w. -]*$/), expect: file.optional() }),
  waitFor: element,
  assert: element,
  scroll: z.number().int(),
  scrollTo: element,
  press: file,
  shortcut: file,
  hold: duration,
  frame: z.union([element, z.literal('main')]),
  window: z.number().int().nonnegative(),
  dialog: z.enum(['accept', 'dismiss']),
}
const step = z
  .strictObject({
    id: identifier.optional(),
    ...Object.fromEntries(Object.entries(actions).map(([k, v]) => [k, v.optional()])),
  } as { id: z.ZodOptional<typeof identifier> } & {
    [K in keyof typeof actions]: z.ZodOptional<(typeof actions)[K]>
  })
  .refine((s) => Object.keys(s).filter((k) => k !== 'id').length === 1, 'One action per step')
const v = z.literal(1)
const pace = z.strictObject({
  move: duration.optional(),
  typing: duration.optional(),
  pause: duration.optional(),
  hover: duration.optional(),
  seed: z.number().int().optional(),
})
const captionText = z.string().trim().min(1).max(4000)
const cue = { start: time, duration: positiveDuration }
export const storyStatus = z.enum(['demonstrated', 'illustrative', 'rollout-dependent'])
const voiceEdit = {
  id: identifier.optional(),
  phrases: z
    .array(
      z.strictObject({
        id: identifier,
        at: duration,
        duration: positiveDuration,
        text: captionText,
      }),
    )
    .min(1)
    .optional(),
}
const narrationCue = z.union([
  z.strictObject({ ...cue, ...voiceEdit, asset: file.regex(/\.(wav|mp3|m4a)$/i) }),
  z.strictObject({
    ...cue,
    ...voiceEdit,
    voice: identifier,
    text: captionText,
    speech: captionText.optional(),
  }),
])
const presentation = {
  version: v,
  id: identifier,
  title: file.optional(),
  theme: identifier.optional(),
  beats: z
    .array(
      z.strictObject({
        id: identifier,
        at: duration,
        status: storyStatus,
        claim: captionText,
        evidence: captionText,
      }),
    )
    .default([]),
  focusPoints: z
    .record(
      identifier,
      z.strictObject({
        x: z.number().min(0).max(1920),
        y: z.number().min(0).max(1080),
      }),
    )
    .default({}),
  cameras: z
    .record(
      identifier,
      z.strictObject({
        start: time,
        animation: z.array(motion.pick({ at: true, x: true, y: true, scale: true, easing: true })).min(1),
      }),
    )
    .default({}),
  overlays: z.array(overlay).default([]),
  narration: z.array(narrationCue).default([]),
  dialogueLevel: z.number().min(-36).max(-12).optional(),
  captions: z.array(z.strictObject({ ...cue, text: captionText })).default([]),
  chapters: z
    .array(
      z.strictObject({
        title: file,
        start: time,
        transitions: z.array(chapterTransition).optional(),
      }),
    )
    .default([]),
}
const captureScene = z.strictObject({
  ...presentation,
  mode: z.literal('capture').optional(),
  environment: identifier.optional(),
  user: identifier.optional(),
  steps: z.array(step).min(1),
  layouts: z.array(layout.omit({ transition: true })).default([]),
  holds: z.array(z.strictObject({ start: time, duration })).default([]),
  trim: z.strictObject({ start: time, end: time }).optional(),
})
const compositionScene = z.strictObject({
  ...presentation,
  mode: z.literal('composition'),
  duration: positiveDuration.refine((value) => ms(value) <= 86400000, 'Duration exceeds one day'),
  background: solid.default('#000000'),
  layouts: z
    .array(layout.omit({ pause: true }).extend({ screen: z.literal(false).default(false) }))
    .default([]),
})

const qwenVoice = {
  version: v,
  provider: z.literal('qwen3-tts'),
  language: z
    .enum([
      'Auto',
      'Chinese',
      'English',
      'Japanese',
      'Korean',
      'German',
      'French',
      'Russian',
      'Portuguese',
      'Spanish',
      'Italian',
    ])
    .default('Auto'),
  seed: z.number().int().min(0).max(4294967295).optional(),
}
const qwenSpeaker = z.enum([
  'Vivian',
  'Serena',
  'Uncle_Fu',
  'Dylan',
  'Eric',
  'Ryan',
  'Aiden',
  'Ono_Anna',
  'Sohee',
])
const voice = z.union([
  z.discriminatedUnion('model', [
    z.strictObject({
      ...qwenVoice,
      model: z.literal('Qwen3-TTS-12Hz-1.7B-VoiceDesign'),
      instructions: captionText,
    }),
    z.strictObject({
      ...qwenVoice,
      model: z.literal('Qwen3-TTS-12Hz-0.6B-CustomVoice'),
      speaker: qwenSpeaker,
    }),
    z.strictObject({
      ...qwenVoice,
      model: z.literal('Qwen3-TTS-12Hz-1.7B-CustomVoice'),
      speaker: qwenSpeaker,
      instructions: captionText.optional(),
    }),
    z.strictObject({
      ...qwenVoice,
      model: z.enum(['Qwen3-TTS-12Hz-0.6B-Base', 'Qwen3-TTS-12Hz-1.7B-Base']),
      reference: z.strictObject({
        asset: file.regex(/\.wav$/i),
        text: captionText,
      }),
    }),
  ]),
  z.strictObject({
    version: v,
    provider: identifier.regex(/^(?!qwen3-tts$)/),
    model: identifier,
    speed: z.number().min(0.5).max(2).default(1),
    speaker: z.number().int().nonnegative().optional(),
  }),
])

export const schemas = {
  project: z.strictObject({
    version: v,
    name: file,
    environment: identifier.optional(),
    theme: identifier.optional(),
    interaction: pace.optional(),
  }),
  environment: z.strictObject({
    version: v,
    url: z.url({ protocol: /^https?$/ }),
    readiness: z.array(z.url({ protocol: /^https?$/ })).optional(),
    network: z
      .string()
      .regex(/^[\w.-]+$/)
      .optional(),
    lifecycle: z.enum(['attach', 'managed']).default('attach'),
    compose: z.array(file).optional(),
  }),
  user: z.strictObject({
    version: v,
    path: file,
    fields: z.array(target({ valueFrom: identifier })),
    submit: element,
    authenticated: element,
  }),
  theme: z.strictObject({ version: v, ...styles }),
  voice,
  scene: z.discriminatedUnion('mode', [compositionScene, captureScene]),
}
export type Scene = z.output<typeof schemas.scene>
export type VoiceProfile = z.output<typeof schemas.voice>
export type SpeechCue = Extract<Scene['narration'][number], { voice: string }>
export type CaptureScene = z.output<typeof captureScene>
export type Environment = z.output<typeof schemas.environment>
interface PlanBase {
  theme?: z.output<typeof schemas.theme>
  root: string
  assets: Record<string, string>
  voices?: Record<string, VoiceProfile>
}
export interface CapturePlan extends PlanBase {
  scene: CaptureScene
  env: Environment
  user?: z.output<typeof schemas.user>
  interaction: z.output<typeof pace>
  fingerprint: string
}
export interface CompositionPlan extends PlanBase {
  scene: z.output<typeof compositionScene>
  env?: never
}
export type Plan = CapturePlan | CompositionPlan
type ChapterMove = Omit<z.output<typeof chapterTransition>, 'poses' | 'start'> & {
  start: string | number
  pose: z.output<typeof pose>
  chapter: string
}

export function chapterMoves(scene: Scene) {
  const layers = new Map(scene.overlays.map((layer) => [layer.id, layer]))
  const moves = new Map<string, ChapterMove[]>()
  for (const chapter of scene.chapters) {
    for (const { start, duration, easing, poses } of chapter.transitions ?? []) {
      for (const [id, name] of Object.entries(poses)) {
        const layer = layers.get(id)
        if (!layer) throw Error(`Chapter "${chapter.title}" targets unknown layer "${id}"`)
        if (!layer.poses || !Object.hasOwn(layer.poses, name)) {
          throw Error(`Chapter "${chapter.title}" targets unknown pose "${name}" on layer "${id}"`)
        }
        const entries = moves.get(id) ?? []
        entries.push({
          start: start ?? chapter.start,
          duration,
          easing,
          pose: layer.poses[name],
          chapter: chapter.title,
        })
        moves.set(id, entries)
      }
    }
  }
  return moves
}
export function checkAnchors(scene: Scene) {
  const ids = new Set<string>(['start', 'end'])
  function register(id: string) {
    if (ids.has(id) || duration.safeParse(id).success) throw Error('Duplicate or reserved anchor ' + id)
    ids.add(id)
  }
  for (const [i, step] of (scene.mode === 'composition' ? [] : scene.steps).entries()) {
    register(step.id ?? 'step-' + (i + 1))
  }
  const check = (t: number | string) => {
    if (typeof t === 'string' && !duration.safeParse(t).success && !ids.has(t.split(/\s/)[0]))
      throw Error('Undefined anchor ' + t)
  }
  if (scene.mode !== 'composition') {
    for (const hold of scene.holds) check(hold.start)
    if (scene.trim) {
      check(scene.trim.start)
      check(scene.trim.end)
    }
    for (const layout of scene.layouts) check(layout.start)
  }
  for (const beat of scene.beats) register(beat.id)
  if (scene.mode === 'composition') for (const layout of scene.layouts) check(layout.start)
  for (const cue of scene.narration) check(cue.start)
  for (const cue of scene.narration) {
    if (cue.id) register(cue.id)
    for (const phrase of cue.phrases ?? []) register(phrase.id)
  }
  const times = [
    ...scene.overlays,
    ...scene.chapters,
    ...scene.captions,
    ...Object.values(scene.cameras),
  ].map((cue) => cue.start)
  for (const layer of scene.overlays) for (const frame of layer.follow?.keyframes ?? []) times.push(frame.at)
  for (const moves of chapterMoves(scene).values()) for (const move of moves) times.push(move.start)
  times.forEach(check)
  const layers = new Set<string>()
  for (const layer of scene.overlays) {
    if (layer.id) {
      if (layers.has(layer.id)) throw Error('Duplicate layer ' + layer.id)
      layers.add(layer.id)
    }
    const focus = layer.focus?.anchor
    if (focus && !Object.hasOwn(scene.focusPoints, focus)) throw Error('Undefined focus point ' + focus)
    if (layer.group && !Object.hasOwn(scene.cameras, layer.group))
      throw Error('Undefined camera group ' + layer.group)
  }
}
export const scenePlugin = service('scene', [], () => ({ schemas, checkAnchors }))
