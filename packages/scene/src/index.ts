import { service } from '@demogen/core'
import { z } from 'zod'
export const identifier = z.string().regex(/^[a-zA-Z0-9][\w-]*$/)
const file = z.string().min(1)
const duration = z.union([z.number().nonnegative(), z.string().regex(/^\d+(?:\.\d+)?(?:ms|s)$/)])
export function ms(t: number | string) {
  return typeof t === 'number' ? t : parseFloat(t) * (t.endsWith('ms') ? 1 : 1000)
}
const time = z.union([duration, z.string().regex(/^[\w-]+(?:\s+[+-]\s+\d+(?:\.\d+)?(?:ms|s))?$/)])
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
    kind: z.enum(['text', 'caption', 'image', 'video']),
    text: z.string().optional(),
    asset: file.optional(),
    start: time,
    duration,
    fadeIn: duration.optional(),
    fadeOut: duration.optional(),
    opacity: z.number().min(0).max(1).optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
    ...styles,
  })
  .refine((o) => (['image', 'video'].includes(o.kind) ? !!o.asset : !!o.text), 'Layer requires text or asset')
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
  duration: duration.refine((v) => ms(v) > 0, 'Expected a positive layout duration'),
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
export const schemas = {
  project: z.strictObject({
    version: v,
    name: file,
    environment: identifier,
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
  scene: z.strictObject({
    version: v,
    id: identifier,
    title: file.optional(),
    environment: identifier.optional(),
    user: identifier.optional(),
    theme: identifier.optional(),
    steps: z.array(step).min(1),
    layouts: z.array(layout).default([]),
    overlays: z.array(overlay).default([]),
    chapters: z.array(z.strictObject({ title: file, start: time })).default([]),
    holds: z.array(z.strictObject({ start: time, duration })).default([]),
    trim: z.strictObject({ start: time, end: time }).optional(),
  }),
}
export type Scene = z.output<typeof schemas.scene>
export type Environment = z.output<typeof schemas.environment>
export interface Plan {
  scene: Scene
  env: Environment
  user?: z.output<typeof schemas.user>
  theme?: z.output<typeof schemas.theme>
  interaction: z.output<typeof pace>
  fingerprint: string
  root: string
  assets: Record<string, string>
}
export function checkAnchors(scene: Scene) {
  const ids = new Set<string>(['start', 'end'])
  for (const [i, step] of scene.steps.entries()) {
    const id = step.id ?? 'step-' + (i + 1)
    if (ids.has(id)) throw Error('Duplicate or reserved anchor ' + id)
    ids.add(id)
  }
  for (const t of [...scene.overlays, ...scene.layouts, ...scene.holds, ...scene.chapters]
    .map((x) => x.start)
    .concat(scene.trim ? [scene.trim.start, scene.trim.end] : [])) {
    if (typeof t === 'string' && !duration.safeParse(t).success && !ids.has(t.split(/\s/)[0]))
      throw Error('Undefined anchor ' + t)
  }
}
export const scenePlugin = service('scene', [], () => ({ schemas, checkAnchors }))
