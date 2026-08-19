import { describe, it, expect, beforeEach, vi } from 'vitest'
import { registerRestartServerTool } from '../src/mcp/tools/restart-server'
import { registerClearCacheTool } from '../src/mcp/tools/clear-cache'
import { registerInvalidateModuleTool } from '../src/mcp/tools/invalidate-module'
import { setServer, clearServer } from '../src/mcp/context'
import type { ViteDevServer } from 'vite'

describe('MCP Tools execution and error handling', () => {
  let registeredTools: Record<string, { description: string; schema: any; handler: Function }> = {}
  const mockMcpServer: any = {
    tool: (name: string, description: string, schema: any, handler: Function) => {
      registeredTools[name] = { description, schema, handler }
    },
  }

  beforeEach(() => {
    registeredTools = {}
    clearServer()
    registerRestartServerTool(mockMcpServer)
    registerClearCacheTool(mockMcpServer)
    registerInvalidateModuleTool(mockMcpServer)
  })

  it('should register all three tools on McpServer', () => {
    expect(registeredTools['restart_dev_server']).toBeDefined()
    expect(registeredTools['clear_vite_cache']).toBeDefined()
    expect(registeredTools['invalidate_module']).toBeDefined()
  })

  it('should handle restart_dev_server gracefully when server is offline', async () => {
    const handler = registeredTools['restart_dev_server'].handler
    const res = await handler({})

    expect(res.isError).toBe(true)
    expect(res.content[0].text).toContain('Vite Dev Server is not running')
  })

  it('should restart dev server when running', async () => {
    const mockRestart = vi.fn().mockResolvedValue(undefined)
    const mockServer = {
      config: { root: '/app' },
      restart: mockRestart,
    } as unknown as ViteDevServer

    setServer(mockServer)

    const handler = registeredTools['restart_dev_server'].handler
    const res = await handler({})

    expect(res.isError).toBeUndefined()
    expect(res.content[0].text).toContain('restarted successfully')
  })

  it('should handle invalidate_module when module is not found', async () => {
    const mockServer = {
      config: { root: '/app' },
      moduleGraph: {
        getModuleById: vi.fn().mockReturnValue(null),
        getModuleByUrl: vi.fn().mockResolvedValue(null),
      },
    } as unknown as ViteDevServer

    setServer(mockServer)

    const handler = registeredTools['invalidate_module'].handler
    const res = await handler({ filePath: '/src/non-existent.ts' })

    expect(res.isError).toBe(true)
    expect(res.content[0].text).toContain('Module not found')
  })

  it('should handle invalidate_module and trigger WS update when module exists', async () => {
    const mockWsSend = vi.fn()
    const mockModule = {
      file: '/src/main.ts',
      url: '/src/main.ts',
      isSelfAccepting: true,
    }

    const mockServer = {
      config: { root: '/app' },
      ws: { send: mockWsSend },
      moduleGraph: {
        getModuleById: vi.fn().mockReturnValue(mockModule),
        invalidateModule: vi.fn(),
      },
    } as unknown as ViteDevServer

    setServer(mockServer)

    const handler = registeredTools['invalidate_module'].handler
    const res = await handler({ filePath: '/src/main.ts' })

    expect(res.content[0].text).toContain('invalidated and HMR triggered')
    expect(mockWsSend).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'update',
      })
    )
  })

  it('should clear cache and return confirmation message', async () => {
    const handler = registeredTools['clear_vite_cache'].handler
    const res = await handler({})

    expect(res.content[0].text).toContain('Cleared cache')
  })
})
