import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const cwd = mkdtempSync(join(tmpdir(), 'demogen-install-'))
try {
  const tar = execFileSync('npm', ['pack', '--silent', '--pack-destination', cwd], {
    cwd: 'apps/cli',
    encoding: 'utf8',
  }).trim()
  execFileSync(
    'npm',
    ['install', '--offline', '--no-audit', '--ignore-scripts', '--no-fund', join(cwd, tar)],
    { cwd },
  )
  const run = (...args) =>
    execFileSync(join(cwd, 'node_modules/.bin/demogen'), args, { cwd, encoding: 'utf8' })
  assert.match(run('--help'), /scene capture/)
  assert.equal(run('--version').trim(), '0.1.0')
  run('project', 'init')
  assert.deepEqual(JSON.parse(run('project', 'validate', '--json')), ['welcome'])
  assert.ok(existsSync(join(cwd, 'node_modules/@fractalsynapse/demogen/dist/scene.schema.json')))
  assert.throws(() => run('scene', 'validate', 'missing'))
  if (process.argv.includes('--desktop')) {
    const image = process.env.DEMOGEN_IMAGE ?? 'demogen:dev'
    process.env.DEMOGEN_IMAGE = image
    const env = join(cwd, '.demogen/environments/local.yaml')
    const portFinder = createServer()
    portFinder.listen(0, '127.0.0.1')
    await once(portFinder, 'listening')
    const port = portFinder.address().port
    portFinder.close()
    await once(portFinder, 'close')
    const url = 'http://127.0.0.1:' + port
    writeFileSync(
      env,
      JSON.stringify({ version: 1, url, network: 'host', lifecycle: 'managed', compose: ['service.yaml'] }),
    )
    writeFileSync(
      join(cwd, '.demogen/service.yaml'),
      JSON.stringify({
        services: {
          site: {
            image,
            entrypoint: ['python3', '-m', 'http.server', '8000', '--directory', '/srv'],
            ports: ['127.0.0.1:' + port + ':8000'],
            volumes: ['data:/srv'],
          },
        },
        volumes: { data: {} },
      }),
    )
    run('scene', 'capture', 'welcome')
    await assert.rejects(fetch(url))
    const dir = join(cwd, '.demogen/output/welcome')
    const cache = readFileSync(join(cwd, '.demogen/.cache/welcome/current'), 'utf8')
    copyFileSync(join(cache, 'capture.webm'), join(cwd, '.demogen/assets/inset.webm'))
    writeFileSync(
      join(cwd, '.demogen/assets/logo.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect fill="red" width="100" height="100"/></svg>',
    )
    writeFileSync(
      join(cwd, '.demogen/scenes/welcome.yaml'),
      `version: 1
id: welcome
steps:
  - navigate: /
  - hold: 3s
chapters: [{title: Intro, start: 1s}]
overlays:
  - {kind: caption, text: "Offline demo", start: 0, duration: 3s, fadeIn: 1s, fadeOut: 1s}
  - {kind: image, asset: assets/logo.svg, start: 0, duration: 3s, width: 100, height: 100}
  - {kind: video, asset: assets/inset.webm, start: 500ms, duration: 2s, x: 420, width: 480, height: 270}
`,
    )
    run('composition', 'build', 'welcome', '--format', 'web')
    run('export', 'standalone', 'welcome')
    const testPlayer = () =>
      execFileSync(
        'docker',
        [
          'run',
          '--rm',
          '--init',
          '--shm-size=1g',
          '--network',
          'none',
          '-v',
          dir + ':/samples/welcome:ro',
          '--entrypoint',
          'node',
          image,
          '/app/check-player.mjs',
          '/samples/welcome',
        ],
        { stdio: 'inherit' },
      )
    testPlayer()
    for (const [ext, format] of [
      ['js', 'mp4'],
      ['demogen', 'webm'],
    ]) {
      run('video', 'render', join(dir, 'welcome.' + ext), '--format', format)
      const rgb = execFileSync('docker', [
        'run',
        '--rm',
        '--network',
        'none',
        '-v',
        dir + ':/samples:ro',
        '--entrypoint',
        'ffmpeg',
        image,
        '-v',
        'error',
        '-ss',
        '1.2',
        '-i',
        '/samples/welcome.' + format,
        '-frames:v',
        '1',
        '-vf',
        'crop=16:16:180:120,scale=1:1',
        '-pix_fmt',
        'rgb24',
        '-f',
        'rawvideo',
        '-',
      ])
      assert.ok(rgb[0] > 210 && rgb[1] < 45 && rgb[2] < 45, 'Logo missing from ' + format)
    }
    // Exercise large-blob seeking with two offline players. Keep the real capture intact.
    const sample = mkdtempSync(join(cwd, 'generated-'))
    execFileSync('docker', [
      'run',
      '--rm',
      '--network',
      'none',
      '--user',
      process.getuid() + ':' + process.getgid(),
      '-v',
      sample + ':/sample',
      '--entrypoint',
      'ffmpeg',
      image,
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=1920x1080:rate=30,noise=alls=12:allf=t',
      '-t',
      '5',
      '-c:v',
      'libvpx',
      '-deadline',
      'realtime',
      '-cpu-used',
      '8',
      '-threads',
      '4',
      '-b:v',
      '32M',
      '-g',
      '30',
      '/sample/capture.webm',
    ])
    assert.ok(statSync(join(sample, 'capture.webm')).size > 10 * 1024 * 1024)
    const meta = JSON.parse(readFileSync(join(cache, 'result.json'), 'utf8'))
    writeFileSync(join(sample, 'result.json'), JSON.stringify({ ...meta, duration: 5000 }))
    writeFileSync(join(cwd, '.demogen/.cache/welcome/current'), sample)
    run('composition', 'build', 'welcome', '--format', 'web')
    run('export', 'standalone', 'welcome')
    testPlayer()
  }
  console.log('Installed CLI passed', tar)
} finally {
  rmSync(cwd, { recursive: true })
}
