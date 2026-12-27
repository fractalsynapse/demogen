import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const read = (file) => readFileSync(file, 'utf8')
for (const group of ['apps', 'packages']) {
  for (const name of readdirSync(group)) {
    const dir = join(group, name)
    const refs = JSON.parse(read(join(dir, 'tsconfig.json'))).references ?? []
    const allowed = new Set(refs.map((r) => resolve(dir, r.path)))
    const pkg = JSON.parse(read(join(dir, 'package.json')))
    if (group === 'packages' && pkg.exports !== './src/index.ts')
      throw Error('Missing public entrypoint ' + name)
    const src = join(dir, 'src')
    for (const file of readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.ts'))) {
      const path = join(src, file)
      const { importedFiles } = ts.preProcessFile(read(path), true, true)
      for (const { fileName: spec } of importedFiles) {
        if (spec.startsWith('.')) {
          if (relative(src, resolve(path, '..', spec)).startsWith('..'))
            throw Error('Cross-package relative import ' + path)
        } else if (spec.startsWith('@demogen/')) {
          const dep = resolve('packages', spec.slice('@demogen/'.length))
          if (!allowed.has(dep) || (group === 'packages' && !pkg.dependencies[spec]))
            throw Error('Undeclared dependency ' + path + ' -> ' + spec)
        }
        if (['core', 'player'].includes(name) && spec.startsWith('node:'))
          throw Error('Node import in browser code')
      }
    }
  }
}
