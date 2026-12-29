import { type Component, Context } from 'cordis'
export { Context, type Component }
export const version = '0.1.5'
export const protocol = 1
export const image = 'ghcr.io/fractalsynapse/demogen:' + version
export function service<T>(name: string, inject: string[], create: (ctx: Context) => T) {
  return {
    name,
    inject,
    apply(ctx: Context) {
      ctx.provide(name, create(ctx))
    },
  }
}
export async function assemble(plugins: Component[]) {
  const ctx = new Context()
  try {
    for (const plugin of plugins) await ctx.plugin(plugin)
    return ctx
  } catch (e) {
    await ctx.fiber.dispose()
    throw e
  }
}
export interface Asset {
  type: string
  data: string
  hash: string
}
export type Easing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out'

export interface Keyframe {
  at: number
  x: number
  y: number
  scale: number
  rotate: number
  opacity: number
  reveal: number
  easing: Easing
}

export type Transition = {
  kind: 'dissolve' | 'wipe-left' | 'wipe-right' | 'slide-left' | 'slide-right'
  duration: number
  easing: Easing
}

export interface Crop {
  x: number
  y: number
  width: number
  height: number
}
export type Reframe = Crop & { at: number; easing: Easing }
export interface PathPoint {
  x: number
  y: number
  layer?: string
}
export interface PathFollow {
  path: string
  keyframes: { at: number; progress: number; easing: Easing }[]
}
export interface CameraTrack {
  start: number
  animation: Pick<Keyframe, 'at' | 'x' | 'y' | 'scale' | 'easing'>[]
}
export interface StoryBeat {
  id: string
  time: number
  claim: string
  evidence: string
  status: 'demonstrated' | 'illustrative' | 'rollout-dependent'
}

export type Layer = {
  kind: 'text' | 'caption' | 'video' | 'image' | 'path'
  id?: string
  group?: string
  start: number
  duration: number
  text?: string
  align?: 'left' | 'center' | 'right'
  asset?: string
  opacity: number
  fadeIn: number
  fadeOut: number
  x: number
  y: number
  width: number
  height: number
  size: number
  color: string
  background: string
  font?: string
  animation?: Keyframe[]
  stroke?: { points: PathPoint[]; width: number }
  follow?: PathFollow
  shot?: { start: number; duration?: number; reframes?: Reframe[] }
}
export type Fade = Pick<Layer, 'start' | 'duration' | 'fadeIn' | 'fadeOut'>
export interface ScreenFrame {
  x?: number
  y?: number
  width: number
  height?: number
  radius?: number
  border?: number
  borderColor?: string
}
export interface Layout extends Fade {
  background: string
  asset?: string
  fit: 'contain' | 'cover'
  screen: false | ScreenFrame
  transition?: Transition
}
export interface AudioCue {
  start: number
  duration: number
  asset: string
}

export interface CaptionCue {
  start: number
  duration: number
  text: string
}

export interface Composition {
  version: 1
  id: string
  width: number
  height: number
  fps: number
  duration: number
  source?: string
  background?: string
  assets: Record<string, Asset>
  layers: Layer[]
  layouts?: Layout[]
  narration?: AudioCue[]
  captions?: CaptionCue[]
  beats?: StoryBeat[]
  cameras?: Record<string, CameraTrack>
  chapters: { title: string; time: number }[]
  clips: { time: number; start: number; duration: number; freeze: boolean }[]
  events: { id: string; action: string; start: number; end: number }[]
  provenance: { version: string; capture?: string }
}
export function sourceTime(c: Composition, t: number) {
  if (!c.source) return t
  const clip = c.clips.findLast((x) => x.time <= t) ?? c.clips[0]
  return clip.start + (clip.freeze ? 0 : Math.max(0, Math.min(clip.duration, t - clip.time)))
}
export function opacity(layer: Fade & { opacity?: number }, t: number) {
  const offset = t - layer.start
  if (offset < 0 || offset >= layer.duration) return 0
  return (
    (layer.opacity ?? 1) *
    Math.min(
      1,
      layer.fadeIn ? offset / layer.fadeIn : 1,
      layer.fadeOut ? (layer.duration - offset) / layer.fadeOut : 1,
    )
  )
}

export function webVtt(captions: CaptionCue[]) {
  function stamp(time: number) {
    const value = Math.round(time)
    const pad = (part: number, length = 2) => String(part).padStart(length, '0')
    return (
      [Math.floor(value / 3600000), Math.floor(value / 60000) % 60, Math.floor(value / 1000) % 60]
        .map((part) => pad(part))
        .join(':') +
      '.' +
      pad(value % 1000, 3)
    )
  }
  return (
    'WEBVTT\n\n' +
    captions
      .map(
        ({ start, duration, text }) =>
          stamp(start) +
          ' --> ' +
          stamp(start + duration) +
          '\n' +
          text
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replace(/\r?\n\s*\n/g, '\n'),
      )
      .join('\n\n') +
    '\n'
  )
}
