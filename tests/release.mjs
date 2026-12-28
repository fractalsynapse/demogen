import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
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
console.log('Release version, workflow triggers, permissions and shell syntax passed')
