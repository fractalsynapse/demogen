import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { parse } from 'yaml'
import { checkVersion } from '../scripts/release-version.mjs'

const read = (name) => readFileSync(name, 'utf8')
const cli = JSON.parse(read('apps/cli/package.json'))
const runtime = JSON.parse(read('apps/capture-runtime/package.json'))
checkVersion(cli.version, cli, runtime)
checkVersion('12.34.56', { ...cli, version: '12.34.56' }, { version: '12.34.56' })
for (const version of ['v1.2.3', '1.2', '01.2.3', '1.02.3', '1.2.03', '1.2.3-rc', '1.2.3+1', '1x2x3']) {
  assert.throws(() => checkVersion(version, { ...cli, version }, { version }), /major.minor.patch/)
}
assert.throws(() => checkVersion(cli.version, cli, { version: 'other' }), /must match/)
assert.equal(cli.repository.url, 'git+https://github.com/fractalsynapse/demogen.git')
assert.equal(cli.publishConfig.access, 'public')
assert.ok(read('containers/Dockerfile').includes('org.opencontainers.image.version=' + cli.version + '\n'))
execFileSync('bash', ['-n', 'scripts/publish-image.sh'])
const workflow = (name) => parse(read(`.github/workflows/${name}.yml`))
const development = workflow('development')
const production = workflow('production')
const release = workflow('release')
assert.deepEqual(development.on.push, { 'branches-ignore': ['main'] })
assert.deepEqual(development.on.pull_request.branches, ['staging', 'main'])
assert.deepEqual(production.on, { push: { branches: ['main'] } })
assert.deepEqual(release.on, { push: { tags: ['[0-9]+.[0-9]+.[0-9]+'] } })
assert.equal(release.jobs.npm.needs, 'image')
assert.equal(release.jobs.npm.environment, 'npm')
assert.equal(release.jobs.npm.permissions['id-token'], 'write')
assert.equal(release.jobs.npm.permissions.packages, undefined)
const verifyJob = release.jobs.verify_npm
assert.deepEqual(verifyJob.needs, ['image', 'npm'])
assert.deepEqual(verifyJob.permissions, { contents: 'read' })
assert.equal(verifyJob.environment, undefined)
const publishStep = release.jobs.npm.steps.find((step) => step.run?.includes('npm publish'))
assert.ok(publishStep)
const verifyStep = verifyJob.steps.find((step) => step.run)
assert.match(verifyStep.run, /--retry 36 .*--retry-delay 10/)
assert.deepEqual(
  Object.values(release.jobs).flatMap((job) => job.steps.filter((step) => step.run?.includes('npm publish'))),
  [publishStep],
)
assert.equal(verifyStep.env.EXPECTED_SHA256, publishStep.env.EXPECTED_SHA256)
const artifactInput = (job) => job.steps.find((step) => step.uses?.startsWith('actions/download-artifact@'))
assert.deepEqual(artifactInput(verifyJob), artifactInput(release.jobs.npm))
for (const flow of [development, production, release]) {
  assert.deepEqual(flow.permissions, { contents: 'read' })
  for (const job of Object.values(flow.jobs)) {
    if (job !== release.jobs.npm) assert.equal(job.permissions?.['id-token'], undefined)
    if (flow === development) assert.equal(job.permissions?.packages, undefined)
    for (const step of job.steps) {
      if (step.run) execFileSync('bash', ['-n'], { input: step.run })
      if (step.uses?.startsWith('actions/')) assert.match(step.uses, /@[a-f0-9]{40}$/)
    }
  }
}
const desktop = parse(read('.github/actions/desktop/action.yml'))
for (const step of desktop.runs.steps) execFileSync('bash', ['-n'], { input: step.run })

// Execute the actual job step against a private HTTP server. Redirect curl's
// registry read and shorten the delay while keeping its retry behavior intact.
const temp = mkdtempSync(join(tmpdir(), 'demogen-release-check-'))
const artifact = 'verified artifact fixture'
const integrity = `sha512-${createHash('sha512').update(artifact).digest('base64')}`
const sha256 = createHash('sha256').update(artifact).digest('hex')
let attempts = 0
let responseIntegrity = integrity
const server = createServer((req, res) => {
  attempts += 1
  if (req.url !== `/demogen/${cli.version}` || attempts === 1) {
    res.writeHead(404).end()
    return
  }
  res.end(JSON.stringify({ name: cli.name, version: cli.version, dist: { integrity: responseIntegrity } }))
})
try {
  const archiveDir = join(temp, 'verified')
  mkdirSync(archiveDir)
  const archive = join(archiveDir, 'cli.tgz')
  writeFileSync(archive, artifact)
  const bashEnv = join(temp, 'curl-fixture.sh')
  writeFileSync(
    bashEnv,
    `curl() {
  local index
  local -a args=("$@")
  for index in "\${!args[@]}"; do
    case "\${args[index]}" in
      --retry-delay) args[index+1]=0 ;;
      https://registry.npmjs.org/@fractalsynapse/demogen/*)
        args[index]="$TEST_REGISTRY/demogen/$GITHUB_REF_NAME" ;;
    esac
  done
  command curl "\${args[@]}"
}
`,
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const run = () =>
    promisify(execFile)('bash', ['-eo', 'pipefail', '-c', verifyStep.run], {
      env: {
        ...process.env,
        BASH_ENV: bashEnv,
        RUNNER_TEMP: temp,
        GITHUB_REF_NAME: cli.version,
        EXPECTED_SHA256: sha256,
        TEST_REGISTRY: `http://127.0.0.1:${server.address().port}`,
      },
      timeout: 10000,
    })
  await run()
  assert.equal(attempts, 2)
  await run()
  assert.equal(attempts, 3)
  responseIntegrity = 'sha512-different'
  await assert.rejects(run(), /Registry integrity .* differs/)
  assert.equal(attempts, 4)
  writeFileSync(archive, 'unexpected bytes')
  await assert.rejects(run(), /checksum did NOT match/)
  assert.equal(attempts, 4)
} finally {
  server.close()
  rmSync(temp, { recursive: true })
}

console.log('Release triggers, permissions, registry retries and integrity checks passed')
