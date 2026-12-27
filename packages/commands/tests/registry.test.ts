import { assemble } from '@demogen/core'
import { expect, it } from 'vitest'
import { commands, group } from '../src'

it('registers external commands and unwinds them with their fiber', async () => {
  const ctx = await assemble([commands])
  const plugin = group('extra', [], () => ({ ping: () => 42 }))
  const fiber = ctx.plugin(plugin)
  await fiber
  const registry = ctx.get('commands')
  expect(registry.execute('extra ping', {})).toBe(42)
  expect(() => registry.register('extra ping', () => 0)).toThrow(/Duplicate/)
  await fiber.dispose()
  expect(registry.list()).toEqual([])
  await ctx.fiber.dispose()
})
it('rejects missing services', async () => {
  await expect(assemble([commands, group('extra', ['unavailable'], () => ({}))])).rejects.toThrow()
})
