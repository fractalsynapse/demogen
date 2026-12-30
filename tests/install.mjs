import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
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
  assert.equal(run('--version').trim(), JSON.parse(readFileSync('apps/cli/package.json', 'utf8')).version)
  run('project', 'init')
  assert.deepEqual(JSON.parse(run('project', 'validate', '--json')), ['welcome'])
  for (const installedFile of ['scene.schema.json', 'voice.schema.json', 'qwen3-tts.py']) {
    assert.ok(existsSync(join(cwd, 'node_modules/@fractalsynapse/demogen/dist', installedFile)))
  }
  assert.throws(() => run('scene', 'validate', 'missing'))
  const project = join(cwd, 'art')
  const scene = join(project, '.demogen/scenes')
  const directory = join(project, '.demogen/output/art')
  mkdirSync(scene, { recursive: true })
  writeFileSync(join(project, '.demogen/project.yaml'), 'version: 1\nname: Art')
  writeFileSync(
    join(scene, 'art.yaml'),
    `version: 1
id: art
mode: composition
duration: 4s
background: "#101825"
layouts:
  - {start: 0, duration: 1s, background: "#d22222"}
  - {start: 1s, duration: 1s, background: "#2244d2", transition: {kind: dissolve, duration: 500ms}}
  - {start: 2s, duration: 1s, background: "#22d244", transition: {kind: wipe-left, duration: 500ms}}
  - {start: 3s, duration: 1s, background: "#ebac22", transition: {kind: slide-right, duration: 500ms}}
chapters:
  - title: Reveal diagram
    start: 0
    transitions: [{duration: 300ms, easing: ease-out, poses: {diagram: shown}}]
  - title: Register diagram
    start: 300ms
    transitions: [{duration: 400ms, poses: {diagram: registered}}]
overlays:
  - id: diagram
    kind: text
    text: Motion
    start: 0
    duration: 4s
    x: 200
    y: 100
    width: 400
    height: 100
    background: "#ffffff"
    color: "#000000"
    initialPose: hidden
    poses:
      hidden: {reveal: 0, opacity: 0}
      shown: {}
      registered: {x: 400, scale: 1.2, rotate: 10}
`,
  )
  assert.deepEqual(JSON.parse(run('project', 'validate', '--project', project, '--json')), ['art'])
  run('scene', 'build', 'art', '--project', project, '--format', 'standalone')
  run('export', 'web', 'art', '--project', project)
  assert.equal(existsSync(join(project, '.demogen/.cache')), false)
  const artArchive = JSON.parse(readFileSync(join(directory, 'art.demogen'), 'utf8'))
  assert.equal(artArchive.duration, 4000)
  assert.equal('source' in artArchive, false)
  assert.deepEqual(artArchive.assets, {})
  assert.deepEqual(
    artArchive.layers[0].animation.map((frame) => [frame.at, frame.x, frame.reveal]),
    [
      [0, 0, 0],
      [300, 0, 1],
      [700, 400, 1],
    ],
  )
  assert.throws(() => run('scene', 'capture', 'art', '--project', project), /composition-only/)
  if (process.argv.includes('--desktop') || process.argv.includes('--composition')) {
    const image = process.env.DEMOGEN_IMAGE ?? 'demogen:dev'
    process.env.DEMOGEN_IMAGE = image
    run('video', 'render', join(directory, 'art.js'), '--format', 'mp4')
    execFileSync(
      'docker',
      [
        'run',
        '--rm',
        '--init',
        '--network',
        'none',
        '--shm-size=1g',
        '-v',
        directory + ':/sample:ro',
        '-v',
        join(process.cwd(), 'tests/composition-only.mjs') + ':/app/composition-only.mjs:ro',
        '--entrypoint',
        'node',
        image,
        '/app/composition-only.mjs',
      ],
      { stdio: 'inherit' },
    )
  }
  if (process.argv.includes('--desktop') || process.argv.includes('--narration')) {
    const image = process.env.DEMOGEN_IMAGE ?? 'demogen:dev'
    process.env.DEMOGEN_IMAGE = image
    const assets = join(project, '.demogen/assets')
    mkdirSync(assets, { recursive: true })
    const tone = Buffer.alloc(44 + 32000)
    tone.write('RIFF', 0)
    tone.writeUInt32LE(tone.length - 8, 4)
    tone.write('WAVEfmt ', 8)
    tone.writeUInt32LE(16, 16)
    tone.writeUInt16LE(1, 20)
    tone.writeUInt16LE(1, 22)
    tone.writeUInt32LE(16000, 24)
    tone.writeUInt32LE(32000, 28)
    tone.writeUInt16LE(2, 32)
    tone.writeUInt16LE(16, 34)
    tone.write('data', 36)
    tone.writeUInt32LE(tone.length - 44, 40)
    for (let i = 0; i < 16000; i++)
      tone.writeInt16LE(Math.round(6000 * Math.sin((i * Math.PI * 2 * 440) / 16000)), 44 + i * 2)
    writeFileSync(join(assets, 'narration.wav'), tone)
    writeFileSync(
      join(scene, 'speech.yaml'),
      `version: 1
id: speech
mode: composition
duration: 3s
narration:
  - {start: 200ms, duration: 1s, asset: assets/narration.wav}
  - {start: 1700ms, duration: 1s, asset: assets/narration.wav}
captions:
  - {start: 200ms, duration: 1s, text: First cue}
  - {start: 1700ms, duration: 1s, text: Second cue}
`,
    )
    run('scene', 'build', 'speech', '--project', project, '--format', 'standalone')
    const speech = join(project, '.demogen/output/speech')
    for (const format of ['mp4', 'webm']) {
      for (const silent of [false, true]) {
        const name = 'speech' + (silent ? '-silent' : '')
        run('video', 'render', join(speech, 'speech.js'), '--format', format, ...(silent ? ['--silent'] : []))
        const probe = execFileSync(
          'docker',
          [
            'run',
            '--rm',
            '--network',
            'none',
            '-v',
            speech + ':/sample:ro',
            '--entrypoint',
            'ffprobe',
            image,
            '-v',
            'error',
            '-show_entries',
            'stream=codec_type',
            '-of',
            'csv=p=0',
            '/sample/' + name + '.' + format,
          ],
          { encoding: 'utf8' },
        )
        assert.deepEqual(
          probe.trim().split('\n').sort(),
          silent ? ['subtitle', 'video'] : ['audio', 'subtitle', 'video'],
        )
        assert.match(readFileSync(join(speech, name + '.vtt'), 'utf8'), /00:00:01.700 --> 00:00:02.700/)
      }
    }
    console.log(
      'Installed CLI verified narrated and silent MP4 and WebM with repeated audio and caption cues',
    )
  }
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
    for (const [color, width, height] of [
      ['black', 640, 380],
      ['white', 320, 140],
    ]) {
      writeFileSync(
        join(cwd, `.demogen/assets/${color}.svg`),
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect fill="${color}" width="100%" height="100%"/></svg>`,
      )
    }
    execFileSync('docker', [
      'run',
      '--rm',
      '--network',
      'none',
      '--user',
      process.getuid() + ':' + process.getgid(),
      '-v',
      join(cwd, '.demogen/assets') + ':/assets',
      '--entrypoint',
      'ffmpeg',
      image,
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=lime:s=120x120:r=30:d=1[a];color=blue:s=120x120:r=30:d=1[b];[a][b]concat=n=2:v=1:a=0',
      '-c:v',
      'libvpx',
      '-g',
      '15',
      '/assets/color.webm',
    ])
    writeFileSync(
      join(cwd, '.demogen/scenes/welcome.yaml'),
      `version: 1
id: welcome
steps:
  - navigate: /
  - hold: 3s
chapters: [{title: Intro, start: 1s}]
holds: [{start: 1s, duration: 700ms}]
layouts:
  - {start: 0, duration: 400ms, screen: false, pause: false, background: "#ffff00"}
  - start: 500ms
    duration: 1300ms
    asset: assets/logo.svg
    fit: cover
    screen: {x: 1280, y: 40, width: 576, radius: 40, border: 16, borderColor: "#00ff00"}
  - {start: 1200ms, duration: 1600ms, screen: false, asset: assets/color.webm, fit: cover}
overlays:
  - {kind: caption, text: "Offline demo", start: 0, duration: 3s, fadeIn: 1s, fadeOut: 1s}
  - {kind: image, asset: assets/logo.svg, start: 0, duration: 3s, width: 100, height: 100}
  - {kind: video, asset: assets/inset.webm, start: 500ms, duration: 2s, x: 420, width: 480, height: 270}
  - {kind: image, asset: assets/black.svg, start: 0, duration: 3400ms, x: 1100, y: 280, width: 640, height: 380}
  - {kind: image, asset: assets/white.svg, start: 500ms, duration: 2s, x: 1160, y: 300, width: 320, height: 140, opacity: 0.8, fadeIn: 500ms, fadeOut: 500ms}
  - {kind: image, asset: assets/logo.svg, start: 0, duration: 3400ms, x: 1280, y: 360, width: 100, height: 100}
  - {kind: text, text: Heading, background: transparent, start: 0, duration: 3400ms, x: 1160, y: 480, width: 320, height: 65}
  - {kind: caption, text: Caption, background: transparent, start: 0, duration: 3400ms, x: 1160, y: 560, width: 320, height: 65}
  - {kind: video, asset: assets/color.webm, start: 500ms, duration: 2s, x: 1500, y: 300, width: 120, height: 120}
  - {kind: video, asset: assets/color.webm, start: 1s, duration: 2s, x: 1500, y: 450, width: 120, height: 120}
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
    execFileSync(
      'docker',
      [
        'run',
        '--rm',
        '--init',
        '--network',
        'none',
        '--shm-size=1g',
        '-v',
        dir + ':/samples:ro',
        '-v',
        join(process.cwd(), 'tests/overlays.mjs') + ':/app/overlays.mjs:ro',
        '--entrypoint',
        'node',
        image,
        '/app/overlays.mjs',
      ],
      { stdio: 'inherit' },
    )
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
