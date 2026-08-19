// tests/state-detector.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { StateDetector } from '../src/proxy/state-detector'

describe('StateDetector', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vite-copilot-test-'))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('should prioritize explicitUrl if provided', () => {
    const explicit = 'http://127.0.0.1:9999/__copilot/sse'
    const result = StateDetector.discover(tempDir, explicit)
    expect(result).toBe(explicit)
  })

  it('should discover state from .vite-copilot.json in cwd', () => {
    const stateFilePath = path.join(tempDir, '.vite-copilot.json')
    fs.writeFileSync(
      stateFilePath,
      JSON.stringify({ sseUrl: 'http://127.0.0.1:5173/__vite-plugin-copilot-dev-mcp/sse' }),
      'utf-8'
    )

    const result = StateDetector.discover(tempDir)
    expect(result).toBe('http://127.0.0.1:5173/__vite-plugin-copilot-dev-mcp/sse')
  })

  it('should discover state from node_modules/.vite/copilot-state.json', () => {
    const viteCacheDir = path.join(tempDir, 'node_modules/.vite')
    fs.mkdirSync(viteCacheDir, { recursive: true })
    const stateFilePath = path.join(viteCacheDir, 'copilot-state.json')
    fs.writeFileSync(
      stateFilePath,
      JSON.stringify({ sseUrl: 'http://localhost:3000/__vite-plugin-copilot-dev-mcp/sse' }),
      'utf-8'
    )

    const result = StateDetector.discover(tempDir)
    expect(result).toBe('http://localhost:3000/__vite-plugin-copilot-dev-mcp/sse')
  })

  it('should return null when no state file exists', () => {
    const result = StateDetector.discover(tempDir)
    expect(result).toBeNull()
  })

  it('should handle corrupted JSON gracefully and return null', () => {
    const stateFilePath = path.join(tempDir, '.vite-copilot.json')
    fs.writeFileSync(stateFilePath, '{ corrupted json', 'utf-8')

    const result = StateDetector.discover(tempDir)
    expect(result).toBeNull()
  })
})
