import { type CameraTrack, type Layer, service } from '@demogen/core'

import { sampleFrames, transformAt } from './motion'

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

function drawPath(g: CanvasRenderingContext2D, layer: Layer, offset: number) {
  const stroke = layer.stroke!
  const points = stroke.points.map((point) => ({
    x: layer.x + point.x * layer.width,
    y: layer.y + point.y * layer.height,
  }))
  const lengths = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.y - points[i].y))
  const reveal = layer.animation ? transformAt(layer.animation, offset).reveal : 1
  let remaining = lengths.reduce((sum, length) => sum + length, 0) * reveal
  g.beginPath()
  g.moveTo(points[0].x, points[0].y)
  for (const [i, length] of lengths.entries()) {
    if (remaining <= 0) break
    if (!length) continue
    const to = points[i + 1]
    const from = points[i]
    const amount = Math.min(1, remaining / length)
    g.lineTo(from.x + (to.x - from.x) * amount, from.y + (to.y - from.y) * amount)
    remaining -= length
  }
  g.strokeStyle = layer.color
  g.lineWidth = stroke.width
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.stroke()
}

export const editorialPlugin = service('editorial', [], () => ({ cameraAt, shotTime, drawVideo, drawPath }))
