import { type Composition, type Layout, opacity, type ScreenFrame, service } from '@demogen/core'

type Media = HTMLVideoElement | HTMLImageElement

function frame(g: CanvasRenderingContext2D, source: Media, screen: ScreenFrame, c: Composition) {
  const boxHeight = screen.height ?? (screen.width * c.height) / c.width
  const width = Math.min(screen.width, (boxHeight * c.width) / c.height)
  const height = (width * c.height) / c.width
  const x = (screen.x ?? (c.width - screen.width) / 2) + (screen.width - width) / 2
  const y = (screen.y ?? (c.height - boxHeight) / 2) + (boxHeight - height) / 2
  const radius = Math.min(screen.radius ?? 0, height / 2)
  const border = screen.border ?? 0
  g.save()
  g.beginPath()
  g.roundRect(x, y, width, height, radius)
  g.clip()
  g.drawImage(source, x, y, width, height)
  if (border) {
    // Stroke inside the clip so a frame at the canvas boundary keeps all four edges.
    g.lineWidth = border * 2
    g.strokeStyle = screen.borderColor ?? '#ffffff'
    g.stroke()
  }
  g.restore()
}

function backdrop(g: CanvasRenderingContext2D, c: Composition, l: Layout, media?: Media) {
  g.fillStyle = l.background
  g.fillRect(0, 0, c.width, c.height)
  if (!media) return
  const [w, h] =
    media instanceof HTMLVideoElement
      ? [media.videoWidth, media.videoHeight]
      : [media.naturalWidth, media.naturalHeight]
  const scale = (l.fit === 'cover' ? Math.max : Math.min)(c.width / w, c.height / h)
  g.drawImage(media, (c.width - w * scale) / 2, (c.height - h * scale) / 2, w * scale, h * scale)
}

function paint(g: CanvasRenderingContext2D, c: Composition, media: Map<string, Media>, t: number) {
  const source = media.get('source')!
  const index = c.layouts?.findIndex((l) => t >= l.start && t < l.start + l.duration) ?? -1
  const layout = c.layouts?.[index]
  if (!layout) {
    g.drawImage(source, 0, 0, c.width, c.height)
    return
  }
  const id = layout.asset
  const background = id
    ? media.get(c.assets[id].type.startsWith('video/') ? String(c.layers.length + index) : id)
    : undefined
  g.save()
  backdrop(g, c, layout, background)
  if (layout.screen) frame(g, source, layout.screen, c)
  // Dissolve the whole layout as one image, including its inset and border.
  const alpha = opacity(layout, t)
  if (alpha < 1) {
    g.globalAlpha = 1 - alpha
    g.drawImage(source, 0, 0, c.width, c.height)
  }
  g.restore()
}

export const layoutPlugin = service('layout', [], () => ({ paint }))
