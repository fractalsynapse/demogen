import { type Component, Context } from 'cordis'
export { Context, type Component }
export const version = '0.1.0'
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
export type Layer = {
  kind: 'text' | 'caption' | 'video' | 'image'
  start: number
  duration: number
  text?: string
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
}
export interface Composition {
  version: 1
  id: string
  width: number
  height: number
  fps: number
  duration: number
  source: string
  assets: Record<string, Asset>
  layers: Layer[]
  chapters: { title: string; time: number }[]
  clips: { time: number; start: number; duration: number; freeze: boolean }[]
  events: { id: string; action: string; start: number; end: number }[]
  provenance: { version: string; capture: string }
}
export function sourceTime(c: Composition, t: number) {
  const clip = c.clips.findLast((x) => x.time <= t) ?? c.clips[0]
  return clip.start + (clip.freeze ? 0 : Math.max(0, Math.min(clip.duration, t - clip.time)))
}
export function opacity(layer: Layer, t: number) {
  const offset = t - layer.start
  if (offset < 0 || offset >= layer.duration) return 0
  return (
    layer.opacity *
    Math.min(
      1,
      layer.fadeIn ? offset / layer.fadeIn : 1,
      layer.fadeOut ? (layer.duration - offset) / layer.fadeOut : 1,
    )
  )
}
