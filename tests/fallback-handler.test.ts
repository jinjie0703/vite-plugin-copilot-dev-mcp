// tests/fallback-handler.test.ts
import { describe, it, expect } from 'vitest'
import { FallbackHandler, OFFLINE_NOTICE } from '../src/proxy/fallback-handler'

describe('FallbackHandler', () => {
  const handler = new FallbackHandler({
    name: 'vite-plugin-copilot-dev-mcp',
    version: '1.0.0',
  })

  it('should handle initialize request and return protocol capabilities and server info', () => {
    const res = handler.handleMessage({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {},
    })

    expect(res).toBeDefined()
    expect(res?.id).toBe(1)
    expect(res?.result).toMatchObject({
      protocolVersion: '2024-11-05',
      serverInfo: {
        name: 'vite-plugin-copilot-dev-mcp-proxy',
        version: '1.0.0',
      },
      capabilities: {
        resources: {},
        tools: {},
        prompts: {},
      },
    })
  })

  it('should return null for notifications/initialized', () => {
    const res = handler.handleMessage({
      jsonrpc: '2.0',
      method: 'notifications/initialized',
    })

    expect(res).toBeNull()
  })

  it('should handle ping request', () => {
    const res = handler.handleMessage({
      jsonrpc: '2.0',
      id: 'ping-1',
      method: 'ping',
    })

    expect(res).toEqual({
      jsonrpc: '2.0',
      id: 'ping-1',
      result: {},
    })
  })

  it('should handle resources/list request', () => {
    const res = handler.handleMessage({
      jsonrpc: '2.0',
      id: 2,
      method: 'resources/list',
    })

    expect(res?.result).toBeDefined()
    const resources = (res?.result as any).resources
    expect(resources.length).toBeGreaterThanOrEqual(4)
    expect(resources.some((r: any) => r.uri === 'vite://status')).toBe(true)
    expect(resources.some((r: any) => r.uri === 'vite://errors/browser')).toBe(true)
  })

  it('should handle resources/read request and return offline notice', () => {
    const res = handler.handleMessage({
      jsonrpc: '2.0',
      id: 3,
      method: 'resources/read',
      params: { uri: 'vite://status' },
    })

    expect(res?.result).toBeDefined()
    const contents = (res?.result as any).contents
    expect(contents[0].uri).toBe('vite://status')
    expect(contents[0].text).toBe(OFFLINE_NOTICE)
  })

  it('should handle tools/list request', () => {
    const res = handler.handleMessage({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/list',
    })

    const tools = (res?.result as any).tools
    expect(tools.length).toBe(3)
    expect(tools.map((t: any) => t.name)).toContain('restart_dev_server')
    expect(tools.map((t: any) => t.name)).toContain('clear_vite_cache')
    expect(tools.map((t: any) => t.name)).toContain('invalidate_module')
  })

  it('should handle tools/call request and return isError: true with guidance', () => {
    const res = handler.handleMessage({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'restart_dev_server' },
    })

    expect((res?.result as any).isError).toBe(true)
    expect((res?.result as any).content[0].text).toContain('Vite Dev Server 尚未启动')
  })

  it('should handle prompts/list and prompts/get', () => {
    const listRes = handler.handleMessage({
      jsonrpc: '2.0',
      id: 6,
      method: 'prompts/list',
    })
    expect((listRes?.result as any).prompts.length).toBe(2)

    const getRes = handler.handleMessage({
      jsonrpc: '2.0',
      id: 7,
      method: 'prompts/get',
      params: { name: 'diagnose_browser_crash' },
    })
    expect((getRes?.result as any).messages[0].content.text).toBe(OFFLINE_NOTICE)
  })

  it('should return method not found error (-32601) for unknown methods', () => {
    const res = handler.handleMessage({
      jsonrpc: '2.0',
      id: 99,
      method: 'custom/unknown',
    })

    expect(res?.error).toEqual({
      code: -32601,
      message: 'Method not found: custom/unknown',
    })
  })
})
