import { expect, it } from 'vitest'
import { type Layer, opacity } from '../src'

it('fades independently of playback history', () => {
  const l = { start: 100, duration: 1000, opacity: 0.7, fadeIn: 100, fadeOut: 200 } as Layer
  expect([99, 150, 300, 1000, 1100, 150].map((t) => opacity(l, t))).toEqual([0, 0.35, 0.7, 0.35, 0, 0.35])
})
