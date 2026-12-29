import { type Layer, type PathPoint, service } from '@demogen/core'

import { sampleFrames, transformAt } from './motion'

type Point = Pick<PathPoint, 'x' | 'y'>

function layerPoints(layer: Layer, time: number) {
  const pose = layer.animation && transformAt(layer.animation, time - layer.start)
  if (!pose) return ({ x, y }: Point) => ({ x: layer.x + x * layer.width, y: layer.y + y * layer.height })
  const angle = (pose.rotate * Math.PI) / 180
  const cos = Math.cos(angle) * pose.scale
  const sin = Math.sin(angle) * pose.scale
  const centerX = layer.x + layer.width / 2 + pose.x
  const centerY = layer.y + layer.height / 2 + pose.y
  return ({ x, y }: Point) => {
    const dx = (x - 0.5) * layer.width
    const dy = (y - 0.5) * layer.height
    return { x: centerX + dx * cos - dy * sin, y: centerY + dx * sin + dy * cos }
  }
}

function measure(points: Point[]) {
  const segments = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y))
  return { points, segments, length: segments.reduce((total, n) => total + n, 0) }
}

function along(route: ReturnType<typeof measure>, progress: number) {
  let remaining = route.length * progress
  for (const [i, span] of route.segments.entries()) {
    if (span && remaining <= span) {
      const from = route.points[i]
      const to = route.points[i + 1]
      const t = remaining / span
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, index: i + 1 }
    }
    remaining -= span
  }
  return { ...route.points[route.points.length - 1], index: route.points.length - 1 }
}

export function coordinatedFrame(layers: Layer[], time: number) {
  const named = new Map(layers.flatMap((layer) => (layer.id ? [[layer.id, layer] as const] : [])))
  const routes = new Map<Layer, ReturnType<typeof measure>>()
  const transforms = new Map<Layer, ReturnType<typeof layerPoints>>()
  function transform(layer: Layer) {
    let result = transforms.get(layer)
    if (!result) {
      result = layerPoints(layer, time)
      transforms.set(layer, result)
    }
    return result
  }
  function route(path: Layer) {
    let result = routes.get(path)
    if (!result) {
      result = measure(
        path.stroke!.points.map((point) =>
          transform(point.layer === undefined ? path : named.get(point.layer)!)(point),
        ),
      )
      routes.set(path, result)
    }
    return result
  }
  return {
    place(layer: Layer) {
      if (!layer.follow) return
      const { from, to, progress } = sampleFrames(layer.follow.keyframes, time - layer.start)
      const position = from.progress + (to.progress - from.progress) * progress
      const { x, y } = along(route(named.get(layer.follow.path)!), position)
      return { x: x - (layer.x + layer.width / 2), y: y - (layer.y + layer.height / 2) }
    },
    draw(g: CanvasRenderingContext2D, path: Layer) {
      const geometry = route(path)
      if (!geometry.length) return
      const pose = path.animation && transformAt(path.animation, time - path.start)
      const end = along(geometry, pose?.reveal ?? 1)
      g.beginPath()
      g.moveTo(geometry.points[0].x, geometry.points[0].y)
      for (const point of geometry.points.slice(1, end.index)) g.lineTo(point.x, point.y)
      g.lineTo(end.x, end.y)
      g.strokeStyle = path.color
      g.lineWidth = path.stroke!.width * (pose?.scale ?? 1)
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.stroke()
    },
  }
}

export const coordinationPlugin = service('coordination', [], () => ({ frame: coordinatedFrame }))
