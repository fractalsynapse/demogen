import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assemble } from '@demogen/core'
import { type VoiceRegistry, voices } from '@demogen/narration'
import { expect, it, vi } from 'vitest'
import { qwenPlugin } from '../src/index'

it('registers a CPU-only offline worker and passes reference audio as data', async () => {
  const work = mkdtempSync(join(tmpdir(), 'demogen-qwen-'))
  const ctx = await assemble([voices, qwenPlugin])
  const registry: VoiceRegistry = ctx.get('voices')
  try {
    const model = 'Qwen3-TTS-12Hz-0.6B-Base'
    const python = join(work, 'python-fixture')
    const output = join(work, 'output.wav')
    const audio = join(work, 'recording.wav')
    const signal = new AbortController().signal
    const profile = {
      version: 1 as const,
      provider: 'qwen3-tts' as const,
      model,
      language: 'English' as const,
      reference: { asset: 'assets/recording.wav', text: 'The reference sentence.' },
    }
    mkdirSync(join(work, model))
    writeFileSync(join(work, model, 'config.json'), '{}')
    writeFileSync(
      python,
      `#!/usr/bin/env node
const fs = require('node:fs')
const [flag, worker, input, output] = process.argv.slice(2)
if (flag !== '-I' || !fs.existsSync(worker)) process.exit(1)
fs.writeFileSync(output, JSON.stringify({
  ...JSON.parse(fs.readFileSync(input, 'utf8')),
  cuda: process.env.CUDA_VISIBLE_DEVICES,
  offline: process.env.HF_HUB_OFFLINE,
}))
`,
      { mode: 0o700 },
    )
    vi.stubEnv('DEMOGEN_QWEN_MODELS', work)
    vi.stubEnv('DEMOGEN_QWEN_PYTHON', python)
    const provider = registry.get('qwen3-tts')
    await provider.synthesize(profile, 'Read this aloud.\nKeep this new line.', output, signal, {
      [profile.reference.asset]: audio,
    })
    expect(JSON.parse(readFileSync(output, 'utf8'))).toEqual({
      model: join(work, model),
      profile,
      text: 'Read this aloud.\nKeep this new line.',
      reference: audio,
      cuda: '',
      offline: '1',
    })
    const abort = new AbortController()
    abort.abort(Error('Cancelled'))
    await expect(provider.synthesize(profile, 'Text', output, abort.signal, {})).rejects.toThrow('Cancelled')
  } finally {
    vi.unstubAllEnvs()
    try {
      await ctx.fiber.dispose()
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
  }
  expect(() => registry.get('qwen3-tts')).toThrow(/Unknown voice provider/)
})
