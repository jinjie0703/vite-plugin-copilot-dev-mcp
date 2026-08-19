import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import { writeStateFile, cleanStateFile } from '../src/server/handlers/state-file-manager'
import type { ViteDevServer } from 'vite'

describe('state-file-manager', () => {
  const testRoot = path.resolve(__dirname, '../scratch_test_dir')

  beforeEach(() => {
    if (!fs.existsSync(testRoot)) {
      fs.mkdirSync(testRoot, { recursive: true })
    }
  })

  afterEach(() => {
    cleanStateFile(testRoot)
    if (fs.existsSync(testRoot)) {
      fs.rmSync(testRoot, { recursive: true, force: true })
    }
  })

  it('should correctly write and clean workspace state file', () => {
    const mockServer = {
      config: {
        server: {
          port: 3000,
          host: '127.0.0.1',
        },
        root: testRoot,
      },
    } as unknown as ViteDevServer

    const state = writeStateFile(testRoot, mockServer, '/__vite-plugin-copilot-dev-mcp')
    expect(state).not.toBeNull()
    expect(state?.port).toBe(3000)
    expect(state?.sseUrl).toBe('http://127.0.0.1:3000/__vite-plugin-copilot-dev-mcp/sse')

    const stateFilePath = path.resolve(testRoot, '.vite-copilot.json')
    expect(fs.existsSync(stateFilePath)).toBe(true)

    const content = JSON.parse(fs.readFileSync(stateFilePath, 'utf-8'))
    expect(content.port).toBe(3000)
    expect(content.sseUrl).toContain('3000')

    // Clean up
    cleanStateFile(testRoot)
    expect(fs.existsSync(stateFilePath)).toBe(false)
  })
})
