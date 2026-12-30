import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { service } from '@demogen/core'
import { ms, type Plan, type SpeechCue, type VoiceProfile } from '@demogen/scene'

export interface VoiceProvider {
  synthesize(
    profile: VoiceProfile,
    text: string,
    output: string,
    signal: AbortSignal,
    assets: Readonly<Plan['assets']>,
  ): Promise<void>
}

export interface VoiceRegistry {
  register(id: string, provider: VoiceProvider): () => void
  get(id: string): VoiceProvider
}

export const voices = service('voices', [], (): VoiceRegistry => {
  const providers = new Map<string, VoiceProvider>()
  return {
    register(id, provider) {
      if (providers.has(id)) throw Error('Duplicate voice provider ' + id)
      providers.set(id, provider)
      return () => {
        providers.delete(id)
      }
    },
    get(id) {
      const provider = providers.get(id)
      if (!provider) throw Error('Unknown voice provider ' + id)
      return provider
    },
  }
})

function settings(plan: Plan, cue: SpeechCue) {
  const profile = plan.voices?.[cue.voice]
  if (!profile) throw Error('Missing voice profile ' + cue.voice)
  const text = cue.speech ?? cue.text
  const identity: [VoiceProfile, string, string?] = [profile, text]
  if ('reference' in profile) {
    const reference = plan.assets[profile.reference.asset]
    if (!reference) throw Error('Missing reference audio for voice ' + cue.voice)
    identity[2] = createHash('sha256').update(readFileSync(reference)).digest('hex')
  }
  const fingerprint = createHash('sha256').update(JSON.stringify(identity)).digest('hex')
  return { profile, text, fingerprint }
}

function pcm(bytes: Buffer) {
  const tag = (start: number) => bytes.toString('ascii', start, start + 4)
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw Error('Voice provider must produce a PCM WAV')
  let frames = 0
  let samplesPerSec = 0
  let bytesPerFrame = 0
  const samples = []
  for (let pos = 12; pos + 8 <= bytes.length; ) {
    const chunk = tag(pos)
    const size = bytes.readUInt32LE(pos + 4)
    const data = pos + 8
    if (size > bytes.length - data) throw Error('Truncated narration WAV')
    if (chunk === 'fmt ' && size >= 16) {
      const channels = bytes.readUInt16LE(data + 2)
      samplesPerSec = bytes.readUInt32LE(data + 4)
      bytesPerFrame = bytes.readUInt16LE(data + 12)
      if (
        bytes.readUInt16LE(data) !== 1 ||
        bytes.readUInt16LE(data + 14) !== 16 ||
        ![1, 2].includes(channels) ||
        bytesPerFrame !== channels * 2 ||
        samplesPerSec < 8000 ||
        samplesPerSec > 192000
      )
        throw Error('Voice provider must produce 16-bit mono or stereo PCM WAV')
    }
    if (chunk === 'data') samples.push(bytes.subarray(data, data + size))
    pos = data + size + (size % 2)
  }
  if (bytesPerFrame && samples.every((block) => block.length % bytesPerFrame === 0))
    frames = samples.reduce((sum, block) => sum + block.length, 0) / bytesPerFrame
  if (!samplesPerSec || !Number.isInteger(frames) || !frames) throw Error('Empty or invalid narration WAV')
  return { samples, samplesPerSec, bytesPerFrame, duration: (frames * 1000) / samplesPerSec }
}

export function voiceDuration(path: string) {
  return pcm(readFileSync(path)).duration
}

export function matchDialogue(input: Buffer, duration: number, target: number) {
  const output = Buffer.from(input)
  const { samples, samplesPerSec, bytesPerFrame } = pcm(output)
  const windowSize = (Math.round(samplesPerSec / 20) * bytesPerFrame) / 2
  const limit = (Math.round((samplesPerSec * duration) / 1000) * bytesPerFrame) / 2
  const windows: { power: number; count: number }[] = []
  let power = 0
  let count = 0
  let cursor = 0
  let peak = 0
  function finishWindow() {
    if (count) windows.push({ power, count })
    count = power = 0
  }
  for (const block of samples) {
    for (let offset = 0; offset < block.length; offset += 2) {
      const value = block.readInt16LE(offset) / 32768
      peak = Math.max(peak, Math.abs(value))
      if (cursor++ >= limit) continue
      power += value ** 2
      if (++count === windowSize) finishWindow()
    }
  }
  finishWindow()
  const gate = Math.max(
    10 ** (-45 / 10),
    windows.reduce((max, w) => Math.max(max, w.power / w.count), 0) / 100,
  )
  const active = windows.filter((window) => window.power / window.count >= gate)
  if (!active.length) return output
  const rms = Math.sqrt(
    active.reduce((sum, w) => sum + w.power, 0) / active.reduce((sum, w) => sum + w.count, 0),
  )
  const gain = Math.min(10 ** (target / 20) / rms, 10 ** (-1 / 20) / peak, 10 ** (24 / 20))
  for (const block of samples)
    for (let offset = 0; offset < block.length; offset += 2)
      block.writeInt16LE(Math.round(gain * block.readInt16LE(offset)), offset)
  return output
}

function fit(path: string, cue: SpeechCue) {
  const duration = voiceDuration(path)
  if (duration > ms(cue.duration) + 0.001)
    throw Error(
      'Narration at ' +
        cue.start +
        ' needs ' +
        Math.ceil(duration) +
        'ms. Extend its duration or shorten the spoken text.',
    )
  return duration
}

export function generatedVoice(plan: Plan, cue: SpeechCue) {
  const { fingerprint } = settings(plan, cue)
  const path = join(plan.root, '.cache/narration', fingerprint + '.wav')
  if (!existsSync(path)) throw Error('Run demogen narration generate ' + plan.scene.id + ' first')
  return { path, duration: fit(path, cue) }
}

export const narration = service('narration', ['voices'], (ctx) => {
  const registry: VoiceRegistry = ctx.get('voices')
  return {
    async generate(plan: Plan, signal: AbortSignal, force = false) {
      const entries = []
      for (const cue of plan.scene.narration) {
        if (!('voice' in cue)) continue
        signal.throwIfAborted()
        const { fingerprint, profile, text } = settings(plan, cue)
        const dir = join(plan.root, '.cache/narration')
        const path = join(dir, fingerprint + '.wav')
        const cached = !force && existsSync(path)
        if (!cached) {
          mkdirSync(dir, { recursive: true, mode: 0o700 })
          const work = mkdtempSync(join(dir, '.voice-'))
          try {
            const audio = join(work, 'voice.wav')
            await registry.get(profile.provider).synthesize(profile, text, audio, signal, plan.assets)
            signal.throwIfAborted()
            fit(audio, cue)
            renameSync(audio, path)
          } finally {
            rmSync(work, { recursive: true, force: true })
          }
        }
        entries.push({ start: cue.start, voice: cue.voice, path, duration: fit(path, cue), cached })
      }
      return entries
    },
  }
})
