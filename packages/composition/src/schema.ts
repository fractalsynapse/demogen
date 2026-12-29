import {
  cropFields,
  cropFits,
  easing,
  followKeyframeFields,
  identifier,
  screen,
  solid,
  storyStatus,
  stroke,
  transitionKind,
} from '@demogen/scene'
import { z } from 'zod'

const number = z.number()
const ms = number.nonnegative()
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const asset = z.string().regex(/^[a-f0-9]{64}\.[a-z0-9]+$/)
const positive = number.positive()
const unit = number.min(0).max(1)
const motion = z.strictObject({
  at: ms,
  x: number,
  y: number,
  scale: positive,
  rotate: number,
  opacity: unit,
  reveal: unit,
  easing,
})
const layer = z.strictObject({
  kind: z.enum(['text', 'caption', 'image', 'video', 'path']),
  id: identifier.optional(),
  group: identifier.optional(),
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
  animation: z.array(motion).min(1).optional(),
  stroke: stroke.optional(),
  follow: z
    .strictObject({
      path: identifier,
      keyframes: z.array(z.strictObject({ ...followKeyframeFields, at: ms })).min(2),
    })
    .optional(),
  shot: z
    .strictObject({
      start: ms,
      duration: positive.optional(),
      reframes: z
        .array(z.strictObject({ ...cropFields, at: ms, easing }).refine(cropFits))
        .min(1)
        .optional(),
    })
    .optional(),
})
export const archiveSchema = z.strictObject({
  version: z.literal(1),
  id: identifier,
  width: z.literal(1920),
  height: z.literal(1080),
  fps: z.literal(30),
  duration: positive.max(86400000),
  source: asset.optional(),
  background: solid.optional(),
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
        transition: z
          .strictObject({
            kind: transitionKind,
            duration: positive,
            easing,
          })
          .optional(),
      }),
    )
    .optional(),
  narration: z.array(z.strictObject({ start: ms, duration: positive, asset })).optional(),
  captions: z
    .array(z.strictObject({ start: ms, duration: positive, text: z.string().trim().min(1) }))
    .optional(),
  beats: z
    .array(
      z.strictObject({
        id: identifier,
        time: ms,
        claim: z.string().min(1),
        evidence: z.string().min(1),
        status: storyStatus,
      }),
    )
    .optional(),
  cameras: z
    .record(
      identifier,
      z.strictObject({
        start: ms,
        animation: z.array(motion.pick({ at: true, x: true, y: true, scale: true, easing: true })).min(1),
      }),
    )
    .optional(),
  chapters: z.array(z.strictObject({ title: z.string(), time: ms })),
  events: z.array(z.strictObject({ id: identifier, action: z.string(), start: ms, end: ms })),
  clips: z.array(z.strictObject({ time: ms, start: ms, duration: positive, freeze: z.boolean() })),
  provenance: z.strictObject({ version: z.string(), capture: digest.optional() }),
})
