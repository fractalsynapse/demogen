import { type Context, service } from '@demogen/core'
export type Args = { name?: string; options: Record<string, string | boolean | undefined> }
export type Command = (args: Args) => unknown
export const commands = service('commands', [], () => {
  const entries = new Map<string, Command>()
  return {
    register(key: string, handler: Command) {
      if (entries.has(key)) throw Error('Duplicate command ' + key)
      entries.set(key, handler)
      return () => {
        entries.delete(key)
      }
    },
    list: () => [...entries.keys()].sort(),
    execute(key: string, args: Args) {
      const handler = entries.get(key)
      if (!handler) throw Error('Unknown command ' + key + '. See demogen --help')
      return handler(args)
    },
  }
})
export function group(name: string, inject: string[], create: (ctx: Context) => Record<string, Command>) {
  return {
    name: name + '-commands',
    inject: ['commands', ...inject],
    apply(ctx: Context) {
      const registry: { register: (key: string, command: Command) => () => void } = ctx.get('commands')
      for (const [verb, handler] of Object.entries(create(ctx)))
        ctx.effect(() => registry.register(name + ' ' + verb, handler))
    },
  }
}
