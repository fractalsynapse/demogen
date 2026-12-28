import { expect, it } from 'vitest'
import { type Layer, opacity } from '../src'

it('fades independently of playback history', () => {
  const l = { start: 100, duration: 1000, opacity: 0.7, fadeIn: 100, fadeOut: 200 } as Layer
  expect([99, 150, 300, 1000, 1100, 150].map((t) => opacity(l, t))).toEqual([0, 0.35, 0.7, 0.35, 0, 0.35])
})

it('respects the dimmer ramp when fades overlap and cuts off at the exact end', () => {
  const layer = { start: 200, duration: 600, opacity: 0.8, fadeIn: 400, fadeOut: 400 } as Layer
  for (const [time, expected] of [
    [199, 0],
    [200, 0],
    [400, 0.4],
    [500, 0.6],
    [600, 0.4],
    [800, 0],
  ] as const)
    expect(opacity(layer, time)).toBeCloseTo(expected)
  const cut = { ...layer, fadeIn: 0, fadeOut: 0 }
  expect([199, 200, 799, 800].map((t) => opacity(cut, t))).toEqual([0, 0.8, 0.8, 0])
})
