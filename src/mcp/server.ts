// MCP Server 核心：创建并配置 McpServer 实例
// 注册所有 Resources、Tools、Prompts

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { registerAllResources } from './resources'
import { registerAllTools } from './tools'
import { registerAllPrompts } from './prompts'
import { fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'

function getPackageMeta(): { name: string; version: string } {
  try {
    const _dirname = typeof __dirname !== 'undefined' ? __dirname : fileURLToPath(new URL('.', import.meta.url))
    const candidatePaths = [
      path.resolve(_dirname, '../package.json'),
      path.resolve(_dirname, '../../package.json'),
      path.resolve(process.cwd(), 'package.json'),
    ]
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf-8')
        const data = JSON.parse(raw)
        if (data.name && data.version) {
          return { name: data.name, version: data.version }
        }
      }
    }
  } catch {
    // fallback safe default
  }
  return { name: 'vite-plugin-copilot-dev-mcp', version: '1.0.0' }
}

/**
 * 创建并返回配置好的 MCP Server 实例。
 * 每个 SSE 客户端连接都需要一个独立的实例。
 */
export function createMcpServer(): McpServer {
  const meta = getPackageMeta()
  const server = new McpServer({
    name: meta.name,
    version: meta.version,
  })

  // 注册所有能力
  registerAllResources(server)
  registerAllTools(server)
  registerAllPrompts(server)

  return server
}