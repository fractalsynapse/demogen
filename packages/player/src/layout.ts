import { type Composition, type Easing, type Layout, opacity, type ScreenFrame, service } from '@demogen/core'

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

function backgroundMedia(c: Composition, media: Map<string, Media>, l: Layout, index: number) {
  const id = l.asset
  return id
    ? media.get(c.assets[id].type.startsWith('video/') ? String(c.layers.length + index) : id)
    : undefined
}

function base(g: CanvasRenderingContext2D, c: Composition, source?: Media) {
  if (source) g.drawImage(source, 0, 0, c.width, c.height)
  else {
    g.fillStyle = c.background ?? '#000000'
    g.fillRect(0, 0, c.width, c.height)
  }
}

export const layoutPlugin = service('layout', ['motion'], (ctx) => {
  const ease: (kind: Easing, t: number) => number = ctx.get('motion').ease
  const surface = document.createElement('canvas')
  const buffer = surface.getContext('2d')!

  function paint(g: CanvasRenderingContext2D, c: Composition, media: Map<string, Media>, t: number) {
    const source = media.get('source')
    const index = c.layouts?.findIndex((l) => t >= l.start && t < l.start + l.duration) ?? -1
    const layout = c.layouts?.[index]
    if (!layout) {
      base(g, c, source)
      return
    }

    const background = backgroundMedia(c, media, layout, index)
    const transition = layout.transition
    const previous = c.layouts?.[index - 1]
    g.save()
    if (transition && previous && t - layout.start < transition.duration) {
      const progress = ease(transition.easing, (t - layout.start) / transition.duration)
      const outgoing = backgroundMedia(c, media, previous, index - 1)
      const direction = transition.kind.endsWith('left') ? -1 : 1
      const offset = c.width * (1 - progress)

      if (transition.kind === 'dissolve') {
        backdrop(g, c, previous, outgoing)
        if (surface.width !== c.width) surface.width = c.width
        if (surface.height !== c.height) surface.height = c.height
        backdrop(buffer, c, layout, background)
        g.globalAlpha = progress
        g.drawImage(surface, 0, 0)
        g.globalAlpha = 1
      } else if (transition.kind.startsWith('slide')) {
        g.translate(direction * c.width * progress, 0)
        backdrop(g, c, previous, outgoing)
        g.translate(-direction * c.width, 0)
        backdrop(g, c, layout, background)
        g.translate(direction * offset, 0)
      } else {
        backdrop(g, c, previous, outgoing)
        g.save()
        g.beginPath()
        g.rect(direction < 0 ? offset : 0, 0, c.width * progress, c.height)
        g.clip()
        backdrop(g, c, layout, background)
        g.restore()
      }
    } else {
      backdrop(g, c, layout, background)
      if (layout.screen && source) frame(g, source, layout.screen, c)
    }

    const alpha = opacity(layout, t)
    if (alpha < 1) {
      g.globalAlpha = 1 - alpha
      base(g, c, source)
    }
    g.restore()
  }

  return { paint }
})
