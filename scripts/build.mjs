import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { build } from 'esbuild'

const bundle = (entry, outfile, options = {}) =>
  build({
    tsconfig: 'tsconfig.base.json',
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outfile,
    external: ['playwright-core'],
    ...options,
  })
const rt = 'apps/capture-runtime/dist',
  cli = 'apps/cli/dist'
mkdirSync(rt, { recursive: true })
cpSync('tests/player.mjs', rt + '/check-player.mjs')
mkdirSync(cli, { recursive: true })
await bundle('apps/capture-runtime/src/index.ts', rt + '/runtime.js')
cpSync(realpathSync('node_modules/playwright-core'), rt + '/node_modules/playwright-core', {
  recursive: true,
})
if (existsSync('apps/cli/src/index.ts')) {
  await bundle('apps/cli/src/index.ts', cli + '/bin.js', {
    banner: {
      js: "#!/usr/bin/env node\nimport {createRequire} from 'node:module'; const require=createRequire(import.meta.url)",
    },
  })
  await bundle('packages/player/src/index.ts', cli + '/player.js', {
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    minify: true,
  })
  cpSync('packages/voice-qwen/src/qwen3-tts.py', cli + '/qwen3-tts.py')
  cpSync('LICENSE', 'apps/cli/LICENSE')
  await bundle('scripts/schemas.ts', 'scripts/dist/schemas.mjs')
  const { schemas } = await import('./dist/schemas.mjs')
  for (const [name, schema] of Object.entries(schemas))
    writeFileSync(cli + '/' + name + '.schema.json', JSON.stringify(schema, null, 2))
}
const deps = ['cordis', 'cosmokit', 'yaml', 'zod']
const notices = deps
  .map((name) => {
    const dir =
      name === 'cosmokit'
        ? dirname(realpathSync('node_modules/cordis')) + '/cosmokit'
        : 'node_modules/' + name
    const pkg = JSON.parse(readFileSync(dir + '/package.json', 'utf8'))
    return (
      name +
      ' ' +
      pkg.version +
      '\n' +
      readFileSync(name === 'cordis' ? 'scripts/CORDIS-LICENSE' : dir + '/LICENSE', 'utf8')
    )
  })
  .join('\n\n')
for (const dir of [cli, rt]) writeFileSync(dir + '/THIRD_PARTY_NOTICES.txt', notices)
