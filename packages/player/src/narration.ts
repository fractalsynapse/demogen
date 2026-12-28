import { type AudioCue, service } from '@demogen/core'

class NarrationTrack {
  private context?: AudioContext
  private buffers = new Map<string, AudioBuffer>()
  private playing = new Set<AudioBufferSourceNode>()

  async decode(id: string, url: string) {
    this.context ??= new AudioContext()
    const context = this.context
    const response = await fetch(url)
    if (!response.ok) throw Error('Could not load narration audio')
    const buffer = await context.decodeAudioData(await response.arrayBuffer())
    if (context === this.context) this.buffers.set(id, buffer)
  }

  play(cues: AudioCue[], time: number, rate: number) {
    this.stop()
    const context = this.context
    if (!context) return
    // This call runs in the Play gesture so the browser can unlock audio.
    void context.resume().catch(() => {})
    const now = context.currentTime
    for (const cue of cues) {
      const buffer = this.buffers.get(cue.asset)
      if (!buffer) continue
      const offset = Math.max(0, (time - cue.start) / 1000)
      const remaining = Math.min(buffer.duration, cue.duration / 1000) - offset
      if (remaining <= 0) continue
      const node = context.createBufferSource()
      node.buffer = buffer
      node.playbackRate.value = rate
      node.connect(context.destination)
      this.playing.add(node)
      node.onended = () => {
        node.disconnect()
        this.playing.delete(node)
      }
      node.start(now + Math.max(0, (cue.start - time) / 1000 / rate), offset, remaining)
    }
  }

  stop() {
    for (const node of this.playing) {
      node.onended = null
      node.stop()
      node.disconnect()
    }
    this.playing.clear()
  }

  clear() {
    this.stop()
    const context = this.context
    this.context = undefined
    this.buffers.clear()
    if (context) void context.close().catch(() => {})
  }
}

export const createNarrationTrack = () => new NarrationTrack()

export const narrationPlayer = service('narrationPlayer', [], () => ({
  create: createNarrationTrack,
}))
