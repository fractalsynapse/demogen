import { expect, it } from 'vitest'
import { checkAnchors, ms, schemas } from '../src'

it.each([
  { click: {} },
  { hold: 10, back: true },
  { press: 'a', execute: 'anything' },
  { click: { name: 'Button' } },
  { download: { css: 'a', saveAs: '../out' } },
])('rejects invalid input %j', (step) => {
  expect(schemas.scene.safeParse({ version: 1, id: 'demo', steps: [step] }).success).toBe(false)
})
it('validates anchor references before starting', () => {
  for (const start of ['absent', 'absent + 1s']) {
    const s = schemas.scene.parse({
      version: 1,
      id: 'demo',
      steps: [{ hold: 1 }],
      chapters: [{ title: 'Test', start }],
    })
    expect(() => checkAnchors(s)).toThrow(/Undefined/)
  }
  expect(ms('2.5s')).toBe(2500)
})

it.each([
  { screen: { width: 0 } },
  { screen: { width: 800, x: 1300 } },
  { screen: { width: 800, y: 900 } },
  { screen: { width: 100, border: 50 } },
  { screen: false, duration: 0 },
  { screen: false, asset: 'assets/bad.txt' },
  { screen: false, background: 'url(foo)' },
])('rejects invalid layout %j', (layout) => {
  expect(
    schemas.scene.safeParse({
      version: 1,
      id: 'demo',
      steps: [{ hold: 10 }],
      layouts: [{ start: 0, duration: 500, ...layout }],
    }).success,
  ).toBe(false)
})

it('rejects unresolved chapter motion before composing', () => {
  const scene = {
    version: 1,
    id: 'drawing',
    mode: 'composition',
    duration: '5s',
    overlays: [
      { id: 'part', kind: 'text', text: 'Part', start: 0, duration: '5s', poses: { seated: { x: 500 } } },
    ],
  }
  for (const [transition, message] of [
    [{ duration: 400, poses: { absent: 'seated' } }, /unknown layer "absent"/],
    [{ duration: 400, poses: { part: 'absent' } }, /unknown pose "absent"/],
    [{ duration: 400, start: 'absent + 10ms', poses: { part: 'seated' } }, /Undefined anchor absent/],
  ] as const) {
    const parsed = schemas.scene.parse({
      ...scene,
      chapters: [{ title: 'Assemble', start: '2s', transitions: [transition] }],
    })
    expect(() => checkAnchors(parsed)).toThrow(message)
  }
  for (const extra of [{ initialPose: 'absent' }, { animation: [{ at: 0, opacity: 0 }] }]) {
    expect(
      schemas.scene.safeParse({ ...scene, overlays: [{ ...scene.overlays[0], ...extra }] }).success,
    ).toBe(false)
  }
})
