import { assemble, type Composition, opacity, service, sourceTime } from '@demogen/core'

import { coordinationPlugin } from './coordination'
import { editorialPlugin } from './editorial'
import { layoutPlugin } from './layout'
import { motionPlugin } from './motion'
import { narrationPlayer } from './narration'

const ready = assemble([
  motionPlugin,
  narrationPlayer,
  layoutPlugin,
  editorialPlugin,
  coordinationPlugin,
  service('timeline', [], () => ({ sourceTime })),
  service('opacity', [], () => opacity),
])
const catalog = new Map<string, Composition>()
const registry = new EventTarget()
type Media = HTMLImageElement | HTMLVideoElement
function until(video: HTMLVideoElement, name: string) {
  return new Promise<void>((ok, fail) => {
    const end = () => {
      video.removeEventListener(name, done)
      video.removeEventListener('error', bad)
      clearTimeout(timer)
    }
    const done = () => {
      end()
      ok()
    }
    const bad = () => {
      end()
      fail(Error('Media failed to load or seek'))
    }
    const timer = setTimeout(bad, 20000)
    video.addEventListener(name, done)
    video.addEventListener('error', bad)
  })
}
class Demo extends HTMLElement {
  private canvas = document.createElement('canvas')
  private subtitle = document.createElement('div')
  private captionsButton = document.createElement('button')
  private muteButton = document.createElement('button')
  private narrator?: ReturnType<typeof import('./narration').createNarrationTrack>
  private captionsEnabled = false
  private muted = false
  private video = new Map<string, Media>()
  private urls: string[] = []
  private fonts: FontFace[] = []
  private c!: Composition
  private frame = 0
  private rate = 1
  private elapsed = 0
  private playing = false
  private tick = 0
  private generation = 0
  private button = document.createElement('button')
  private scrub = document.createElement('input')
  private chapters = document.createElement('select')
  private get scene() {
    return this.getAttribute('scene') || ''
  }
  get currentTime() {
    return this.elapsed
  }
  private updateCaptions(time: number) {
    const cue =
      this.captionsEnabled &&
      this.c?.captions?.find((cue) => time >= cue.start && time < cue.start + cue.duration)
    const text = cue ? cue.text : ''
    if (this.subtitle.textContent !== text) this.subtitle.textContent = text
    this.subtitle.hidden = !text
  }
  setCaptions(enabled: boolean) {
    this.captionsEnabled = enabled
    this.captionsButton.setAttribute('aria-pressed', String(enabled))
    this.updateCaptions(this.elapsed)
  }
  setMuted(muted: boolean) {
    this.muted = muted
    this.muteButton.textContent = muted ? 'Unmute' : 'Mute'
    this.narrator?.stop()
    if (this.playing && !muted) this.narrator?.play(this.c.narration ?? [], this.elapsed, this.rate)
  }
  get duration() {
    return this.c?.duration ?? 0
  }
  constructor() {
    super()
    const root = this.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent =
      ':host{position:relative;display:block;background:#111b29;color:white;font:15px system-ui}video{position:absolute;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none}canvas{display:block;width:100%}nav{display:flex;gap:1em;padding:.7em;align-items:center}input{flex:1;min-width:30px;accent-color:#63dfc1}button,select{font:inherit;background:#263d55;border:0;border-radius:5px;padding:.4em .8em;color:white}select{max-width:42%}.stage{position:relative}.subtitle{position:absolute;left:10%;right:10%;bottom:12%;margin:auto;width:fit-content;max-width:80%;padding:.25em .5em;border-radius:.2em;background:#121827ee;text-align:center;font:600 clamp(12px,2.6cqw,36px)/1.23 system-ui;white-space:pre-line;pointer-events:none}:host{container-type:inline-size}button[aria-pressed=true]{background:#295956}:host(:not([controls])) nav{display:none}[hidden]{display:none}'
    const bar = document.createElement('nav')
    this.button.textContent = 'Play'
    this.button.onclick = () => (this.playing ? this.pause() : this.play())
    this.scrub.type = 'range'
    this.scrub.min = '0'
    this.scrub.step = '1'
    this.scrub.setAttribute('aria-label', 'Presentation time in milliseconds')
    this.scrub.oninput = () => void this.seek(Number(this.scrub.value))
    this.chapters.setAttribute('aria-label', 'Chapter')
    this.chapters.onchange = () => void this.goToChapter(this.chapters.value)
    this.captionsButton.textContent = 'CC'
    this.captionsButton.setAttribute('aria-label', 'Captions')
    this.captionsButton.onclick = () => this.setCaptions(!this.captionsEnabled)
    this.muteButton.onclick = () => this.setMuted(!this.muted)
    this.captionsButton.hidden = this.muteButton.hidden = true
    this.subtitle.className = 'subtitle'
    this.subtitle.hidden = true
    const stage = document.createElement('div')
    stage.className = 'stage'
    stage.append(this.canvas, this.subtitle)
    bar.append(this.button, this.scrub, this.chapters, this.captionsButton, this.muteButton)
    root.append(style, stage, bar)
  }
  private connect = () => {
    const src = this.getAttribute('src')
    const c = catalog.get(this.scene)
    if (src || c) this.load(src || c!).catch(this.problem)
  }
  private problem = (e: unknown) => {
    this.pause()
    this.dispatchEvent(new CustomEvent('error', { detail: e }))
  }
  connectedCallback() {
    this.setCaptions(this.hasAttribute('captions'))
    this.setMuted(this.hasAttribute('muted'))
    registry.addEventListener(this.scene, this.connect)
    this.connect()
  }
  disconnectedCallback() {
    registry.removeEventListener(this.scene, this.connect)
    this.clear()
  }
  private clear() {
    this.generation++
    this.pause()
    this.narrator?.clear()
    this.narrator = undefined
    for (const url of this.urls) URL.revokeObjectURL(url)
    this.urls = []
    for (const face of this.fonts) document.fonts.delete(face)
    this.fonts = []
    for (const media of this.video.values()) {
      if (media instanceof HTMLVideoElement) media.remove()
    }
    this.video.clear()
  }
  async load(input: string | Composition) {
    this.clear()
    const generation = this.generation
    const base = typeof input === 'string' ? new URL(input, document.baseURI) : null
    const c: Composition = typeof input === 'string' ? await (await fetch(input)).json() : input
    if (c.version !== 1) throw Error('Unsupported demo version')
    if (generation !== this.generation) return
    this.c = c
    this.captionsButton.hidden = !c.captions?.length
    this.muteButton.hidden = !c.narration?.length
    if (c.narration?.length) {
      const plugins = await ready
      if (generation !== this.generation) return
      this.narrator = plugins.get('narrationPlayer').create()
    }
    const narrator = this.narrator
    this.elapsed = 0
    this.canvas.width = c.width
    this.canvas.height = c.height
    this.scrub.max = String(c.duration)
    this.chapters.replaceChildren(
      new Option('Chapters', ''),
      ...c.chapters.map((ch) => new Option(ch.title, ch.title)),
    )
    this.chapters.hidden = !c.chapters.length
    const layers = [...c.layers, ...(c.layouts ?? [])]
    await Promise.all(
      Object.entries(c.assets).map(async ([id, a]) => {
        let url: string
        let stream: Uint8Array<ArrayBuffer> | undefined
        if (base) url = new URL(id, base).href
        else {
          const binary = atob(a.data),
            bytes = new Uint8Array(binary.length)
          for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
          // Linux WebKit can fail to open a second WebM blob or seek a large capture.
          // Only opt in for VP8. Leave other uploaded codecs on the ordinary media path.
          const vp8 = a.type === 'video/webm' && binary.slice(0, 65536).includes('V_VP8')
          if (
            vp8 &&
            (id !== c.source || bytes.length >= 8 * 1024 * 1024) &&
            typeof MediaSource !== 'undefined' &&
            MediaSource.isTypeSupported('video/webm; codecs="vp8"')
          ) {
            stream = bytes
            url = ''
          } else {
            url = URL.createObjectURL(new Blob([bytes], { type: a.type }))
            this.urls.push(url)
          }
        }
        if (a.type.startsWith('audio/')) {
          await narrator?.decode(id, url)
        } else if (a.type.startsWith('font/')) {
          const face = await new FontFace('demo' + a.hash, 'url("' + url + '")').load()
          if (this.generation === generation) {
            document.fonts.add(face)
            this.fonts.push(face)
          }
        } else if (a.type.startsWith('video/')) {
          const tracks = [
            ...(id === c.source ? ['source'] : []),
            ...layers.flatMap((l, i) => (l.asset === id ? [String(i)] : [])),
          ]
          await Promise.all(
            tracks.map(async (track) => {
              const video = document.createElement('video')
              video.muted = true
              video.playsInline = true
              video.preload = 'auto'
              // WebKit can report successful seeks without painting detached or display:none videos.
              video.setAttribute('aria-hidden', 'true')
              video.inert = true
              this.shadowRoot!.append(video)
              this.video.set(track, video)
              const loaded = until(video, 'loadeddata')
              if (stream) {
                const source = new MediaSource()

                const payload = stream
                source.addEventListener(
                  'sourceopen',
                  () => {
                    try {
                      const buffer = source.addSourceBuffer('video/webm; codecs="vp8"')
                      buffer.addEventListener(
                        'updateend',
                        () => {
                          if (source.readyState === 'open' && !buffer.updating) source.endOfStream()
                        },
                        { once: true },
                      )
                      buffer.appendBuffer(payload)
                    } catch {
                      if (source.readyState === 'open') source.endOfStream('decode')
                    }
                  },
                  { once: true },
                )
                try {
                  // A local document can have an opaque origin. WebKit rejects
                  // object URLs for MediaSource on that origin.
                  video.srcObject = source as unknown as MediaProvider
                } catch {
                  const fallback = URL.createObjectURL(new Blob([payload], { type: a.type }))
                  this.urls.push(fallback)
                  video.src = fallback
                }
              } else video.src = url
              await loaded
            }),
          )
        } else {
          const img = new Image()
          img.src = url
          this.video.set(id, img)
          await img.decode()
        }
      }),
    )
    if (generation !== this.generation) return
    await this.renderFrame(0)
    this.dispatchEvent(new Event('loadedmetadata'))
    if (this.hasAttribute('autoplay')) this.play()
  }
  pause() {
    cancelAnimationFrame(this.frame)
    this.narrator?.stop()
    for (const v of this.video.values()) if (v instanceof HTMLVideoElement) v.pause()
    this.button.textContent = 'Play'
    if (this.playing) {
      this.playing = false
      this.dispatchEvent(new Event('pause'))
    }
  }
  play() {
    if (this.playing || !this.c) return
    if (this.elapsed >= this.duration) this.elapsed = 0
    this.playing = true
    this.tick = performance.now()
    if (!this.muted) this.narrator?.play(this.c.narration ?? [], this.elapsed, this.rate)
    this.button.textContent = 'Pause'
    this.dispatchEvent(new Event('play'))
    this.frame = requestAnimationFrame(this.next)
  }
  private next = async (now: number) => {
    if (!this.playing) return
    const t = Math.min(this.duration, this.elapsed + (now - this.tick) * this.rate)
    this.tick = now
    try {
      await this.draw(t, true)
    } catch (e) {
      this.problem(e)
      return
    }
    if (!this.playing) return
    if (t >= this.duration) {
      this.pause()
      this.dispatchEvent(new Event('ended'))
      if (this.hasAttribute('loop')) this.play()
    } else this.frame = requestAnimationFrame(this.next)
  }
  setPlaybackRate(rate: number) {
    if (!(rate > 0 && rate <= 4)) throw Error('Invalid playback speed')
    this.rate = rate
    if (this.playing && !this.muted) this.narrator?.play(this.c.narration ?? [], this.elapsed, rate)
  }
  async seek(t: number) {
    const resume = this.playing
    await this.renderFrame(t)
    this.dispatchEvent(new Event('seeked'))
    if (resume) this.play()
  }
  async goToChapter(title: string) {
    const ch = this.c.chapters.find((x) => x.title === title)
    if (!ch) throw Error('Unknown chapter')
    await this.seek(ch.time)
  }
  async renderFrame(t: number) {
    this.pause()
    await this.draw(Math.max(0, Math.min(t, this.duration)), false)
  }
  private async draw(t: number, play: boolean) {
    const plugins = await ready
    const c = this.c
    const g = this.canvas.getContext('2d')!
    // At the exact end display the last visible state, including a closing title.
    const visualTime = t === c.duration ? Math.max(0, t - 0.001) : t
    const frozen = c.clips.findLast((x) => x.time <= t)?.freeze
    const editorial = plugins.get('editorial')
    await Promise.all(
      [...this.video].map(async ([id, v]) => {
        if (!(v instanceof HTMLVideoElement)) return
        const i = Number(id)
        const layer = c.layers[i] ?? c.layouts?.[i - c.layers.length]
        const relative = layer ? visualTime - layer.start : plugins.get('timeline').sourceTime(c, t)
        if (layer && (relative < 0 || relative >= layer.duration)) {
          v.pause()
          return
        }
        const shot = editorial.shotTime(c.layers[i], relative)
        const seconds = Math.min(shot.time / 1000, Math.max(0, v.duration - 0.001))
        const running = play && !shot.frozen && !(id === 'source' && frozen)
        if (!running) v.pause()
        if (Math.abs(v.currentTime - seconds) > (running ? 0.085 : 0.0001)) {
          const sought = until(v, 'seeked')
          v.currentTime = seconds
          await sought
        }
        if (running && this.playing) {
          v.playbackRate = this.rate
          if (v.paused && !v.ended) await v.play()
        }
      }),
    )
    plugins.get('layout').paint(g, c, this.video, visualTime)
    const coordination = plugins.get('coordination').frame(c.layers, visualTime)
    c.layers.forEach((l, i) => {
      const alpha = plugins.get('opacity')(l, visualTime)
      if (!alpha) return
      g.save()
      if (l.group && c.cameras?.[l.group]) editorial.cameraAt(g, c.cameras[l.group], visualTime)
      const position = coordination.place(l)
      if (position) g.translate(position.x, position.y)
      if (!plugins.get('motion').apply(g, l, visualTime, alpha)) {
        g.restore()
        return
      }
      if (l.kind === 'video') editorial.drawVideo(g, this.video.get(String(i)), l, visualTime - l.start)
      else if (l.kind === 'path') coordination.draw(g, l)
      else if (l.asset) g.drawImage(this.video.get(l.asset)!, l.x, l.y, l.width, l.height)
      else {
        g.fillStyle = l.background
        g.fillRect(l.x, l.y, l.width, l.height)
        g.fillStyle = l.color
        g.font = '600 ' + l.size + 'px ' + (l.font ? 'demo' + c.assets[l.font].hash : 'sans-serif')
        g.textBaseline = 'middle'
        const align = l.align ?? 'center'
        g.textAlign = align
        const x = l.x + (align === 'left' ? 20 : align === 'right' ? l.width - 20 : l.width / 2)
        const lines = l.text!.split(/\r?\n/)
        const spacing = l.size * 1.2
        const first = l.y + l.height / 2 - (spacing * (lines.length - 1)) / 2
        for (const [index, line] of lines.entries())
          g.fillText(line, x, first + index * spacing, l.width - 40)
      }
      g.restore()
    })
    this.elapsed = t
    this.updateCaptions(visualTime)
    this.scrub.value = String(t)
    this.dispatchEvent(new Event('timeupdate'))
  }
}
if (!customElements.get('demogen-player')) {
  customElements.define('demogen-player', Demo)
  Object.assign(globalThis, {
    Demogen: {
      register(c: Composition) {
        catalog.set(c.id, c)
        registry.dispatchEvent(new Event(c.id))
      },
    },
  })
}
