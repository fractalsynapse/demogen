import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { type Args, commands, group } from '@demogen/commands'
import { atomic, composition } from '@demogen/composition'
import { assemble, type Component, type Composition, version, webVtt } from '@demogen/core'
import { environment } from '@demogen/environment-compose'
import { narration, voices } from '@demogen/narration'
import { projectPlugin } from '@demogen/project'
import { runtime } from '@demogen/runtime-docker'
import { scenePlugin } from '@demogen/scene'
import { piperPlugin } from '@demogen/voice-piper'
import { qwenPlugin } from '@demogen/voice-qwen'

const player = () => readFileSync(new URL('./player.js', import.meta.url), 'utf8')
const controller = new AbortController()
const signal = controller.signal
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.once(sig, () => controller.abort())
const start = (a: Args) => resolve(String(a.options.project ?? process.cwd()))
const base = (a: Args) => (a.options.output ? resolve(String(a.options.output)) : undefined)
const preset: Component[] = [
  commands,
  scenePlugin,
  projectPlugin,
  runtime,
  environment,
  voices,
  piperPlugin,
  qwenPlugin,
  narration,
  composition,
  group('narration', ['project', 'narration'], (ctx) => {
    const p: typeof import('@demogen/project') = ctx.get('project')
    return {
      generate: async (a) => {
        const root = p.discover(start(a))
        const ids = a.options.all ? p.list(root) : a.name ? [a.name] : []
        if (!ids.length) throw Error('Specify a scene or --all')
        const plans = ids.map((id) => p.load(root, id, a.options.environment as string | undefined))
        const results = []
        for (const plan of plans) {
          const clips = await ctx.get('narration').generate(plan, signal, a.options.force === true)
          results.push({ id: plan.scene.id, clips })
        }
        return results
      },
    }
  }),
  group('project', ['project', 'captureRuntime', 'composition'], (ctx) => {
    const p: typeof import('@demogen/project') = ctx.get('project')
    return {
      init: (a) => p.init(start(a)),
      validate: (a) => {
        const root = p.discover(start(a))
        p.read(root, 'project')
        for (const name of p.list(root, 'environments')) p.read(root, 'environment', name)
        for (const name of p.list(root, 'users')) p.read(root, 'user', name)
        for (const name of p.list(root, 'voices')) p.read(root, 'voice', name)
        for (const name of p.list(root, 'themes')) p.read(root, 'theme', name)
        return p.list(root).map((id) => {
          const plan = p.load(root, id)
          if (!plan.env) ctx.get('composition').compile(plan, undefined, true)
          return id
        })
      },
      doctor: async (a) => ({
        root: p.discover(start(a)),
        runtime: await ctx.get('captureRuntime').inspect(),
      }),
    }
  }),
  group('runtime', ['captureRuntime'], (ctx) => ({
    inspect: () => ctx.get('captureRuntime').inspect(),
    doctor: () => ctx.get('captureRuntime').inspect(),
    install: () => ctx.get('captureRuntime').inspect(true),
  })),
  group('environment', ['project', 'environment'], (ctx) => {
    const p: typeof import('@demogen/project') = ctx.get('project')
    const run = (verb: 'up' | 'down' | 'status') => (a: Args) => {
      const root = p.discover(start(a))
      const name = a.name ?? p.read(root, 'project').environment
      if (!name) throw Error('Specify an environment or configure a project default')
      const env = p.read(root, 'environment', name)
      return ctx.get('environment').manager(root, env, signal)[verb]()
    }
    return {
      list: (a) => p.list(p.discover(start(a)), 'environments'),
      status: run('status'),
      up: run('up'),
      down: run('down'),
    }
  }),
]
function workflow(namespace: string) {
  return group(namespace, ['project', 'composition', 'environment', 'captureRuntime'], (ctx) => {
    const p: typeof import('@demogen/project') = ctx.get('project')
    const engine: typeof import('@demogen/composition') = ctx.get('composition')
    const docker: typeof import('@demogen/runtime-docker') = ctx.get('captureRuntime')
    async function deliver(c: Composition, out: string, format: string, silent = false) {
      if (['standalone', 'web'].includes(format)) return engine.publish(c, out, player(), format)
      if (!['mp4', 'webm'].includes(format)) throw Error('Expected mp4, webm, standalone or web')
      mkdirSync(out, { recursive: true })
      const work = mkdtempSync(join(out, '.render-'))
      const path = join(out, c.id + (silent ? '-silent' : '') + '.' + format)
      try {
        writeFileSync(join(work, 'archive.json'), JSON.stringify(c))
        writeFileSync(join(work, 'player.js'), player())
        await docker.execute(
          work,
          { format, render: true, silent, timelineAudio: !!(c.narration?.length || c.captions?.length) },
          'none',
          signal,
        )
        renameSync(join(work, 'movie.' + format), path)
        if (c.captions?.length) atomic(path.slice(0, -format.length) + 'vtt', webVtt(c.captions))
        return path
      } finally {
        rmSync(work, { recursive: true, force: true })
      }
    }
    async function render(a: Args) {
      if (!a.name) throw Error('Provide a .demogen archive or standalone script')
      if (a.options.format && !['mp4', 'webm'].includes(String(a.options.format)))
        throw Error('Expected mp4 or webm')
      const c = engine.extract(readFileSync(a.name, 'utf8'))
      return deliver(
        c,
        base(a) ?? dirname(resolve(a.name)),
        String(a.options.format ?? 'mp4'),
        a.options.silent === true,
      )
    }
    const processScene = (verb: string) => async (a: Args) => {
      const root = p.discover(start(a))
      if (a.options.format && !['mp4', 'webm', 'web', 'standalone', 'all'].includes(String(a.options.format)))
        throw Error('Unsupported output format')
      const names = a.options.all || (!a.name && verb === 'validate') ? p.list(root) : a.name ? [a.name] : []
      if (!names.length) throw Error('Specify a scene or --all')
      const plans = names.map((n) => p.load(root, n, a.options.environment as string | undefined))
      const results = []
      for (const plan of plans) {
        const id = plan.scene.id
        const dir = join(base(a) ?? join(root, 'output'), id)
        const cache = join(root, '.cache', id)
        const pointer = join(cache, 'current')
        const archive = join(dir, id + '.demogen')
        if (verb === 'validate') {
          results.push(
            plan.env
              ? { id, fingerprint: plan.fingerprint, steps: plan.scene.steps.length }
              : {
                  id,
                  mode: 'composition',
                  duration: engine.compile(plan, undefined, true).duration,
                  steps: 0,
                },
          )
          continue
        }
        if (!plan.env && namespace === 'scene' && (verb === 'capture' || verb === 'run'))
          throw Error(id + ' is a composition-only scene. Use scene build')
        if (namespace === 'scene' && plan.env) {
          const manager = ctx.get('environment').manager(root, plan.env, signal)
          const owned = await manager.up()
          try {
            const capture = await docker.capture(plan, cache, signal, verb === 'run')
            if (capture) atomic(pointer, capture)
            if (verb !== 'build') {
              results.push(capture ?? id)
              continue
            }
          } finally {
            if (owned) await manager.down()
          }
        }
        if (plan.env && !existsSync(pointer)) throw Error('Run scene capture ' + id + ' first')
        const c = engine.compile(plan, plan.env ? readFileSync(pointer, 'utf8') : undefined)
        if (verb === 'inspect') {
          results.push({
            id,
            duration: c.duration,
            chapters: c.chapters,
            ...(c.beats ? { beats: c.beats } : {}),
            events: c.events,
            ...(c.narration ? { narration: c.narration } : {}),
            ...(c.captions ? { captions: c.captions } : {}),
          })
          continue
        }
        if (verb === 'preview') {
          const js = readFileSync(String(await deliver(c, dir, 'standalone')))
          const server = createServer((req, res) => {
            if (req.url === '/demo.js') {
              res.setHeader('Content-Type', 'application/javascript')
              res.end(js)
            } else
              res.end(
                '<script src="/demo.js"></script><demogen-player scene="' +
                  id +
                  '" controls></demogen-player>',
              )
          })
          server.listen(0, '127.0.0.1')
          await once(server, 'listening')
          console.error('http://127.0.0.1:' + (server.address() as any).port)
          signal.addEventListener('abort', () => server.close(), { once: true })
          await once(server, 'close')
          continue
        }
        mkdirSync(dir, { recursive: true })
        atomic(archive, JSON.stringify(c))
        results.push(archive)
        const format =
          namespace === 'export' ? verb : (a.options.format ?? (namespace === 'scene' ? 'standalone' : null))
        if (format)
          for (const f of format === 'all' ? ['standalone', 'web', 'mp4', 'webm'] : [String(format)])
            results.push(await deliver(c, dir, f, a.options.silent === true))
      }
      return results
    }
    if (namespace === 'video') return { render } as Record<string, (a: Args) => unknown>
    const actions =
      namespace === 'export'
        ? ['standalone', 'web']
        : namespace === 'scene'
          ? ['validate', 'run', 'capture', 'build']
          : ['build', 'preview', 'inspect']
    const api = Object.fromEntries(actions.map((verb) => [verb, processScene(verb)])) as Record<
      string,
      (a: Args) => unknown
    >
    if (namespace === 'scene') api.list = (a) => p.list(p.discover(start(a)))
    return api
  })
}
async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      project: { type: 'string' },
      output: { type: 'string' },
      environment: { type: 'string' },
      format: { type: 'string' },
      json: { type: 'boolean' },
      all: { type: 'boolean' },
      silent: { type: 'boolean' },
      force: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  })
  const ctx = await assemble([...preset, ...['scene', 'composition', 'export', 'video'].map(workflow)])
  try {
    const api = ctx.get('commands')
    const [ns, verb, name, ...rest] = positionals
    if (rest.length) throw Error('Unexpected arguments')
    const result = values.version
      ? version
      : values.help || !ns
        ? 'Demogen ' +
          version +
          '\n\n' +
          api
            .list()
            .map((k: string) => '  demogen ' + k)
            .join('\n') +
          '\n\n--project <dir>  --environment <id>  --output <dir>  --all  --json  --format standalone|web|mp4|webm|all  --silent (video)  --force (narration)'
        : await api.execute(ns + ' ' + verb, { name, options: values })
    console.log(
      values.json
        ? JSON.stringify(result)
        : typeof result === 'string'
          ? result
          : JSON.stringify(result, null, 2),
    )
  } finally {
    await ctx.fiber.dispose()
  }
}
main().catch((e) => {
  console.error(
    process.argv.includes('--json') ? JSON.stringify({ error: e.message }) : 'demogen: ' + e.message,
  )
  process.exitCode = signal.aborted ? 130 : 1
})
