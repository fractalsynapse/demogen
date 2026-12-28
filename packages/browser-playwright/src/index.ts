import { mkdirSync, writeFileSync } from 'node:fs'
import { service } from '@demogen/core'
import type { CapturePlan, Target } from '@demogen/scene'
import { type BrowserContext, chromium, type FrameLocator, type Locator, type Page } from 'playwright-core'
export function locate(page: Page | FrameLocator, t: Target): Locator {
  const exact = { exact: true }
  const l = t.role
    ? page.getByRole(t.role as Parameters<Page['getByRole']>[0], { name: t.name, ...exact })
    : t.label
      ? page.getByLabel(t.label, exact)
      : t.testId
        ? page.getByTestId(t.testId)
        : t.text
          ? page.getByText(t.text, exact)
          : page.locator(t.css!)
  return t.index === undefined ? l : l.nth(t.index)
}
export async function open() {
  const profile = '/tmp/demo/profile'
  mkdirSync(profile + '/Default', { recursive: true })
  writeFileSync(
    profile + '/Default/Preferences',
    JSON.stringify({
      download: { default_directory: '/tmp/demo/Downloads', prompt_for_download: true },
      credentials_enable_service: false,
      profile: { password_manager_enabled: false },
    }),
  )
  const context = await chromium.launchPersistentContext(profile, {
    headless: false,
    viewport: null,
    args: [
      '--ozone-platform=x11',
      '--force-device-scale-factor=1',
      '--start-maximized',
      '--force-renderer-accessibility',
      '--disable-save-password-bubble',
    ],
  })
  context.setDefaultTimeout(12000)
  const page = context.pages()[0]
  const cdp = await context.newCDPSession(page)
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'default' })
  return context
}
export async function login(ctx: BrowserContext, plan: CapturePlan, values: Record<string, string>) {
  const page = ctx.pages()[0]
  if (!plan.user) return
  const user = plan.user
  await page.goto(new URL(user.path, plan.env.url).href)
  for (const field of user.fields) await locate(page, field).fill(values[field.valueFrom])
  await locate(page, user.submit).click()
  await locate(page, user.authenticated).waitFor({ state: 'visible' })
}
export const browser = service('browser', [], () => ({ open, locate }))
export const auth = service('authentication', ['browser'], () => ({ login }))
