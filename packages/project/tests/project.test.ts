import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { discover, init, load } from '../src'

it('isolates presentation edits and rejects assets escaping the project', () => {
  const d = mkdtempSync(join(tmpdir(), 'demogen-project-'))
  try {
    const root = init(d)
    expect(discover(join(root, 'scenes'))).toBe(root)
    const first = load(root, 'welcome')
    if (!first.env) throw Error('Expected a capture plan')
    const path = join(root, 'scenes/welcome.yaml')
    first.scene.overlays[0].text = 'Edited'
    writeFileSync(path, JSON.stringify(first.scene))
    expect(load(root, 'welcome')).toMatchObject({ fingerprint: first.fingerprint })
    first.scene.layouts = [{ start: 0, duration: '2s', screen: false, asset: 'assets/title.svg' }]
    writeFileSync(path, JSON.stringify(first.scene))
    expect(() => load(root, 'welcome')).toThrow(/Missing asset assets\/title.svg/)
    writeFileSync(join(root, 'assets/title.svg'), '<svg/>')
    expect(load(root, 'welcome')).toMatchObject({ fingerprint: first.fingerprint })
    first.scene.steps.push({ click: { label: 'Continue' } })
    writeFileSync(path, JSON.stringify(first.scene))
    expect(load(root, 'welcome')).not.toMatchObject({ fingerprint: first.fingerprint })
    writeFileSync(join(d, 'outside'), 'no')
    symlinkSync(join(d, 'outside'), join(root, 'fixtures/file'))
    first.scene.steps.push({ upload: { label: 'File', file: 'fixtures/file' } })
    writeFileSync(path, JSON.stringify(first.scene))
    expect(() => load(root, 'welcome')).toThrow(/fixtures/)
  } finally {
    rmSync(d, { recursive: true })
  }
})

it('checks navigation schemes and reports missing media before launch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-project-'))
  try {
    const root = init(dir)
    const path = join(root, 'scenes/welcome.yaml')
    const scene = load(root, 'welcome').scene
    for (const url of [
      'javascript:alert(1)',
      'data:text/plain,Example',
      'file:///etc/hosts',
      'https://user:pass@example.org',
    ]) {
      writeFileSync(path, JSON.stringify({ ...scene, steps: [{ navigate: url }] }))
      expect(() => load(root, 'welcome')).toThrow(/HTTP/)
    }
    writeFileSync(
      path,
      JSON.stringify(
        { ...scene, overlays: [{ kind: 'image', asset: 'assets/missing.png', start: 0, duration: 1 }] },
        null,
        2,
      ),
    )
    expect(() => load(root, 'welcome')).toThrow(/welcome.yaml:\d+:\d+ Missing asset/)
  } finally {
    rmSync(dir, { recursive: true })
  }
})
