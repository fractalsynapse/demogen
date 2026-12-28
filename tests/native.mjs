import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'demogen-native-'))
const image = process.env.DEMOGEN_IMAGE || 'demogen:dev'
const soak = process.argv.includes('--soak')
const runs = soak ? 1 : Number(process.env.REPETITIONS ?? 10)
const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
const steps = [
  { navigate: 'file:///work/index.html' },
  { select: { role: 'combobox', name: 'Audience', option: 'Returning' } },
  { upload: { label: 'File', file: 'brief.txt' } },
  { download: { role: 'link', name: 'Download', saveAs: 'report.txt', expect: 'brief.txt' } },
]
if (soak) steps.push({ hold: 300000 })
writeFileSync(join(dir, 'brief.txt'), 'test content\n')
writeFileSync(
  join(dir, 'index.html'),
  `<!doctype html><style>body{font:28px sans-serif;padding:10%;background:#e7eef3} select,input{font:inherit;display:block;margin:40px 0}aside{width:140px;height:120px;background:#047481;animation:slide 2s linear infinite alternate}@keyframes slide{to{transform:translateX(900px)}}</style>
<label>Audience<select><option>New</option><option>Frequent</option><option>Returning</option></select></label>
<label>File<input type=file></label>
<a download=report.txt href="data:text/plain,test%20content%0A">Download</a><aside></aside>`,
)
try {
  for (let i = 1; i <= runs; i++) {
    const args = [
      'run',
      '--rm',
      '--init',
      '-i',
      '--network',
      'none',
      '--shm-size=1g',
      '--user',
      process.getuid() + ':' + process.getgid(),
      '-v',
      dir + ':/work',
      image,
    ]
    const stdout = execFileSync('docker', args, {
      encoding: 'utf8',
      input: JSON.stringify({
        version: JSON.parse(readFileSync('apps/cli/package.json', 'utf8')).version,
        protocol: 1,
        files: ['brief.txt'],
        plan: { env: { url: 'file:///work/index.html' }, interaction: {}, scene: { steps } },
      }),
    })
    assert.match(stdout, /"done":true/)
    const { times, cpu, rssKiB, arrivals, depths } = read('timing.json')
    const result = read('result.json')
    const gap = Math.max(...times.slice(1).map((t, i) => t - times[i]))
    console.log(
      JSON.stringify({
        image,
        i,
        gap,
        maxDepth: Math.max(...depths),
        arrivalGap: Math.max(...arrivals.slice(1).map((t, i) => t - arrivals[i])),
        cpu,
        rssKiB,
        frames: times.length,
        bytes: statSync(join(dir, 'capture.webm')).size,
        duration: result.duration,
      }),
    )
    assert.equal(result.events.length, steps.length)
    assert.ok(result.duration > result.events.at(-1).end)
    assert.ok(gap <= 100)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
