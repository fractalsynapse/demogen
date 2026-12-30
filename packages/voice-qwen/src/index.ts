import { execFile } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { Context } from '@demogen/core'
import type { VoiceProvider, VoiceRegistry } from '@demogen/narration'

const exec = promisify(execFile)
const worker = fileURLToPath(new URL('./qwen3-tts.py', import.meta.url))

const qwen: VoiceProvider = {
  async synthesize(profile, text, output, signal, assets) {
    signal.throwIfAborted()
    if (!('language' in profile)) throw Error('Expected a Qwen3-TTS voice profile')
    const directory = process.env.DEMOGEN_QWEN_MODELS
    if (!directory)
      throw Error('Set DEMOGEN_QWEN_MODELS to the directory containing the Qwen3-TTS checkpoints')
    const model = resolve(directory, profile.model)
    if (!existsSync(resolve(model, 'config.json')))
      throw Error('Missing local Qwen3-TTS checkpoint ' + profile.model)
    const request = resolve(dirname(output), 'speech.json')
    const reference = 'reference' in profile ? assets[profile.reference.asset] : undefined
    writeFileSync(request, JSON.stringify({ model, profile, text, reference }), { mode: 0o600 })
    try {
      await exec(process.env.DEMOGEN_QWEN_PYTHON || 'python3', ['-I', worker, request, output], {
        signal,
        timeout: 30 * 60 * 1000,
        windowsHide: true,
        maxBuffer: 65536,
        env: {
          ...process.env,
          CUDA_VISIBLE_DEVICES: '',
          HF_HUB_OFFLINE: '1',
          HF_HUB_DISABLE_TELEMETRY: '1',
          TRANSFORMERS_OFFLINE: '1',
        },
      })
    } catch (error) {
      signal.throwIfAborted()
      const processError = error as { code?: number | string; killed?: boolean }
      if (processError.code === 'ENOENT' || processError.code === 3)
        throw Error('Set DEMOGEN_QWEN_PYTHON to a Python environment with qwen-tts and CPU PyTorch installed')
      if (processError.killed) throw Error('Qwen3-TTS did not finish within 30 minutes. Use a shorter cue.')
      throw Error(
        'Qwen3-TTS could not synthesize ' +
          profile.model +
          '. Check the local checkpoint and voice settings.',
      )
    }
  },
}

export const qwenPlugin = {
  name: 'voice-qwen',
  inject: ['voices'],
  apply(ctx: Context) {
    const registry: VoiceRegistry = ctx.get('voices')
    ctx.effect(() => registry.register('qwen3-tts', qwen))
  },
}
