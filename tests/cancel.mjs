import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const image = process.env.DEMOGEN_IMAGE ?? 'demogen:dev'
process.env.DEMOGEN_IMAGE = image
const cwd = mkdtempSync(join(tmpdir(), 'demogen-cancel-'))
const cli = resolve('apps/cli/dist/bin.js')
const net = 'demogen-check-' + randomUUID()
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim()
const server = createServer((_req, res) => res.end('ready'))
server.listen(0, '127.0.0.1')
await once(server, 'listening')
let site, network
try {
  network = docker('network', 'create', '--internal', net)
  site = docker(
    'run',
    '-d',
    '--rm',
    '--network',
    net,
    '--network-alias',
    'sample',
    '--entrypoint',
    'python3',
    image,
    '-m',
    'http.server',
    '8000',
    '--directory',
    '/srv',
  )
  execFileSync(process.execPath, [cli, 'project', 'init'], { cwd })
  const env = {
    version: 1,
    url: 'http://sample:8000',
    network: net,
    readiness: ['http://127.0.0.1:' + server.address().port],
  }
  writeFileSync(join(cwd, '.demogen/environments/local.yaml'), JSON.stringify(env))
  writeFileSync(
    join(cwd, '.demogen/scenes/welcome.yaml'),
    JSON.stringify({
      version: 1,
      id: 'welcome',
      steps: [
        { navigate: '/' },
        { assert: { role: 'heading', name: 'Directory listing for /' } },
        { id: 'waiting', hold: '60s' },
      ],
    }),
  )
  const child = spawn(process.execPath, [cli, 'scene', 'capture', 'welcome'], { cwd })
  const exit = once(child, 'close')
  let output = '',
    signalled = false
  child.stderr.on('data', (data) => {
    output += data
    if (!signalled && output.includes('Recording waiting')) {
      signalled = true
      child.kill('SIGINT')
    }
  })
  const timer = setTimeout(() => child.kill('SIGTERM'), 45000)
  const [code] = await exit
  clearTimeout(timer)
  assert.ok(signalled, output)
  assert.equal(code, 130)
  assert.deepEqual(readdirSync(join(cwd, '.demogen/.cache/welcome')), [])
  for (let i = 0; i < 25 && docker('ps', '-aq', '--no-trunc', '--filter', 'network=' + net) !== site; i++)
    await sleep(200)
  assert.equal(docker('ps', '-aq', '--no-trunc', '--filter', 'network=' + net), site)
  console.log('Cancelled capture removed its container and kept the attached fixture available.')
} finally {
  server.close()
  if (site) docker('rm', '--force', site)
  if (network) docker('network', 'rm', network)
  rmSync(cwd, { recursive: true, force: true })
}
