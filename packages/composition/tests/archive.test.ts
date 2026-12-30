import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sourceTime, version } from '@demogen/core'
import { init, load } from '@demogen/project'
import { expect, it } from 'vitest'
import { compile, extract, publish } from '../src'

it('retimes, packages and extracts data without evaluating the supplied script', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-archive-'))
  try {
    const p = load(init(dir), 'welcome')
    if (!p.env) throw Error('Expected a capture plan')
    p.scene.holds = [{ start: 500, duration: 700 }]
    p.scene.chapters = [{ title: 'Review', start: 'step-1 + 800ms' }]
    writeFileSync(
      join(dir, 'result.json'),
      JSON.stringify({
        version,
        fingerprint: p.fingerprint,
        duration: 3000,
        events: [{ id: 'step-1', action: 'navigate', start: 0, end: 100 }],
      }),
    )
    writeFileSync(join(dir, 'capture.webm'), 'bytes')
    const c = compile(p, dir)
    expect(c.chapters[0].time).toBe(1500)
    expect(sourceTime(c, 800)).toBe(500)
    expect(sourceTime(c, 1500)).toBe(800)
    const file = publish(c, dir, 'throw Error("must not execute")', 'standalone')
    expect(extract(readFileSync(file, 'utf8'))).toEqual(c)
    const broken = structuredClone(c)
    broken.layers[0].kind = 'image'
    expect(() => extract(JSON.stringify(broken))).toThrow(/layer asset/)
    if (!c.source) throw Error('Expected a capture asset')
    c.assets[c.source].data = 'bad'
    expect(() => extract(JSON.stringify(c))).toThrow(/integrity/)
    p.fingerprint = 'changed'
    expect(() => compile(p, dir)).toThrow(/changed/)
  } finally {
    rmSync(dir, { recursive: true })
  }
})

