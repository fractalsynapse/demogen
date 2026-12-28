import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { service } from '@demogen/core'
import { ms, type Plan, type SpeechCue, type VoiceProfile } from '@demogen/scene'

export interface VoiceProvider {
  synthesize(profile: VoiceProfile, text: string, output: string, signal: AbortSignal): Promise<void>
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
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([profile, text]))
    .digest('hex')
  return { profile, text, fingerprint }
}

export function voiceDuration(path: string) {
  const bytes = readFileSync(path)
  const tag = (start: number) => bytes.toString('ascii', start, start + 4)
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw Error('Voice provider must produce a PCM WAV')
  let frames = 0
  let samplesPerSec = 0
  let bytesPerFrame = 0
  let dataSize = 0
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
    if (chunk === 'data') dataSize += size
    pos = data + size + (size % 2)
  }
  if (bytesPerFrame) frames = dataSize / bytesPerFrame
  if (!samplesPerSec || !Number.isInteger(frames) || !frames) throw Error('Empty or invalid narration WAV')
  return (frames * 1000) / samplesPerSec
}

function fit(path: string, cue: SpeechCue) {
  const duration = voiceDuration(path)
  if (duration > ms(cue.duration) + 0.001)
    throw Error(
      'Narration at ' +
        cue.start +
        ' needs ' +
        Math.ceil(duration) +
        'ms. Extend its duration or increase voice speed.',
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
            await registry.get(profile.provider).synthesize(profile, text, audio, signal)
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
