// Maintainer-side packaging only. This does not register a runner or publish artifacts.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { 'save-image': { type: 'boolean' } },
})
const { DEMOGEN_TARBALL: tarball, DEMOGEN_IMAGE: ref } = process.env
if (positionals.length !== 1 || !tarball || !ref || ref.startsWith('-'))
  throw Error('Set DEMOGEN_IMAGE and DEMOGEN_TARBALL, then provide a new directory outside the checkout')
const out = resolve(positionals[0])
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }).trim()
const root = realpathSync(run('git', ['rev-parse', '--show-toplevel']))
const parent = relative(root, realpathSync(dirname(out)))
if (parent !== '..' && !parent.startsWith('../')) throw Error('Runner output must be outside the checkout')
if (realpathSync('.') !== root) throw Error('Run from the Demogen workspace root')
if (
  run('git', [
    'status',
    '--porcelain',
    '--',
    'apps',
    'packages',
    'containers',
    'scripts/build.mjs',
    'scripts/schemas.ts',
    'scripts/CORDIS-LICENSE',
    'package.json',
    'LICENSE',
    'tests/player.mjs',
    'pnpm-lock.yaml',
  ])
)
  throw Error('Commit build inputs before preparing a candidate')
const { name, version } = JSON.parse(readFileSync('apps/cli/package.json', 'utf8'))
const sha = async (file) => {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}
const image = run('docker', ['image', 'inspect', '--format', '{{.Id}}', ref])
if (!/^sha256:[a-f0-9]{64}$/.test(image)) throw Error('Missing immutable image ID')
const docker = (...args) =>
  run('docker', ['run', '--rm', '--network', 'none', '--entrypoint', args[0], image, ...args.slice(1)])
const playwright = docker('node', '-p', 'require("playwright-core/package.json").version')
if (playwright !== JSON.parse(readFileSync('package.json', 'utf8')).devDependencies['playwright-core'])
  throw Error('Runtime differs from pinned Playwright version')
const rt = 'apps/capture-runtime/dist'
const runtimeFiles = [
  'runtime.js',
  'check-player.mjs',
  'THIRD_PARTY_NOTICES.txt',
  'glide.py',
  'dialog.py',
  'record.py',
  'start.sh',
]
const hashes = docker('sha256sum', ...runtimeFiles.map((f) => `/app/${f}`)).split('\n')
for (const [index, file] of runtimeFiles.entries()) {
  const actual = await sha(join(index < 3 ? rt : 'containers', file))
  if (hashes[index]?.split(' ')[0] !== actual) throw Error(`Runtime differs from local build at ${file}`)
}
const temp = mkdtempSync(join(tmpdir(), 'demogen-runner-'))
try {
  const snapshot = join(temp, 'cli.tgz')
  copyFileSync(tarball, snapshot)
  run('npm', [
    'install',
    '--prefix',
    temp,
    '--offline',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    snapshot,
  ])
  const installed = join(temp, 'node_modules', name)
  const files = [
    'LICENSE',
    'README.md',
    'package.json',
    'dist/bin.js',
    'dist/player.js',
    'dist/qwen3-tts.py',
    'dist/THIRD_PARTY_NOTICES.txt',
    ...['project', 'user', 'scene', 'theme', 'environment', 'composition', 'voice'].map(
      (n) => `dist/${n}.schema.json`,
    ),
  ]
  const actual = readdirSync(installed, { recursive: true, withFileTypes: true })
    .filter((d) => !d.isDirectory())
    .map((d) => {
      if (!d.isFile()) throw Error('Unexpected installed file type')
      return relative(installed, join(d.parentPath, d.name))
    })
  if (actual.length !== files.length || actual.some((path) => !files.includes(path)))
    throw Error('Unexpected installed file inventory')
  for (const file of files) {
    if ((await sha(join(installed, file))) !== (await sha(join('apps/cli', file))))
      throw Error(`Installed CLI differs from build at ${file}`)
  }
  const cli = join(temp, 'node_modules/.bin/demogen')
  if (
    run(cli, ['--version']) !== version ||
    JSON.parse(run(cli, ['runtime', 'inspect', '--json'])).id !== image
  )
    throw Error('Incompatible CLI or image')
  mkdirSync(out, { mode: 0o700 })
  try {
    copyFileSync(snapshot, join(out, 'cli.tgz'))
    for (const file of ['LICENSE', 'dist/THIRD_PARTY_NOTICES.txt', 'dist/player.js'])
      copyFileSync(join(installed, file), join(out, file.split('/').at(-1)))
    writeFileSync(join(out, 'runtime-packages.tsv'), `${docker('cat', '/usr/share/demogen-packages.tsv')}\n`)
    if (values['save-image']) run('docker', ['image', 'save', '--output', join(out, 'runtime.tar'), image])
    const info = {
      name,
      version,
      revision: run('git', ['rev-parse', 'HEAD']),
      image,
      playwright,
      tarballSha256: await sha(snapshot),
      imageIncluded: !!values['save-image'],
    }
    writeFileSync(join(out, 'candidate.json'), `${JSON.stringify(info, null, 2)}\n`)
    const sums = []
    for (const file of readdirSync(out).sort()) sums.push(`${await sha(join(out, file))}  ${file}`)
    writeFileSync(join(out, 'SHA256SUMS'), `${sums.join('\n')}\n`)
    console.log(JSON.stringify({ ...info, checksumsSha256: await sha(join(out, 'SHA256SUMS')) }, null, 2))
  } catch (error) {
    rmSync(out, { recursive: true, force: true })
    throw error
  }
} finally {
  if (existsSync(temp)) rmSync(temp, { recursive: true, force: true })
}
