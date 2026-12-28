import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { auth, browser } from '@demogen/browser-playwright'
import { capture } from '@demogen/capture-gstreamer'
import { assemble, protocol, version } from '@demogen/core'
import { desktop, dialog } from '@demogen/desktop-x11'
import { clock, interaction } from '@demogen/interaction-human'
import { narrationRenderer, renderer } from '@demogen/renderer'

function emit(data: object) {
  console.log(JSON.stringify({ protocol, version, ...data }))
}
async function run() {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  if (input.protocol !== protocol || input.version !== version) throw Error('Incompatible runtime')
  const ctx = await assemble(
    input.render ? [narrationRenderer, renderer] : [desktop, dialog, browser, auth, capture, interaction],
  )
  try {
    if (input.render) return await ctx.get('renderer').render(input.format, input.silent === true)
    const plan = input.plan
    for (const file of input.files) copyFileSync('/work/' + file, '/tmp/demo/Documents/' + basename(file))
    const context = await ctx.get('browser').open()
    try {
      try {
        await ctx.get('authentication').login(context, plan, input.values)
      } catch {
        throw Error('Authentication failed before recording')
      }
      const rec = input.dry ? undefined : ctx.get('capture').record()
      await ctx.get('desktop').key('Escape')
      const origin = rec ? await rec.ready : clock()
      const events = await ctx.get('interaction')(context, plan, origin, (id: string) => {
        rec?.check()
        emit({ step: id })
      })
      await wait(400)
      const duration = await rec?.stop()
      writeFileSync(
        '/work/result.json',
        JSON.stringify({ events, duration, fingerprint: plan.fingerprint, version }),
      )
    } finally {
      await context.close()
    }
  } finally {
    await ctx.fiber.dispose()
  }
}
run()
  .then(() => emit({ done: true }))
  .catch((e) => {
    emit({ error: e.message })
    process.exit(1)
  })
