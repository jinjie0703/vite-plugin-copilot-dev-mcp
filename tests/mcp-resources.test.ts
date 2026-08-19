import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  setServer,
  clearServer,
  pushBuildIssue,
  pushBrowserError,
  clearBuildIssues,
  clearBrowserErrors,
  getBuildErrors,
  getBuildWarnings,
  getBrowserErrors,
} from '../src/mcp/context'
import { registerStatusResource } from '../src/mcp/resources/status'
import { registerBuildErrorsResource } from '../src/mcp/resources/build-errors'
import { registerBrowserErrorsResource } from '../src/mcp/resources/browser-errors'
import { registerViteConfigResource } from '../src/mcp/resources/vite-config'
import { registerDiagnoseBrowserPrompt } from '../src/mcp/prompts/diagnose-browser'
import { registerDiagnoseBuildPrompt } from '../src/mcp/prompts/diagnose-build'
import type { ViteDevServer } from 'vite'

describe('MCP Context & Resources & Prompts test suite', () => {
  let registeredResources: Record<string, Function> = {}
  let registeredPrompts: Record<string, Function> = {}

  const mockMcpServer: any = {
    resource: (name: string, uri: any, opts: any, handler?: Function) => {
      const fn = typeof opts === 'function' ? opts : handler
      registeredResources[name] = fn!
    },
    registerPrompt: (name: string, opts: any, handler?: Function) => {
      const fn = typeof opts === 'function' ? opts : handler
      registeredPrompts[name] = fn!
    },
  }

  beforeEach(() => {
    registeredResources = {}
    registeredPrompts = {}
    clearServer()
    clearBuildIssues()
    clearBrowserErrors()

    registerStatusResource(mockMcpServer)
    registerBuildErrorsResource(mockMcpServer)
    registerBrowserErrorsResource(mockMcpServer)
    registerViteConfigResource(mockMcpServer)
    registerDiagnoseBrowserPrompt(mockMcpServer)
    registerDiagnoseBuildPrompt(mockMcpServer)
  })

  it('should generate accurate markdown for vite://status in online and standby modes', async () => {
    // Standby mode
    const statusHandler = registeredResources['server-status']
    const standbyRes = await statusHandler()
    expect(standbyRes.contents[0].text).toContain('STANDBY')

    // Online mode
    const mockServer = {
      config: {
        root: '/app',
        mode: 'development',
        server: { port: 3000, host: '127.0.0.1' },
        plugins: [{ name: 'vite:vue' }],
      },
    } as unknown as ViteDevServer

    setServer(mockServer)
    const onlineRes = await statusHandler()
    expect(onlineRes.contents[0].text).toContain('ONLINE')
    expect(onlineRes.contents[0].text).toContain('3000')
  })

  it('should generate markdown for build-errors resource', async () => {
    pushBuildIssue('error', 'Transform failed in App.vue')
    pushBuildIssue('warn', 'Sourcemap is missing')

    const handler = registeredResources['build-errors']
    const res = await handler()

    expect(res.contents[0].text).toContain('Build Errors')
    expect(res.contents[0].text).toContain('Transform failed in App.vue')
    expect(res.contents[0].text).toContain('Build Warnings')
  })

  it('should generate markdown for browser-errors resource with network payload', async () => {
    pushBrowserError({
      type: 'network-fetch',
      message: 'Fetch Error HTTP 500',
      payload: JSON.stringify({
        request: { method: 'POST', url: '/api/login', headers: {} },
        response: { status: 500, headers: {}, body: 'Internal Server Error' },
      }),
      stack: 'Error at api.ts:15:3',
      codeContext: '15 | fetch("/api/login")',
    })

    const handler = registeredResources['browser-errors']
    const res = await handler()

    expect(res.contents[0].text).toContain('Browser Runtime Errors')
    expect(res.contents[0].text).toContain('POST /api/login')
    expect(res.contents[0].text).toContain('HTTP 500')
  })

  it('should generate prompt messages for diagnose_browser_crash', async () => {
    pushBrowserError({
      type: 'window.onerror',
      message: 'Uncaught ReferenceError: foo is not defined',
      payload: '',
      stack: 'at main.ts:5:1',
      codeContext: '5 | foo()',
    })

    const promptHandler = registeredPrompts['diagnose_browser_crash']
    const prompt = await promptHandler({ language: 'zh-CN' })

    expect(prompt.messages[0].content.text).toContain('foo is not defined')
    expect(prompt.messages[0].content.text).toContain('请使用中文回复')
  })

  it('should generate prompt messages for diagnose_build_error', async () => {
    pushBuildIssue('error', 'Rollup failed to resolve module')

    const promptHandler = registeredPrompts['diagnose_build_error']
    const prompt = await promptHandler({ language: 'en-US' })

    expect(prompt.messages[0].content.text).toContain('Rollup failed to resolve module')
    expect(prompt.messages[0].content.text).toContain('Please respond in English')
  })
})
