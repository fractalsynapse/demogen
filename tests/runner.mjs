import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const temp = mkdtempSync(join(tmpdir(), 'demogen-handoff-'))
const cli = join(temp, 'cli')
const pack = () =>
  join(
    temp,
    execFileSync('npm', ['pack', '--silent', '--pack-destination', temp], {
      cwd: cli,
      encoding: 'utf8',
    }).trim(),
  )
const prepare = (out) =>
  spawnSync(process.execPath, ['scripts/runner-candidate.mjs', out], {
    encoding: 'utf8',
    env: {
      ...process.env,
      DEMOGEN_TARBALL: pack(),
      DEMOGEN_IMAGE: process.env.DEMOGEN_IMAGE || 'demogen:dev',
    },
  })
try {
  for (const path of ['package.json', 'README.md', 'LICENSE', 'dist'])
    cpSync(join('apps/cli', path), join(cli, path), { recursive: true })
  const out = join(temp, 'candidate')
  const result = prepare(out)
  assert.equal(result.status, 0, result.stderr)
  const info = JSON.parse(readFileSync(join(out, 'candidate.json'), 'utf8'))
  assert.equal(info.imageIncluded, false)
  assert.equal(info.tarballSha256, JSON.parse(result.stdout).tarballSha256)
  assert.deepEqual(readFileSync(join(out, 'player.js')), readFileSync(join(cli, 'dist/player.js')))
  assert.match(prepare(out).stderr, /EEXIST/)
  execFileSync('sha256sum', ['--check', 'SHA256SUMS'], { cwd: out, stdio: 'inherit' })
  appendFileSync(join(cli, 'dist/player.js'), '// mismatched player')
  const rejected = join(temp, 'rejected')
  assert.match(prepare(rejected).stderr, /Installed CLI differs from build at dist\/player.js/)
  assert.equal(existsSync(rejected), false)
} finally {
  rmSync(temp, { recursive: true, force: true })
}
