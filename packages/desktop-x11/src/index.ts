import { execFile } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
import { promisify } from 'node:util'
import { service } from '@demogen/core'
export const run = promisify(execFile)
export const x = async (...args: string[]) => (await run('xdotool', args, { timeout: 15000 })).stdout.trim()
export async function glide(px: number, py: number, duration: number, bend = 0.22) {
  if (px < 0 || py < 0 || px >= 1920 || py >= 1080) throw Error('Target outside desktop')
  await run('python3', ['/app/glide.py', String(px), String(py), String(duration), String(bend)])
}
export async function click(twice = false) {
  await x('mousedown', '1')
  await wait(78)
  await x('mouseup', '1')
  if (twice) {
    await wait(70)
    await click()
  }
}
export async function key(name: string) {
  await x('key', '--clearmodifiers', name)
}
export async function type(value: string, delay: number) {
  await x('type', '--delay', String(delay), '--', value)
}
export async function button(label: string) {
  const { stdout } = await run('python3', ['/app/dialog.py', label], { timeout: 2500 }).catch(async () => {
    const title = await x('getactivewindow', 'getwindowname')
    if (!title.startsWith(label)) throw Error('Expected ' + label + ' file dialog')
    const id = await x('getactivewindow')
    const { stdout: geo } = await run('xwininfo', ['-id', id])
    const [left, top, width, height] = [
      'Absolute upper-left X',
      'Absolute upper-left Y',
      'Width',
      'Height',
    ].map((label) =>
      Number(
        geo
          .split(label + ':')[1]
          .trim()
          .split('\n')[0],
      ),
    )
    return { stdout: left + width - 49 + ' ' + (top + height - 24) }
  })
  const [px, py] = stdout.trim().split(' ').map(Number)
  await glide(px, py, 625)
  await wait(230)
  await click()
}
export const desktop = service('desktop', [], () => ({ x, glide, click, key, type }))
export const dialog = service('dialog', ['desktop'], () => ({ button }))
