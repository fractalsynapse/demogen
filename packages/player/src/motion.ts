import { type Easing, type Keyframe, type Layer, service } from '@demogen/core'

export function ease(kind: Easing, t: number) {
  switch (kind) {
    case 'ease-in':
      return t * t * t
    case 'ease-out':
      return 1 - (1 - t) ** 3
    case 'ease-in-out':
      return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
    default:
      return t
  }
}

export function sampleFrames<T extends Pick<Keyframe, 'at' | 'easing'>>(frames: T[], offset: number) {
  const next = frames.findIndex((f) => f.at > offset)
  const from = next < 0 ? frames[frames.length - 1] : frames[Math.max(0, next - 1)]
  const to = next < 0 ? from : frames[next]
  const progress = from === to ? 0 : ease(to.easing, (offset - from.at) / (to.at - from.at))
  return { from, to, progress }
}

export function transformAt(frames: Keyframe[], offset: number) {
  const { from, to, progress } = sampleFrames(frames, offset)
  const mix = (key: 'x' | 'y' | 'scale' | 'rotate' | 'opacity' | 'reveal') =>
    from[key] + (to[key] - from[key]) * progress
  return {
    x: mix('x'),
    y: mix('y'),
    scale: mix('scale'),
    rotate: mix('rotate'),
    opacity: mix('opacity'),
    reveal: mix('reveal'),
  }
}

function apply(g: CanvasRenderingContext2D, layer: Layer, t: number, alpha: number) {
  const motion = layer.animation && transformAt(layer.animation, t - layer.start)
  if (!motion) {
    g.globalAlpha = alpha
    return true
  }
  if (!motion.opacity || !motion.reveal) return false
  g.globalAlpha = alpha * motion.opacity
  // Path geometry is transformed before it is drawn or sampled by a follower.
  if (layer.stroke) return true
  const x = layer.x + layer.width / 2
  const y = layer.y + layer.height / 2
  g.translate(x + motion.x, y + motion.y)
  g.rotate((motion.rotate * Math.PI) / 180)
  g.scale(motion.scale, motion.scale)
  g.translate(-x, -y)
  if (motion.reveal < 1) {
    g.beginPath()
    g.rect(layer.x, layer.y, layer.width * motion.reveal, layer.height)
    g.clip()
  }
  return true
}

export const motionPlugin = service('motion', [], () => ({ apply, ease }))
