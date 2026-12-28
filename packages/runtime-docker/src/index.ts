import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import { image, protocol, service, version } from '@demogen/core'
import type { CapturePlan } from '@demogen/scene'

const exec = promisify(execFile)
const ref = () => process.env.DEMOGEN_IMAGE || image
export async function inspect(pull = false) {
  if (pull) await exec('docker', ['pull', ref()])
  const { stdout } = await exec('docker', [
    'image',
    'inspect',
    ref(),
    '--format',
    '{{.Id}} {{index .Config.Labels "org.opencontainers.image.version"}} {{index .Config.Labels "org.opencontainers.image.demogen.narration"}}',
  ])
  const [id, tag, narration] = stdout.trim().split(' ')
  if (tag !== version) throw Error('Expected Demogen runtime ' + version)
  return { id, version, narration: narration === '1' }
}
export async function execute(
  work: string,
  data: Record<string, unknown>,
  network: string,
  signal: AbortSignal,
) {
  const { id, narration } = await inspect()
  if (data.timelineAudio && !narration) throw Error('Use a Demogen runtime image with narration support')
  signal.throwIfAborted()
  const name = 'demogen-' + randomUUID()
  const child = spawn('docker', [
    'run',
    '--init',
    '--rm',
    '-i',
    '--name',
    name,
    '--network',
    network,
    '--shm-size=1g',
    '--user',
    process.getuid!() + ':' + process.getgid!(),
    '-v',
    work + ':/work',
    id,
    ...(data.render ? ['render'] : []),
  ])
  const exit = once(child, 'close')
  let done = false,
    error = '',
    diag = ''
  const stop = () => {
    void exec('docker', ['stop', '-t', '2', name]).catch(() => {})
  }
  const timeout = setTimeout(stop, 60 * 60 * 1000)
  signal.addEventListener('abort', stop)
  const lines = createInterface({ input: child.stdout })
  lines.on('line', (line) => {
    if (!line.startsWith('{')) return
    try {
      const msg = JSON.parse(line)
      if (msg.version !== version || msg.protocol !== protocol) throw Error()
      if (msg.step) process.stderr.write('Recording ' + msg.step + '\n')
      if (msg.error) error = msg.error
      if (msg.done) done = true
    } catch {
      error = 'Invalid capture protocol'
      stop()
    }
  })
  child.stderr.on('data', (buf) => {
    diag = (diag + buf).slice(-800)
  })
  child.stdin.on('error', () => {})
  child.stdin.end(JSON.stringify({ ...data, protocol, version }))
  try {
    const [code] = await exit
    signal.throwIfAborted()
    if (code || error || !done) throw Error(error || 'Runtime failed ' + (data.values ? '' : diag))
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', stop)
    if (!done) await exec('docker', ['rm', '--force', name]).catch(() => {})
  }
}
export async function capture(plan: CapturePlan, dir: string, signal: AbortSignal, dry = false) {
  const files = [
    ...new Set(
      plan.scene.steps.flatMap((s) => [s.upload?.file, s.download?.expect]).filter((f): f is string => !!f),
    ),
  ]
  if (new Set(files.map((f) => basename(f))).size !== files.length) throw Error('Ambiguous fixture names')
  const values = Object.fromEntries(
    (plan.user?.fields ?? []).map((f) => {
      if (!process.env[f.valueFrom]) throw Error('Missing ' + f.valueFrom)
      return [f.valueFrom, process.env[f.valueFrom]]
    }),
  )
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const work = mkdtempSync(join(dir, '.run-'))
  try {
    mkdirSync(join(work, 'fixtures'))
    for (const file of files) copyFileSync(plan.assets[file], join(work, 'fixtures', basename(file)))
    await execute(
      work,
      {
        plan: { ...plan, root: undefined, assets: undefined },
        values,
        dry,
        files: files.map((f) => 'fixtures/' + basename(f)),
      },
      plan.env.network ?? 'bridge',
      signal,
    )
    if (dry) return
    const dest = join(dir, 'capture-' + randomUUID())
    rmSync(join(work, 'fixtures'), { recursive: true })
    renameSync(work, dest)
    return dest
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}
export const runtime = service('captureRuntime', [], () => ({ inspect, execute, capture }))
