import { identifier, screen, solid } from '@demogen/scene'
import { z } from 'zod'

const number = z.number()
const ms = number.nonnegative()
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const asset = z.string().regex(/^[a-f0-9]{64}\.[a-z0-9]+$/)
const positive = number.positive()
const layer = z.strictObject({
  kind: z.enum(['text', 'caption', 'image', 'video']),
  start: ms,
  duration: positive,
  text: z.string().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  asset: asset.optional(),
  font: asset.optional(),
  x: number,
  y: number,
  width: positive,
  height: positive,
  opacity: number.min(0).max(1),
  fadeIn: ms,
  fadeOut: ms,
  size: positive,
  color: z.string(),
  background: z.string(),
})
export const archiveSchema = z.strictObject({
  version: z.literal(1),
  id: identifier,
  width: z.literal(1920),
  height: z.literal(1080),
  fps: z.literal(30),
  duration: positive.max(86400000),
  source: asset,
  assets: z.record(asset, z.strictObject({ hash: digest, type: z.string(), data: z.string() })),
  layers: z.array(layer),
  layouts: z
    .array(
      z.strictObject({
        start: ms,
        duration: positive,
        fadeIn: ms,
        fadeOut: ms,
        background: solid,
        asset: asset.optional(),
        fit: z.enum(['contain', 'cover']),
        screen,
      }),
    )
    .optional(),
  chapters: z.array(z.strictObject({ title: z.string(), time: ms })),
  events: z.array(z.strictObject({ id: identifier, action: z.string(), start: ms, end: ms })),
  clips: z.array(z.strictObject({ time: ms, start: ms, duration: positive, freeze: z.boolean() })).min(1),
  provenance: z.strictObject({ version: z.string(), capture: digest }),
})
