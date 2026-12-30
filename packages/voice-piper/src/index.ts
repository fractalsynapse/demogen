import { execFile } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { promisify } from 'node:util'
import type { Context } from '@demogen/core'
import type { VoiceProvider, VoiceRegistry } from '@demogen/narration'

const exec = promisify(execFile)

const piper: VoiceProvider = {
  async synthesize(profile, text, output, signal) {
    if (!('speed' in profile)) throw Error('Expected a Piper voice profile')
    const directory = process.env.DEMOGEN_PIPER_MODELS
    if (!directory) throw Error('Set DEMOGEN_PIPER_MODELS to the directory containing Piper voice models')
    const model = resolve(directory, profile.model + '.onnx')
    if (!existsSync(model) || !existsSync(model + '.json'))
      throw Error('Missing Piper model or model config for ' + profile.model)
    const script = resolve(dirname(output), 'speech.txt')
    writeFileSync(script, text.replace(/\r?\n/g, ' ') + '\n', { mode: 0o600 })
    try {
      await exec(
        process.env.DEMOGEN_PIPER_BIN || 'piper',
        [
          '--model',
          model,
          '--config',
          model + '.json',
          '--input-file',
          script,
          '--output-file',
          output,
          '--length-scale',
          String(1 / profile.speed),
          '--volume',
          '0.72',
          ...(profile.speaker === undefined ? [] : ['--speaker', String(profile.speaker)]),
        ],
        { signal, timeout: 120000, windowsHide: true, maxBuffer: 65536 },
      )
    } catch (error) {
      signal.throwIfAborted()
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        throw Error('Install Piper TTS or set DEMOGEN_PIPER_BIN to its executable')
      throw Error(
        'Piper could not synthesize voice ' + profile.model + '. Check the executable and model files.',
      )
    }
  },
}

export const piperPlugin = {
  name: 'voice-piper',
  inject: ['voices'],
  apply(ctx: Context) {
    const registry: VoiceRegistry = ctx.get('voices')
    ctx.effect(() => registry.register('piper', piper))
  },
}
