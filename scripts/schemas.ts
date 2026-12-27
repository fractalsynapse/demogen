import { schemas as source } from '@demogen/scene'
import { z } from 'zod'
import { archiveSchema } from '../packages/composition/src/schema'
export const schemas = Object.fromEntries(
  Object.entries({ ...source, composition: archiveSchema }).map(([k, s]) => [
    k,
    z.toJSONSchema(s, { io: 'input' }),
  ]),
)
