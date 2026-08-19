import { describe, it, expect } from 'vitest'
import { resolveErrorCodeContext } from '../src/server/handlers/source-map-resolver'
import path from 'path'
import type { ViteDevServer } from 'vite'

describe('resolveErrorCodeContext', () => {
  it('should return empty string when stack is empty or invalid', async () => {
    const mockServer = {
      moduleGraph: {
        getModuleByUrl: async () => null,
        getModuleById: () => null,
      }
    } as unknown as ViteDevServer

    const result = await resolveErrorCodeContext(mockServer, process.cwd(), '')
    expect(result).toBe('')
  })

  it('should extract code context when file exists in stack trace', async () => {
    const currentFile = path.resolve(__dirname, 'config.test.ts')
    const stack = `Error: Something went wrong\n    at Object.<anonymous> (${currentFile}:5:10)`

    const mockServer = {
      moduleGraph: {
        getModuleByUrl: async () => null,
        getModuleById: () => null,
      }
    } as unknown as ViteDevServer

    const result = await resolveErrorCodeContext(mockServer, process.cwd(), stack)
    expect(result).toContain('File:')
    expect(result).toContain('config.test.ts')
  })
})
