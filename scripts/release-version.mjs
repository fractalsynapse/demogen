import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function checkVersion(tag, cli, runtime) {
  if (typeof tag !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
    throw Error('Expected an unprefixed major.minor.patch tag without leading zeros')
  if (cli.name !== '@fractalsynapse/demogen' || cli.version !== tag || runtime.version !== tag)
    throw Error('The release tag, CLI and runtime versions must match')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = (app) => JSON.parse(readFileSync(`apps/${app}/package.json`, 'utf8'))
  checkVersion(process.argv[2], manifest('cli'), manifest('capture-runtime'))
}
