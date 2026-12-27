import { expect, it } from 'vitest'
import { manager } from '../src'

it('never delegates attached teardown to Docker', async () => {
  const m = manager(
    '/unused',
    { version: 1, url: 'http://127.0.0.1', lifecycle: 'attach' },
    new AbortController().signal,
  )
  expect(await m.down()).toBe(false)
})
it('requires Compose input for managed environments', async () => {
  const m = manager(
    '/unused',
    { version: 1, url: 'http://127.0.0.1', lifecycle: 'managed' },
    new AbortController().signal,
  )
  await expect(m.up()).rejects.toThrow(/Compose/)
})
