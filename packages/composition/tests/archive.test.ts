import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sourceTime, version } from '@demogen/core'
import { init, load } from '@demogen/project'
import { expect, it } from 'vitest'
import { compile, extract, publish } from '../src'

it('retimes, packages and extracts data without evaluating the supplied script', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-archive-'))
  try {
    const p = load(init(dir), 'welcome')
    p.scene.holds = [{ start: 500, duration: 700 }]
    p.scene.chapters = [{ title: 'Review', start: 'step-1 + 800ms' }]
    writeFileSync(
      join(dir, 'result.json'),
      JSON.stringify({
        version,
        fingerprint: p.fingerprint,
        duration: 3000,
        events: [{ id: 'step-1', action: 'navigate', start: 0, end: 100 }],
      }),
    )
    writeFileSync(join(dir, 'capture.webm'), 'bytes')
    const c = compile(p, dir)
    expect(c.chapters[0].time).toBe(1500)
    expect(sourceTime(c, 800)).toBe(500)
    expect(sourceTime(c, 1500)).toBe(800)
    const file = publish(c, dir, 'throw Error("must not execute")', 'standalone')
    expect(extract(readFileSync(file, 'utf8'))).toEqual(c)
    const broken = structuredClone(c)
    broken.layers[0].kind = 'image'
    expect(() => extract(JSON.stringify(broken))).toThrow(/layer asset/)
    c.assets[c.source].data = 'bad'
    expect(() => extract(JSON.stringify(c))).toThrow(/integrity/)
    p.fingerprint = 'changed'
    expect(() => compile(p, dir)).toThrow(/changed/)
  } finally {
    rmSync(dir, { recursive: true })
  }
})

it('inserts pages, frames live actions and retimes chapters without changing the capture', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-layouts-'))
  try {
    const root = init(dir)
    const original = load(root, 'welcome')
    const path = join(root, 'scenes/welcome.yaml')
    const yaml = readFileSync(path, 'utf8')
    writeFileSync(join(root, 'assets/title.svg'), '<svg/>')
    writeFileSync(
      path,
      yaml +
        `
layouts:
  - {start: start, duration: 2s, screen: false, asset: assets/title.svg}
  - {start: 500ms, duration: 1s, screen: {x: 900, y: 200, width: 960}, background: "#123456"}
  - {start: end, duration: 1s, screen: false}
chapters: [{start: 1s, title: Live}]
`,
    )
    const plan = load(root, 'welcome')
    expect(plan.fingerprint).toBe(original.fingerprint)
    writeFileSync(
      join(dir, 'result.json'),
      JSON.stringify({ version, fingerprint: original.fingerprint, duration: 3000, events: [] }),
    )
    writeFileSync(join(dir, 'capture.webm'), 'bytes')
    const c = compile(plan, dir)
    expect(c.duration).toBe(6000)
    expect(c.chapters[0].time).toBe(3000)
    expect([500, 2000, 2600, 3300, 5100].map((t) => sourceTime(c, t))).toEqual([0, 0, 600, 1300, 3000])
    expect(c.layouts?.map((l) => l.start)).toEqual([0, 2500, 5000])
    expect(extract(JSON.stringify(c))).toEqual(c)
    const broken = structuredClone(c)
    broken.layouts![0].asset = '0'.repeat(64) + '.svg'
    expect(() => extract(JSON.stringify(broken))).toThrow(/layout asset/)
    plan.scene.layouts[2].start = 800
    expect(() => compile(plan, dir)).toThrow(/overlap/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
