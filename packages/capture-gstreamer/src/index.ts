import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { service } from '@demogen/core'
export function record() {
  const child = spawn('python3', ['/app/record.py'], { stdio: ['pipe', 'pipe', 'inherit'] })
  const exit = once(child, 'close')
  const lines = createInterface({ input: child.stdout })
  const ready = Promise.race([
    once(lines, 'line').then(([s]) => JSON.parse(s).origin as number),
    exit.then(() => {
      throw Error('Recorder exited before first frame')
    }),
  ])
  return {
    ready,
    async stop() {
      child.stdin.end('stop\n')
      if ((await exit)[0] !== 0) throw Error('Recorder failed')
      const duration =
        Number(
          execFileSync('ffprobe', [
            '-v',
            'error',
            '-show_entries',
            'format=duration',
            '-of',
            'csv=p=0',
            '/work/capture.webm',
          ]),
        ) * 1000
      if (!duration) throw Error('Unreadable recording')
      return duration
    },
    check() {
      if (child.exitCode !== null) throw Error('Recorder exited during scene')
    },
  }
}
export const capture = service('capture', [], () => ({ record }))
