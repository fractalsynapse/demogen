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
