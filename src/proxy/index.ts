// src/proxy/index.ts
import fs from 'fs'
import { ProxyController } from './proxy-controller'
import type { PkgMeta } from './types'

export * from './types'
export * from './sse-parser'
export * from './state-detector'
export * from './fallback-handler'
export * from './proxy-controller'

export function runCli(): ProxyController {
  const explicitUrl = process.argv[2] && process.argv[2].startsWith('http') ? process.argv[2] : null

  let pkgMeta: PkgMeta = { name: 'vite-plugin-copilot-dev-mcp', version: '1.0.0' }
  try {
    const pkgPath = new URL('../../package.json', import.meta.url)
    if (fs.existsSync(pkgPath)) {
      pkgMeta = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
    }
  } catch {
    // safe fallback
  }

  const controller = new ProxyController({
    explicitUrl,
    pkgMeta,
  })

  controller.start()

  const shutdown = () => {
    controller.stop()
    process.exit(0)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)

  return controller
}

// 当通过命令行直接执行该文件时自动启动
const isDirectExecution =
  import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` ||
  process.argv[1]?.endsWith('proxy.js') ||
  process.argv[1]?.endsWith('mcp_stdio_proxy.mjs')

if (isDirectExecution) {
  runCli()
}
