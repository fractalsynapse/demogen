import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { service } from '@demogen/core'
import { checkAnchors, identifier, type Plan, schemas } from '@demogen/scene'
import { LineCounter, parseDocument } from 'yaml'
export const hash = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')
export function discover(start: string) {
  let dir = resolve(start)
  if (dir.endsWith(sep + '.demogen')) return dir
  while (!existsSync(join(dir, '.demogen/project.yaml'))) {
    if (dirname(dir) === dir) throw Error('Missing .demogen/project.yaml. Run demogen project init')
    dir = dirname(dir)
  }
  return join(dir, '.demogen')
}
export function init(start: string) {
  const root = resolve(start, '.demogen')
  mkdirSync(root)
  for (const dir of ['scenes', 'users', 'themes', 'environments', 'assets', 'fixtures', 'voices'])
    mkdirSync(join(root, dir))
  for (const [path, data] of Object.entries({
    '.gitignore': 'output/\n.cache/\n',
    'project.yaml': 'version: 1\nname: Demo\nenvironment: local\n',
    'environments/local.yaml': 'version: 1\nurl: http://localhost:3000\nnetwork: host\n',
    'scenes/welcome.yaml':
      'version: 1\nid: welcome\nsteps:\n  - navigate: /\n  - hold: 3s\noverlays:\n  - {kind: text, start: start, duration: 2s, text: Welcome, fadeIn: 300ms}\n',
  }))
    writeFileSync(join(root, path), data)
  return root
}
export function read<K extends keyof typeof schemas>(
  root: string,
  kind: K,
  name?: string,
): ReturnType<(typeof schemas)[K]['parse']> {
  const path =
    name === undefined ? join(root, 'project.yaml') : join(root, kind + 's', identifier.parse(name) + '.yaml')
  const lc = new LineCounter()
  const doc = parseDocument(readFileSync(path, 'utf8'), { lineCounter: lc, prettyErrors: false })
  if (doc.errors.length || doc.warnings.length)
    throw Error(path + ': ' + [...doc.errors, ...doc.warnings][0].message)
  const result = schemas[kind].safeParse(doc.toJS({ maxAliasCount: 10 }))
  if (!result.success) {
    const e = result.error.issues[0]
    const node = doc.getIn(e.path, true) as any
    const pos = lc.linePos(node?.range?.[0] ?? 0)
    throw Error(path + ':' + pos.line + ':' + pos.col + ' ' + e.path.join('.') + ' ' + e.message)
  }
  return result.data as ReturnType<(typeof schemas)[K]['parse']>
}
export function list(root: string, kind = 'scenes') {
  if (kind !== 'scenes' && !existsSync(join(root, kind))) return []
  return readdirSync(join(root, kind))
    .filter((s) => s.endsWith('.yaml'))
    .sort()
    .map((s) => s.slice(0, -5))
}
export function load(root: string, name: string, environment?: string): Plan {
  const project = read(root, 'project')
  const scene = read(root, 'scene', name)
  if (scene.id !== name) throw Error('Scene id must match filename ' + name)
  const scenePath = join(root, 'scenes', name + '.yaml')
  function failure(message: string, token: string, source = scenePath): never {
    const lines = readFileSync(source, 'utf8').split('\n')
    const i = lines.findIndex((line) => line.includes(token))
    throw Error(source + ':' + (i + 1) + ':' + (1 + (lines[i]?.indexOf(token) ?? 0)) + ' ' + message)
  }
  try {
    checkAnchors(scene)
  } catch (e) {
    const message = (e as Error).message
    failure(message, message.replace(/^.*anchor /, ''))
  }
  const themeName = scene.theme ?? project.theme
  const theme = themeName ? read(root, 'theme', themeName) : undefined
  const assets: Record<string, string> = Object.create(null)
  function asset(file: string, source = scenePath) {
    if (!existsSync(resolve(root, file))) failure('Missing asset ' + file, file, source)
    const path = realpathSync(resolve(root, file))
    if (
      relative(realpathSync(root), path).startsWith('..') ||
      !statSync(path).isFile() ||
      !/^(assets|fixtures)\//.test(file) ||
      file.includes('..')
    )
      failure('Expected file in assets/ or fixtures/', file, source)
    assets[file] = path
    return hash(readFileSync(path))
  }
  for (const layout of scene.layouts) if (layout.asset) asset(layout.asset)
  for (const layer of scene.overlays) {
    if (layer.asset) asset(layer.asset)
    if (layer.font) asset(layer.font)
    if (layer.shot?.markers) asset(layer.shot.markers)
  }
  if (theme?.font) asset(theme.font)
  const voices = Object.fromEntries(
    [
      ...new Set(
        scene.narration.flatMap((cue) => {
          if ('voice' in cue) return [cue.voice]
          asset(cue.asset)
          return []
        }),
      ),
    ].map((id) => {
      const profile = read(root, 'voice', id)
      if ('reference' in profile) asset(profile.reference.asset, join(root, 'voices', `${id}.yaml`))
      return [id, profile]
    }),
  )
  const speech = Object.keys(voices).length ? { voices } : {}
  if (scene.mode === 'composition') return { scene, theme, assets, root, ...speech }
  const envName = environment ?? scene.environment ?? project.environment
  if (!envName) throw Error('Capture scene ' + name + ' requires an environment')
  const env = read(root, 'environment', envName)
  const user = scene.user ? read(root, 'user', scene.user) : undefined
  for (const path of [env.url, ...(env.readiness ?? []), user?.path, ...scene.steps.map((s) => s.navigate)]) {
    if (!path) continue
    const url = new URL(path, env.url)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
      throw Error('Expected HTTP(S) URL without embedded credentials')
  }
  const files = scene.steps.flatMap((s) =>
    s.upload ? [asset(s.upload.file)] : s.download?.expect ? [asset(s.download.expect)] : [],
  )
  const interaction = project.interaction ?? {}
  return {
    scene,
    env,
    user,
    theme,
    interaction,
    assets,
    root,
    ...speech,
    fingerprint: hash(JSON.stringify([scene.steps, interaction, env, user, files])),
  }
}
export const projectPlugin = service('project', ['scene'], () => ({ discover, init, load, list, read }))
