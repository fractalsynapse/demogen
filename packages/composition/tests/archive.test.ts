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
