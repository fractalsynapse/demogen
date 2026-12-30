import type { Keyframe, Layer } from '@demogen/core'
import { expect, it } from 'vitest'
import { coordinatedFrame } from '../src/coordination'

it('draws a connector and places its follower on the same moving geometry', () => {
  const base: Layer = {
    kind: 'text',
    start: 0,
    duration: 1500,
    x: 0,
    y: 0,
    width: 100,
    height: 80,
    fadeIn: 0,
    fadeOut: 0,
    opacity: 1,
    color: '#fff',
    background: '#000',
    size: 20,
  }
  const pose: Keyframe = {
    at: 0,
    x: 0,
    y: 0,
    rotate: 0,
    scale: 1,
    opacity: 1,
    reveal: 1,
    easing: 'linear',
  }
  const hub: Layer = {
    ...base,
    id: 'hub',
    x: 100,
    y: 200,
    animation: [pose, { ...pose, at: 1000, x: 100 }],
  }
  const workspace: Layer = {
    ...base,
    id: 'workspace',
    x: 600,
    y: 300,
    width: 200,
    height: 100,
    animation: [pose, { ...pose, at: 1000, rotate: 90 }],
  }
  const path: Layer = {
    ...base,
    id: 'route',
    kind: 'path',
    stroke: {
      width: 4,
      points: [
        { layer: 'hub', x: 1, y: 0.5 },
        { layer: 'workspace', x: 0.25, y: 0.5 },
      ],
    },
    animation: [
      { ...pose, reveal: 0 },
      { ...pose, at: 1000 },
    ],
  }
  const badge: Layer = {
    ...base,
    width: 20,
    height: 20,
    follow: {
      path: 'route',
      keyframes: [
        { at: 0, progress: 0, easing: 'linear' },
        { at: 1000, progress: 1, easing: 'linear' },
      ],
    },
  }
  const drawn: number[][] = []
  const canvas = {
    beginPath() {},
    moveTo: (x: number, y: number) => drawn.push([x, y]),
    lineTo: (x: number, y: number) => drawn.push([x, y]),
    stroke() {},
  } as unknown as CanvasRenderingContext2D
  const frame = coordinatedFrame([badge, path, hub, workspace], 500)
  const placement = frame.place(badge)!
  frame.draw(canvas, path)
  expect(drawn[0]).toEqual([250, 240])
  expect(drawn[1][0]).toBeCloseTo((250 + 700 - 50 / Math.sqrt(2)) / 2)
  expect(drawn[1][1]).toBeCloseTo((240 + 350 - 50 / Math.sqrt(2)) / 2)
  expect([placement.x + 10, placement.y + 10]).toEqual(drawn[1])
  expect(coordinatedFrame([badge, path, hub, workspace], 1250).place(badge)).toEqual({ x: 690, y: 290 })
})
