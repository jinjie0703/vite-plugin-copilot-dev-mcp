// MCP Resource: vite://status
// 暴露当前 Vite Dev Server 运行时状态与连接概览

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { getServer, getRoot, getBuildErrors, getBuildWarnings, getBrowserErrors } from '../context'

const RESOURCE_URI = 'vite://status'

export function registerStatusResource(server: McpServer) {
  server.resource(
    'server-status',
    RESOURCE_URI,
    {
      description: 'Current status of the Vite Dev Server and MCP runtime context, including connection state, server port, root directory, and current issue counts.',
    },
    async () => {
      const viteServer = getServer()
      const root = getRoot()
      const buildErrors = getBuildErrors()
      const buildWarnings = getBuildWarnings()
      const browserErrors = getBrowserErrors()

      const isRunning = Boolean(viteServer)
      const port = viteServer?.config.server?.port || 5173
      const host = typeof viteServer?.config.server?.host === 'string'
        ? viteServer.config.server.host
        : '127.0.0.1'

      const lines: string[] = [
        '# ⚡ Vite Copilot MCP Server Status\n',
        `**Status:** ${isRunning ? '🟢 ONLINE (Dev Server Running)' : '🟡 STANDBY (Dev Server Offline)'}`,
        `**Project Root:** \`${root}\``,
        `**Host / Port:** \`http://${host}:${port}\``,
        `**SSE Endpoint:** \`http://${host}:${port}/__vite-plugin-copilot-dev-mcp/sse\``,
        `**Timestamp:** ${new Date().toISOString()}\n`,
        '## 📊 Diagnostic Metrics',
        `- **Browser Runtime Errors:** ${browserErrors.length}`,
        `- **Build Errors:** ${buildErrors.length}`,
        `- **Build Warnings:** ${buildWarnings.length}`,
      ]

      if (viteServer) {
        const mode = viteServer.config.mode
        const pluginsCount = viteServer.config.plugins?.length || 0
        lines.push(`\n## 🛠️ Environment Info`)
        lines.push(`- **Mode:** \`${mode}\``)
        lines.push(`- **Active Plugins:** ${pluginsCount}`)
      }

      return {
        contents: [
          {
            uri: RESOURCE_URI,
            mimeType: 'text/markdown',
            text: lines.join('\n'),
          },
        ],
      }
    }
  )
}
