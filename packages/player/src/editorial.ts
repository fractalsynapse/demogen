import { type CameraTrack, type Layer, service } from '@demogen/core'

import { sampleFrames } from './motion'

function cameraAt(g: CanvasRenderingContext2D, track: CameraTrack, time: number) {
  const { from, to, progress } = sampleFrames(track.animation, time - track.start)
  const mix = (key: 'x' | 'y' | 'scale') => from[key] + (to[key] - from[key]) * progress
  const x = g.canvas.width / 2
  const y = g.canvas.height / 2
  g.translate(x + mix('x'), y + mix('y'))
  g.scale(mix('scale'), mix('scale'))
  g.translate(-x, -y)
}

function shotTime(layer: Layer | undefined, relative: number) {
  const shot = layer?.shot
  const start = shot?.start ?? 0
  const duration = shot?.duration
  if (duration !== undefined && relative >= duration)
    return { time: start + Math.max(0, duration - 0.001), frozen: true }
  return { time: start + relative, frozen: false }
}

function drawVideo(g: CanvasRenderingContext2D, video: HTMLVideoElement, layer: Layer, offset: number) {
  const frames = layer.shot?.reframes
  if (!frames) {
    g.drawImage(video, layer.x, layer.y, layer.width, layer.height)
    return
  }
  const { from, to, progress } = sampleFrames(frames, offset)
  const mix = (key: 'x' | 'y' | 'width' | 'height') => from[key] + (to[key] - from[key]) * progress
  const x = mix('x') * video.videoWidth
  const y = mix('y') * video.videoHeight
  const width = mix('width') * video.videoWidth
  const height = mix('height') * video.videoHeight
  const scale = Math.max(layer.width / width, layer.height / height)
  const w = layer.width / scale
  const h = layer.height / scale
  g.drawImage(
    video,
    x + (width - w) / 2,
    y + (height - h) / 2,
    w,
    h,
    layer.x,
    layer.y,
    layer.width,
    layer.height,
  )
}

export const editorialPlugin = service('editorial', [], () => ({ cameraAt, shotTime, drawVideo }))
