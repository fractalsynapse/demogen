import {resolve} from 'node:path'
import {defineConfig} from 'vitest/config'
export default defineConfig({resolve:{alias:[{find:/^@demogen\/(.+)$/, replacement:resolve('packages/$1/src/index.ts')}]},test:{include:['apps/*/tests/*.test.ts','packages/*/tests/*.test.ts']}})
