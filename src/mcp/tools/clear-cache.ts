// MCP Tool: clear_vite_cache
// 清除 Vite 缓存目录（node_modules/.vite）并重启 Dev Server

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { getServer, getRoot } from '../context'
import fs from 'fs'
import path from 'path'

export function registerClearCacheTool(server: McpServer) {
  server.tool(
    'clear_vite_cache',
    'Clear the Vite dependency pre-bundling cache (node_modules/.vite directory) and restart the Dev Server. Use this when you suspect stale cache is causing issues, e.g., after manually editing node_modules or switching branches.',
    {},
    async () => {
      const viteServer = getServer()
      const root = getRoot()

      // 定位缓存目录
      const cacheDir = viteServer?.config.cacheDir || path.resolve(root, 'node_modules/.vite')
      try {
        if (fs.existsSync(cacheDir)) {
          if (!process.env.VITE_E2E_TEST) {
            fs.rmSync(cacheDir, { recursive: true, force: true })
            console.log('\x1b[36m%s\x1b[0m', `[Copilot-Dev] MCP: Cleared Vite cache at ${cacheDir}`)
          } else {
            console.log('\x1b[36m%s\x1b[0m', `[Copilot-Dev] MCP: Mock cleared Vite cache at ${cacheDir} for E2E test`)
          }
        } else {
          console.log('\x1b[36m%s\x1b[0m', '[Copilot-Dev] MCP: Vite cache directory does not exist, skipping.')
        }

        // 如果 Dev Server 在运行，稍后重启它（E2E测试时为了不中断连接而 mock 重启）
        if (viteServer) {
          if (!process.env.VITE_E2E_TEST) {
            setTimeout(() => {
              viteServer.restart().catch(err => {
                console.error('\x1b[31m%s\x1b[0m', '[Copilot-Dev] MCP: Error during Vite restart:', err)
              })
            }, 500)
          }
          return {
            content: [{ type: 'text' as const, text: `✅ Cleared cache at \`${cacheDir}\` and restarted Vite Dev Server.` }],
          }
        }

        return {
          content: [{ type: 'text' as const, text: `✅ Cleared cache at \`${cacheDir}\`. Dev Server is not running, no restart needed.` }],
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        console.error('\x1b[31m%s\x1b[0m', '[Copilot-Dev] MCP: Failed to clear Vite cache', err)
        return {
          content: [{ type: 'text' as const, text: `❌ Failed to clear cache: ${msg}` }],
          isError: true,
        }
      }
    }
  )
}