it('inserts pages, frames live actions and retimes chapters without changing the capture', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-layouts-'))
  try {
    const root = init(dir)
    const original = load(root, 'welcome')
    if (!original.env) throw Error('Expected a capture plan')
    const path = join(root, 'scenes/welcome.yaml')
    const yaml = readFileSync(path, 'utf8')
    writeFileSync(join(root, 'assets/title.svg'), '<svg/>')
    writeFileSync(
      path,
      yaml +
        `
layouts:
  - {start: start, duration: 2s, screen: false, asset: assets/title.svg}
  - {start: 500ms, duration: 1s, screen: {x: 900, y: 200, width: 960}, background: "#123456"}
  - {start: end, duration: 1s, screen: false}
chapters: [{start: 1s, title: Live}]
`,
    )
    const plan = load(root, 'welcome')
    if (!plan.env) throw Error('Expected a capture plan')
    expect(plan.fingerprint).toBe(original.fingerprint)
    writeFileSync(
      join(dir, 'result.json'),
      JSON.stringify({ version, fingerprint: original.fingerprint, duration: 3000, events: [] }),
    )
    writeFileSync(join(dir, 'capture.webm'), 'bytes')
    const c = compile(plan, dir)
    expect(c.duration).toBe(6000)
    expect(c.chapters[0].time).toBe(3000)
    expect([500, 2000, 2600, 3300, 5100].map((t) => sourceTime(c, t))).toEqual([0, 0, 600, 1300, 3000])
    expect(c.layouts?.map((l) => l.start)).toEqual([0, 2500, 5000])
    expect(extract(JSON.stringify(c))).toEqual(c)
    const broken = structuredClone(c)
    broken.layouts![0].asset = '0'.repeat(64) + '.svg'
    expect(() => extract(JSON.stringify(broken))).toThrow(/layout asset/)
    plan.scene.layouts[2].start = 800
    expect(() => compile(plan, dir)).toThrow(/overlap/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('compiles a standalone clock and validates transitions without reading a capture', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-composition-'))
  try {
    const root = init(dir)
    writeFileSync(join(root, 'project.yaml'), 'version: 1\nname: Composition')
    const path = join(root, 'scenes/art.yaml')
    const config = {
      version: 1,
      id: 'art',
      mode: 'composition',
      duration: '4s',
      background: '#234567',
      layouts: [
        { start: 'start', duration: '2s' },
        { start: '2s', duration: '2s', transition: { kind: 'dissolve', duration: '400ms' } },
      ],
      overlays: [
        {
          kind: 'text',
          text: 'Hello',
          start: 'end - 2s',
          duration: '2s',
          animation: [
            { at: '500ms', x: 20 },
            { at: '1s', opacity: 0.5, easing: 'ease-out' },
          ],
        },
      ],
    }
    writeFileSync(path, JSON.stringify(config))
    const composition = compile(load(root, 'art'))
    expect(composition).toMatchObject({
      duration: 4000,
      background: '#234567',
      assets: {},
      clips: [],
      events: [],
    })
    expect(composition).not.toHaveProperty('source')
    expect(composition.provenance).not.toHaveProperty('capture')
    expect(composition.layers[0].animation?.map(({ at, x, opacity }) => [at, x, opacity])).toEqual([
      [0, 0, 1],
      [500, 20, 1],
      [1000, 20, 0.5],
    ])
    expect(extract(JSON.stringify(composition))).toEqual(composition)

    const broken = structuredClone(composition)
    broken.clips.push({ start: 0, duration: 4000, time: 0, freeze: false })
    expect(() => extract(JSON.stringify(broken))).toThrow(/capture metadata/)
    config.layouts[0].duration = '1s'
    writeFileSync(path, JSON.stringify(config))
    expect(() => compile(load(root, 'art'))).toThrow(/adjacent static/)
    writeFileSync(path, JSON.stringify({ ...config, steps: [{ hold: 4000 }] }))
    expect(() => load(root, 'art')).toThrow(/steps/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('compiles imported audio and soft captions on the retimed clock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-narration-archive-'))
  try {
    const root = init(dir)
    const path = join(root, 'scenes/welcome.yaml')
    writeFileSync(join(root, 'assets/voice.mp3'), 'fixture audio bytes')
    writeFileSync(
      path,
      readFileSync(path, 'utf8') +
        '\nholds: [{start: 500ms, duration: 1s}]\nnarration: [{start: "step-1 + 700ms", duration: 2s, asset: assets/voice.mp3}]\ncaptions: [{start: "step-1 + 700ms", duration: 1s, text: An explanation}]\n',
    )
    const plan = load(root, 'welcome')
    if (!plan.env) throw Error('Expected a capture plan')
    writeFileSync(
      join(dir, 'result.json'),
      JSON.stringify({
        version,
        fingerprint: plan.fingerprint,
        duration: 3000,
        events: [{ id: 'step-1', action: 'navigate', start: 0, end: 100 }],
      }),
    )
    writeFileSync(join(dir, 'capture.webm'), 'fixture video bytes')
    const c = compile(plan, dir)
    expect(c.narration).toMatchObject([{ start: 1700, duration: 2000 }])
    expect(c.captions).toEqual([{ start: 1700, duration: 1000, text: 'An explanation' }])
    expect(extract(JSON.stringify(c))).toEqual(c)
    const web = publish(c, dir, '', 'web')
    expect(readFileSync(join(web, 'captions.vtt'), 'utf8')).toContain('00:00:01.700 --> 00:00:02.700')
    plan.scene.captions.push({ start: 800, duration: 500, text: 'An overlap' })
    expect(() => compile(plan, dir)).toThrow(/Caption cues overlap/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('aligns a source action, picture cut, diagram focus and phrase on separate clocks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-editorial-'))
  try {
    const root = init(dir)
    writeFileSync(join(root, 'assets/release.webm'), 'fixture source')
    writeFileSync(
      join(root, 'assets/markers.json'),
      JSON.stringify({
        duration: 4000,
        events: [{ id: 'verified', action: 'click', start: 1800, end: 2000 }],
      }),
    )
    writeFileSync(join(root, 'assets/line.mp3'), 'fixture dialogue')
    const config = {
      version: 1,
      mode: 'composition',
      id: 'edit',
      duration: '5s',
      beats: [
        {
          id: 'release',
          at: '1s',
          status: 'demonstrated',
          claim: 'A fixed version',
          evidence: 'Recorded release',
        },
      ],
      focusPoints: { badge: { x: 600, y: 300 } },
      cameras: { diagram: { start: 'move', animation: [{ at: 0 }, { at: 500, scale: 1.2, x: -60 }] } },
      narration: [
        {
          id: 'read',
          start: 'release - 500ms',
          duration: '2s',
          asset: 'assets/line.mp3',
          phrases: [{ id: 'move', at: '1s', duration: '500ms', text: 'Take it with you.' }],
        },
      ],
      overlays: [
        {
          id: 'recorded',
          kind: 'video',
          start: 'release',
          duration: '2s',
          asset: 'assets/release.webm',
          width: 400,
          height: 200,
          focus: { anchor: 'badge' },
          shot: {
            start: 'verified + 200ms',
            duration: '600ms',
            markers: 'assets/markers.json',
            reframes: [{ at: 0, x: 0, y: 0, width: 0.5, height: 0.4 }],
          },
        },
        {
          id: 'route',
          group: 'diagram',
          kind: 'path',
          start: 'move',
          duration: '1s',
          stroke: {
            points: [
              { x: 0, y: 0.5 },
              { x: 1, y: 0.5 },
            ],
            width: 6,
          },
        },
      ],
    }
    const scene = join(root, 'scenes/edit.yaml')
    writeFileSync(scene, JSON.stringify(config))
    const c = compile(load(root, 'edit'))
    expect(c.beats).toEqual([
      {
        id: 'release',
        time: 1000,
        status: 'demonstrated',
        claim: 'A fixed version',
        evidence: 'Recorded release',
      },
    ])
    expect(c.layers[0]).toMatchObject({ start: 1000, x: 400, y: 200, shot: { start: 2000, duration: 600 } })
    expect(c.layers[1]).toMatchObject({ id: 'route', start: 1500, kind: 'path' })
    expect(c.cameras?.diagram).toMatchObject({
      start: 1500,
      animation: [{ at: 0 }, { at: 500, scale: 1.2, x: -60 }],
    })
    expect(c.captions).toEqual([{ start: 1500, duration: 500, text: 'Take it with you.' }])
    expect(Object.values(c.assets)).toHaveLength(2)
    expect(extract(JSON.stringify(c))).toEqual(c)
    config.narration[0].start = 'release'
    writeFileSync(scene, JSON.stringify(config))
    const moved = compile(load(root, 'edit'))
    expect(moved.layers[1].start).toBe(2000)
    expect(moved.captions?.[0].start).toBe(2000)
    expect(moved.layers[0].shot).toEqual(c.layers[0].shot)
    config.overlays[0].shot!.start = 'verified + 2s'
    writeFileSync(scene, JSON.stringify(config))
    expect(() => compile(load(root, 'edit'))).toThrow(/outside its source footage/)
    config.narration[0].phrases[0].duration = '3s'
    writeFileSync(scene, JSON.stringify(config))
    expect(() => compile(load(root, 'edit'))).toThrow(/Narration phrase cue extends/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('compiles coordinated motion against a named arrival and rejects broken links', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-coordinated-'))
  try {
    const root = init(dir)
    const scene = join(root, 'scenes/journey.yaml')
    const overlays = [
      { id: 'hub', kind: 'text', text: 'Hub', start: 0, duration: 4000 },
      { id: 'workspace', kind: 'text', text: 'Workspace', start: 0, duration: 4000 },
      {
        id: 'route',
        kind: 'path',
        start: 0,
        duration: 4000,
        stroke: {
          width: 4,
          points: [
            { layer: 'hub', x: 1, y: 0.5 },
            { layer: 'workspace', x: 0, y: 0.5 },
          ],
        },
      },
      {
        id: 'badge',
        kind: 'text',
        text: '0.1.0',
        start: 500,
        duration: 3500,
        follow: {
          path: 'route',
          keyframes: [
            { at: 1000, progress: 0 },
            { at: 'arrived', progress: 1 },
          ],
        },
      },
    ]
    writeFileSync(
      scene,
      JSON.stringify({
        version: 1,
        id: 'journey',
        mode: 'composition',
        duration: 4000,
        overlays,
        beats: [
          { id: 'arrived', at: 3000, status: 'illustrative', claim: 'Version arrives', evidence: 'Diagram' },
        ],
      }),
    )
    const composition = compile(load(root, 'journey'))
    expect(composition.layers[3].follow?.keyframes).toEqual([
      { at: 500, progress: 0, easing: 'linear' },
      { at: 2500, progress: 1, easing: 'linear' },
    ])
    expect(extract(JSON.stringify(composition))).toEqual(composition)
    composition.layers[2].stroke!.points[1].layer = 'badge'
    expect(() => extract(JSON.stringify(composition))).toThrow(/Invalid connector port badge/)
    composition.layers[2].stroke!.points[1].layer = 'workspace'
    composition.layers[3].follow!.path = 'missing'
    expect(() => extract(JSON.stringify(composition))).toThrow(/Invalid follow path missing/)
    composition.layers[3].follow!.path = 'route'
    composition.layers[3].follow!.keyframes[1].at = 500
    expect(() => extract(JSON.stringify(composition))).toThrow(/Follow keyframes must increase/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('keeps registered elements on one timeline as chapters change their poses', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demogen-handoff-'))
  try {
    const root = init(dir)
    const file = join(root, 'scenes/handoff.yaml')
    writeFileSync(
      file,
      `
version: 1
id: handoff
mode: composition
duration: 7s
beats:
  - {id: workspace, at: 2s, status: illustrative, claim: "Compose a workspace", evidence: "Diagram"}
chapters:
  - title: Compare
    start: 4s
    transitions:
      - {duration: 1s, poses: {release: docked}}
  - title: Workspace
    start: workspace
    transitions:
      - start: workspace - 500ms
        duration: 1s
        poses: {release: workbench, drawing: visible}
  - title: Return
    start: 5s
    transitions:
      - {duration: 1s, easing: linear, poses: {release: docked}}
overlays:
  - id: release
    kind: text
    text: "0.1.0"
    start: 1s
    duration: 6s
    x: 300
    poses:
      docked: {x: 15, scale: 0.8}
      workbench: {x: 600, y: 80}
    initialPose: docked
  - id: drawing
    kind: text
    text: Workspace
    start: 0
    duration: 7s
    poses:
      hidden: {opacity: 0}
      visible: {}
    initialPose: hidden
`,
    )
    const plan = load(root, 'handoff')
    const c = compile(plan)
    expect(c.chapters.map(({ time }) => time)).toEqual([2000, 4000, 5000])
    expect(c.layers.map(({ id }) => id)).toEqual(['release', 'drawing'])
    expect(c.layers[0].x).toBe(300)
    expect(c.layers[0].animation?.map(({ at, x, y, scale, easing }) => [at, x, y, scale, easing])).toEqual([
      [0, 15, 0, 0.8, 'linear'],
      [500, 15, 0, 0.8, 'linear'],
      [1500, 600, 80, 1, 'ease-in-out'],
      [3000, 600, 80, 1, 'ease-in-out'],
      [4000, 15, 0, 0.8, 'ease-in-out'],
      [5000, 15, 0, 0.8, 'linear'],
    ])
    expect(c.layers[1].animation?.map(({ at, opacity }) => [at, opacity])).toEqual([
      [0, 0],
      [1500, 0],
      [2500, 1],
    ])
    expect(extract(JSON.stringify(c))).toEqual(c)
    const move = plan.scene.chapters[1].transitions![0]
    move.start = 700
    expect(() => compile(plan)).toThrow(/Workspace.*release.*layer lifetime/)
    move.start = 3500
    expect(() => compile(plan)).toThrow(/Overlapping transition.*Compare.*release/)
    move.start = 6500
    expect(() => compile(plan)).toThrow(/Workspace.*release.*layer lifetime/)

    plan.scene.chapters = [
      {
        title: 'Adjacent fractional windows',
        start: 1000.1,
        transitions: [
          { duration: 0.2, poses: { release: 'workbench' } },
          { start: 1000.3, duration: 10, poses: { release: 'docked' } },
        ],
      },
    ]
    const adjacent = compile(plan).layers[0].animation!
    expect(adjacent).toHaveLength(4)
    expect(adjacent[3].at).toBeCloseTo(10.3)
  } finally {
    rmSync(dir, { recursive: true })
  }
})
