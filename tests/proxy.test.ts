import { describe, it, expect } from 'vitest'
import { spawn } from 'child_process'
import path from 'path'

describe('mcp_stdio_proxy integration', () => {
  it('should respond to initialize and resources/list in standby fallback mode', async () => {
    const proxyPath = path.resolve(__dirname, '../mcp_stdio_proxy.mjs')
    const child = spawn(process.execPath, [proxyPath], {
      cwd: __dirname,
    })

    const responses: any[] = []

    child.stdout.on('data', (chunk) => {
      const lines = chunk.toString().trim().split('\n')
      for (const line of lines) {
        if (line) {
          try {
            responses.push(JSON.parse(line))
          } catch {
            // ignore
          }
        }
      }
    })

    // Send initialize
    child.stdin.write(JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {}
    }) + '\n')

    // Wait a bit
    await new Promise((resolve) => setTimeout(resolve, 200))

    // Send resources/list
    child.stdin.write(JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'resources/list',
      params: {}
    }) + '\n')

    await new Promise((resolve) => setTimeout(resolve, 200))

    child.kill()

    expect(responses.length).toBeGreaterThanOrEqual(2)
    const initRes = responses.find((r) => r.id === 1)
    expect(initRes).toBeDefined()
    expect(initRes.result.serverInfo.name).toContain('vite-plugin-copilot-dev-mcp')

    const listRes = responses.find((r) => r.id === 2)
    expect(listRes).toBeDefined()
    expect(listRes.result.resources.some((res: any) => res.uri === 'vite://errors/browser')).toBe(true)
  })
})
