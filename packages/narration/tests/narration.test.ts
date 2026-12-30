import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assemble } from '@demogen/core'
import { init, load } from '@demogen/project'
import { expect, it } from 'vitest'
import { generatedVoice, matchDialogue, narration, type VoiceRegistry, voices } from '../src'

function wav() {
  const buffer = Buffer.alloc(44 + 16000)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(buffer.length - 8, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(16000, 24)
  buffer.writeUInt32LE(32000, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(buffer.length - 44, 40)
  return buffer
}

it('matches active dialogue while preserving silence and limiting peaks', () => {
  const quiet = wav()
  for (let offset = 44; offset < 44 + 8000; offset += 2) quiet.writeInt16LE(1000, offset)
  const matched = matchDialogue(quiet, 500, -20)
  expect(matched.readInt16LE(44)).toBe(3277)
  expect(matched.readInt16LE(44 + 8000)).toBe(0)
  expect(quiet.readInt16LE(44)).toBe(1000)
  quiet.writeInt16LE(32767, 44)
  expect(matchDialogue(quiet, 500, -20).readInt16LE(44)).toBeLessThan(29210)
  expect(matchDialogue(wav(), 500, -20)).toEqual(wav())
})

it('caches synthesized speech by provider profile and spoken text and verifies its time slot', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-voice-'))
  const ctx = await assemble([voices, narration])
  try {
    const root = init(dir)
    const path = join(root, 'scenes/speech.yaml')
    const source = {
      version: 1,
      id: 'speech',
      mode: 'composition',
      duration: '3s',
      narration: [
        { voice: 'demo', text: 'An explanation.', speech: 'A demonstration.', start: 700, duration: '1s' },
      ],
    }
    writeFileSync(path, JSON.stringify(source))
    writeFileSync(join(root, 'voices/demo.yaml'), 'version: 1\nprovider: fixture\nmodel: demo')
    const registry: VoiceRegistry = ctx.get('voices')
    let runs = 0
    const dispose = registry.register('fixture', {
      async synthesize(profile, text, output) {
        expect(profile.model).toBe('demo')
        expect(text).toBe('A demonstration.')
        runs++
        writeFileSync(output, wav())
      },
    })
    const plan = load(root, 'speech')
    const signal = new AbortController().signal
    const clip = plan.scene.narration[0]
    if (!('voice' in clip)) throw Error('Expected a generated voice cue')
    expect(() => generatedVoice(plan, clip)).toThrow(/narration generate/)
    expect(await ctx.get('narration').generate(plan, signal)).toMatchObject([
      { duration: 500, cached: false },
    ])
    expect(await ctx.get('narration').generate(plan, signal)).toMatchObject([{ duration: 500, cached: true }])
    expect(runs).toBe(1)
    expect(generatedVoice(plan, clip).duration).toBe(500)
    expect(() => generatedVoice(plan, { ...clip, duration: 450 })).toThrow(/needs 500ms/)
    expect(() => generatedVoice(plan, { ...clip, speech: 'New words.' })).toThrow(/narration generate/)
    dispose()
    await expect(ctx.get('narration').generate(plan, signal, true)).rejects.toThrow(/Unknown voice provider/)
    expect(generatedVoice(plan, clip).duration).toBe(500)
  } finally {
    await ctx.fiber.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

it('invalidates cached speech when the reference recording changes in place', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-reference-'))
  const ctx = await assemble([voices, narration])
  try {
    const root = init(dir)
    writeFileSync(
      join(root, 'scenes/story.yaml'),
      'version: 1\nid: story\nmode: composition\nduration: 2s\nnarration: [{voice: narrator, text: A story., start: 0, duration: 1s}]',
    )
    writeFileSync(
      join(root, 'voices/narrator.yaml'),
      `version: 1
provider: qwen3-tts
model: Qwen3-TTS-12Hz-0.6B-Base
reference: {asset: assets/ref.wav, text: A reference.}
`,
    )
    const reference = join(root, 'assets/ref.wav')
    const registry: VoiceRegistry = ctx.get('voices')
    registry.register('qwen3-tts', {
      async synthesize(_profile, _text, output, _signal, assets) {
        expect(assets['assets/ref.wav']).toBe(reference)
        writeFileSync(output, wav())
      },
    })
    expect(() => load(root, 'story')).toThrow(/voices\/narrator.yaml:4:\d+ Missing asset/)
    writeFileSync(reference, wav())
    const plan = load(root, 'story')
    const signal = new AbortController().signal
    const [first] = await ctx.get('narration').generate(plan, signal)
    expect(first.cached).toBe(false)
    const replacement = wav()
    replacement.writeInt16LE(1234, 44)
    writeFileSync(reference, replacement)
    const [second] = await ctx.get('narration').generate(plan, signal)
    expect(second.cached).toBe(false)
    expect(second.path).not.toBe(first.path)
    expect(await ctx.get('narration').generate(plan, signal)).toMatchObject([{ cached: true }])
  } finally {
    await ctx.fiber.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})
