import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assemble } from '@demogen/core'
import { init, load } from '@demogen/project'
import { expect, it } from 'vitest'
import { generatedVoice, narration, type VoiceRegistry, voices } from '../src'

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
