import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { locate } from '@demogen/browser-playwright'
import { type Context, service } from '@demogen/core'
import type * as desktop from '@demogen/desktop-x11'
import { type CapturePlan, type CaptureScene, ms, type Target } from '@demogen/scene'
import type { BrowserContext, FrameLocator, Page } from 'playwright-core'
export const clock = () => Number(process.hrtime.bigint()) / 1e6
function driver(ctx: Context) {
  const { x, click, glide, key, type }: typeof desktop = ctx.get('desktop')
  const { button }: typeof desktop = ctx.get('dialog')
  const find: typeof locate = ctx.get('browser').locate
  return async (
    context: BrowserContext,
    plan: CapturePlan,
    origin: number,
    progress: (id: string) => void,
  ) => {
    const events = []
    // Keep Playwright from automatically dismissing JavaScript dialogs.
    // Chromium owns the visible modal. Respond through the desktop keyboard.
    let modal = false
    context.on('dialog', () => {
      modal = true
    })
    let page = context.pages()[0],
      scope: Page | FrameLocator = page
    const pace = plan.interaction
    let seed = pace.seed ?? 42
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const offset = () =>
      page.evaluate(() => ({
        left: screenX + (outerWidth - innerWidth) / 2,
        top: screenY + outerHeight - innerHeight - (outerWidth - innerWidth) / 2,
      }))
    async function wheel(delta: number) {
      for (let i = 0; i < Math.abs(delta); i++) {
        await x('click', '--delay', '1', delta > 0 ? '5' : '4')
        await wait(65)
      }
      await wait(200)
    }
    async function move(t: Target, drag = false) {
      if (t.x !== undefined) {
        await glide(t.x, t.y!, ms(pace.move ?? 550))
        return
      }
      const item = find(scope, t)
      await item.waitFor({ state: 'visible' })
      if (!(await item.isEnabled())) throw Error('Disabled target')
      if (!drag) {
        const scroll = await item.evaluate((el) => {
          const r = el.getBoundingClientRect()
          return r.top < 0 || r.bottom > innerHeight ? Math.round((r.top - innerHeight / 2) / 100) : 0
        })
        if (scroll) await wheel(Math.sign(scroll) * Math.min(15, Math.abs(scroll)))
        await item.scrollIntoViewIfNeeded()
      }
      const position = async () => {
        const b = await item.boundingBox()
        if (!b) throw Error('Target disappeared')
        const o = await offset()
        return [Math.round(o.left + b.x + b.width / 2), Math.round(o.top + b.y + b.height / 2)] as const
      }
      const [px, py] = await position()
      const pos = await x('getmouselocation', '--shell')
      const [sx, sy] = pos.split('\n').map((l) => Number(l.split('=')[1]))
      const duration = ms(pace.move ?? Math.min(950, 280 + Math.hypot(px - sx, py - sy) * 0.55))
      await glide(px, py, duration, (random() - 0.5) * 0.65)
      await wait(ms(pace.hover ?? 190))
      const [nx, ny] = await position()
      if (Math.hypot(nx - px, ny - py) > 3) await glide(nx, ny, 210)
      const end = await position()
      if (
        Math.hypot(end[0] - nx, end[1] - ny) > 3 ||
        !(await item.evaluate((el) => {
          const b = el.getBoundingClientRect(),
            actual = el.ownerDocument.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
          return el.contains(actual)
        }))
      )
        throw Error('Target moved or is obscured')
    }
    async function action(s: CaptureScene['steps'][number]) {
      if (s.navigate) {
        await page.goto(new URL(s.navigate, plan.env.url).href)
        scope = page
      } else if (s.back) await page.goBack()
      else if (s.forward) await page.goForward()
      else if (s.reload) await page.reload()
      else if (s.frame) scope = s.frame === 'main' ? page : find(page, s.frame).contentFrame()
      else if (s.window !== undefined) {
        page = context.pages()[s.window]
        if (!page) throw Error('Missing window')
        scope = page
        await page.bringToFront()
      } else if (s.hold !== undefined) await wait(ms(s.hold))
      else if (s.waitFor || s.assert)
        await find(scope, (s.waitFor ?? s.assert)!).waitFor({ state: 'visible' })
      else if (s.scroll !== undefined) await wheel(s.scroll)
      else if (s.press || s.shortcut) await key((s.press ?? s.shortcut)!)
      else if (s.dialog) {
        for (let i = 0; i < 30 && !modal; i++) await wait(100)
        if (!modal) throw Error('Expected a browser dialog')
        await key(s.dialog === 'accept' ? 'Return' : 'Escape')
        modal = false
      } else if (s.drag) {
        await move(s.drag.from)
        await x('mousedown', '1')
        try {
          await move(s.drag.to, true)
        } finally {
          await x('mouseup', '1')
        }
      } else {
        const t =
          s.move ??
          s.hover ??
          s.scrollTo ??
          s.click ??
          s.doubleClick ??
          s.type ??
          s.check ??
          s.uncheck ??
          s.select ??
          s.upload ??
          s.download
        if (!t) throw Error('No target')
        await move(t)
        if (s.move || s.hover || s.scrollTo) return
        if ((s.check || s.uncheck) && (await find(scope, t).isChecked()) === !!s.check) return
        await click(!!s.doubleClick)
        if (s.type) {
          await type(s.type.value, ms(pace.typing ?? 70))
          if ((await find(scope, t).inputValue()) !== s.type.value) throw Error('Typed text mismatch')
        }
        if (s.select) {
          const item = find(scope, t)
          const options = await item.locator('option').evaluateAll((opts) =>
            opts.map((o) => ({
              label: (o as HTMLOptionElement).label,
              disabled: (o as HTMLOptionElement).disabled,
            })),
          )
          const enabled = options.filter((o) => !o.disabled)
          const index = enabled.findIndex((o) => o.label === s.select!.option)
          if (index < 0) throw Error('Option unavailable')
          await wait(520)
          await key('Home')
          for (let k = 0; k < index; k++) {
            await wait(160)
            await key('Down')
          }
          await wait(460)
          await key('Return')
          await wait(180)
          if (
            (await item.evaluate((el) => (el as HTMLSelectElement).selectedOptions[0]?.label)) !==
            s.select.option
          )
            throw Error('Selection failed')
        }
        if (s.upload) {
          const name = basename(s.upload.file)
          await wait(700)
          await key('ctrl+l')
          await wait(160)
          await type('/tmp/demo/Documents/' + name, 30)
          await wait(650)
          await key('Return')
          await wait(650)
          if ((await find(scope, t).evaluate((el) => (el as HTMLInputElement).files?.[0]?.name)) !== name)
            throw Error('File selection failed')
        }
        if (s.download) {
          const file = '/tmp/demo/Downloads/' + s.download.saveAs
          if (existsSync(file)) throw Error('Download already exists')
          await wait(950)
          await key('ctrl+a')
          await type(s.download.saveAs, 55)
          await wait(430)
          await button('Save')
          for (let i = 0; i < 120 && !existsSync(file); i++) await wait(100)
          if (
            !existsSync(file) ||
            (s.download.expect &&
              !readFileSync(file).equals(readFileSync('/tmp/demo/Documents/' + basename(s.download.expect))))
          )
            throw Error('Download verification failed')
          await wait(1550)
        }
        if ((s.check || s.uncheck) && (await find(scope, t).isChecked()) !== !!s.check)
          throw Error('Checkbox did not change')
      }
    }
    for (const [i, s] of plan.scene.steps.entries()) {
      const id = s.id ?? 'step-' + (i + 1),
        kind = Object.keys(s).find((k) => k !== 'id')!
      progress(id)
      const start = clock() - origin
      try {
        if (modal && !s.dialog && s.hold === undefined && !s.press && !s.shortcut)
          throw Error('Unexpected browser dialog')
        await action(s)
      } catch (error) {
        const reason = String(error).split('\n')[0].slice(0, 150)
        throw Error(id + ' (' + kind + '): ' + reason)
      }
      events.push({ id, action: kind, start, end: clock() - origin })
      if (!s.hold) await wait(ms(pace.pause ?? 350))
    }
    if (modal) throw Error('Unanswered browser dialog')
    return events
  }
}
export const interaction = service('interaction', ['desktop', 'browser', 'dialog'], driver)
