import { describe, it, expect, vi } from 'vitest'
import { interceptBuildErrors } from '../src/server/handlers/build-error-interceptor'
import { setupBrowserErrorHandler } from '../src/server/handlers/browser-error-handler'
import { getBuildErrors, clearBuildIssues } from '../src/mcp/context'
import type { ViteDevServer } from 'vite'

describe('server handler: interceptBuildErrors', () => {
  it('should intercept error payloads sent over Vite WS', () => {
    clearBuildIssues()

    let capturedWsSend: any
    const mockServer = {
      ws: {
        send: function (payload: any) {
          capturedWsSend = payload
        },
      },
    } as unknown as ViteDevServer

    interceptBuildErrors(mockServer, {})

    // Simulate Vite pushing a compile error over WS
    mockServer.ws.send({
      type: 'error',
      err: {
        message: 'Failed to resolve import',
        plugin: 'vite:import-analysis',
        id: '/src/App.vue',
        frame: 'import foo from "non-existent"',
        stack: '',
      },
    })

    const issues = getBuildErrors()
    expect(issues.length).toBe(1)
    expect(issues[0].message).toContain('Failed to resolve import')
    expect(issues[0].message).toContain('vite:import-analysis')
  })
})

describe('server handler: setupBrowserErrorHandler', () => {
  it('should register WS listener and support beforeAnalyze filtering', async () => {
    const listeners: Record<string, Function> = {}
    const mockServer = {
      ws: {
        on: (event: string, cb: Function) => {
          listeners[event] = cb
        },
      },
    } as unknown as ViteDevServer

    const beforeAnalyze = vi.fn((err) => {
      if (err.msg.includes('ignore-me')) return false
      return err
    })

    setupBrowserErrorHandler(
      mockServer,
      {
        browserMonitor: {
          beforeAnalyze,
        },
      },
      process.cwd()
    )

    expect(listeners['copilot:browser-error']).toBeDefined()

    // Test ignored error
    await listeners['copilot:browser-error']({
      type: 'console.error',
      msg: 'ignore-me',
      payload: '',
      stack: '',
    })

    expect(beforeAnalyze).toHaveBeenCalled()
  })
})
