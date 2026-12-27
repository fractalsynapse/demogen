import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { promisify } from 'node:util'
import { service } from '@demogen/core'
import type { Environment } from '@demogen/scene'

const exec = promisify(execFile)
export async function ready(env: Environment, signal: AbortSignal) {
  for (const url of env.readiness ?? [env.url]) {
    for (let i = 0; i < 40; i++) {
      signal.throwIfAborted()
      const r = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]) }).catch(
        () => null,
      )
      await r?.body?.cancel()
      if (r?.ok) break
      if (i === 39) throw Error('Readiness check failed for ' + new URL(url).origin)
      await wait(500)
    }
  }
}
export function manager(root: string, env: Environment, signal: AbortSignal) {
  const key = createHash('sha256').update(JSON.stringify(env)).digest('hex').slice(0, 16)
  const state = join(root, '.cache', key + '.json')
  const files = env.compose?.flatMap((f) => ['-f', resolve(root, f)]) ?? []
  const docker = async (args: string[], cancel = true) =>
    (await exec('docker', args, { signal: cancel ? signal : undefined, timeout: 300000 })).stdout
  const compose = (project: string, ...args: string[]) =>
    docker(['compose', '--env-file', '/dev/null', '-p', project, ...files, ...args], args[0] !== 'down')
  async function down() {
    if (env.lifecycle === 'attach' || !existsSync(state)) return false
    const { project, configHash } = JSON.parse(readFileSync(state, 'utf8'))
    if (!/^demogen-[a-f0-9-]{36}$/.test(project)) throw Error('Invalid ownership record')
    const config = await docker(
      ['compose', '--env-file', '/dev/null', '-p', project, ...files, 'config', '--format', 'json'],
      false,
    )
    if (createHash('sha256').update(config).digest('hex') !== configHash)
      throw Error('Compose changed, retaining managed project ' + project)
    await compose(project, 'down', '--volumes')
    unlinkSync(state)
    return true
  }
  async function up() {
    if (env.lifecycle === 'attach' || existsSync(state)) {
      await ready(env, signal)
      return false
    }
    if (!files.length) throw Error('Managed environment needs Compose files')
    const project = 'demogen-' + randomUUID()
    const config = await compose(project, 'config', '--format', 'json')
    const data = JSON.parse(config)
    for (const resource of [
      ...Object.values<any>(data.networks ?? {}),
      ...Object.values<any>(data.volumes ?? {}),
    ]) {
      if (resource.external || !resource.name?.startsWith(project + '_'))
        throw Error('Managed environments require private resources')
    }
    for (const s of Object.values<any>(data.services)) {
      if (
        s.container_name ||
        s.network_mode ||
        s.volumes?.some((v: any) => v.type === 'bind' && !v.read_only)
      )
        throw Error('Shared container name, network or writable bind')
      for (const p of s.ports ?? [])
        if (p.published)
          await new Promise<void>((ok, fail) => {
            const server = createServer()
            server.once('error', fail)
            server.listen(Number(p.published), p.host_ip, () => server.close(() => ok()))
          })
    }
    mkdirSync(join(root, '.cache'), { recursive: true })
    writeFileSync(
      state,
      JSON.stringify({ project, configHash: createHash('sha256').update(config).digest('hex') }),
      { flag: 'wx' },
    )
    try {
      await compose(project, 'up', '--wait', '--build')
      await ready(env, signal)
      return true
    } catch (e) {
      await down()
      throw e
    }
  }
  return {
    up,
    down,
    status: async () => {
      await ready(env, signal)
      return { ready: true, managed: existsSync(state) }
    },
  }
}
export const environment = service('environment', [], () => ({ manager }))
