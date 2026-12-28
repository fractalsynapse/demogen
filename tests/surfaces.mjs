// Record a controlled visual probe for the native surfaces outside the file round trip.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dir = resolve(process.argv[2])
mkdirSync(dir, { mode: 0o700 })
const page = `<!doctype html><meta charset="utf-8">
<style>body{margin:140px;font:28px sans-serif}button,input,div{font:inherit;padding:15px;margin:18px}
#source,#dest{display:inline-block;background:#edf4fa;padding:40px}#dest{background:#b3e6dd}</style>
<button onclick="alert('Demo alert')">Alert</button>
<button onclick="this.textContent=confirm('Confirm this choice')?'Confirmed':'Dismissed'">Confirm</button>
<button onclick="this.textContent=prompt('Project','Website') || 'Dismissed'">Prompt</button>
<button onclick="window.open('other.html','sample','width=680,height=440')">New window</button>
<p><input type=date><input type=time><input type=color></p>
<div id=source draggable=true ondragstart="event.dataTransfer.setData('text/plain','Moved')">Drag me</div>
<div id=dest ondragover="event.preventDefault()" ondrop="event.preventDefault();this.textContent=event.dataTransfer.getData('text/plain')">Drop here</div>`
writeFileSync(join(dir, 'index.html'), page)
writeFileSync(join(dir, 'other.html'), '<h1>Other window</h1>')
const steps = [
  { navigate: 'file:///work/index.html' },
  { drag: { from: { css: '#source' }, to: { css: '#dest' } } },
  { assert: { text: 'Moved' } },
  { click: { text: 'New window' } },
  { window: 1 },
  { assert: { text: 'Other window' } },
  { shortcut: 'ctrl+w' },
  { window: 0 },
  ...['date', 'time', 'color'].flatMap((type) => [
    { click: { css: 'input[type=' + type + ']' } },
    ...(type === 'color' ? [] : [{ shortcut: 'alt+Down' }]),
    { hold: 1100 },
    { press: 'Escape' },
  ]),
  { click: { text: 'Alert' } },
  { hold: 1000 },
  { dialog: 'accept' },
  { click: { text: 'Confirm' } },
  { hold: 1000 },
  { dialog: 'accept' },
  { assert: { text: 'Confirmed' } },
  { click: { text: 'Prompt' } },
  { hold: 1000 },
  { dialog: 'accept' },
  { assert: { text: 'Website' } },
]
const stdout = execFileSync(
  'docker',
  [
    'run',
    '--rm',
    '--init',
    '--network',
    'none',
    '-i',
    '--shm-size=1g',
    '--user',
    process.getuid() + ':' + process.getgid(),
    '-v',
    dir + ':/work',
    process.env.DEMOGEN_IMAGE || 'demogen:dev',
  ],
  {
    encoding: 'utf8',
    input: JSON.stringify({
      version: JSON.parse(readFileSync('apps/cli/package.json', 'utf8')).version,
      protocol: 1,
      files: [],
      plan: { env: { url: 'file:///work/index.html' }, interaction: {}, scene: { steps } },
    }),
  },
)
assert.match(stdout, /"done":true/)
assert.equal(JSON.parse(readFileSync(join(dir, 'result.json'))).events.length, steps.length)
console.log('Inspect the visual states in', dir)
