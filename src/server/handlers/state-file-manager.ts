import fs from 'fs'
import path from 'path'
import type { ViteDevServer } from 'vite'

export interface CopilotDevState {
  pid: number
  port: number
  host: string
  sseUrl: string
  messagesUrl: string
  root: string
  startedAt: number
}

const STATE_FILENAME = '.vite-copilot.json'
const VITE_CACHE_STATE_FILENAME = 'copilot-state.json'

function getStateFilePaths(root: string): string[] {
  const rootPath = path.resolve(root, STATE_FILENAME)
  const nodeModulesPath = path.resolve(root, 'node_modules/.vite', VITE_CACHE_STATE_FILENAME)
  return [rootPath, nodeModulesPath]
}

/**
 * 将当前 Vite 运行态的核心连接信息持久化写入工作区状态文件
 * 供 Stdio 代理脚本自动发现真实端口与 SSE URL
 */
export function writeStateFile(
  root: string,
  server: ViteDevServer,
  basePath: string = '/__vite-plugin-copilot-dev-mcp'
): CopilotDevState | null {
  try {
    const port = server.config.server?.port || 5173
    const host = typeof server.config.server?.host === 'string'
      ? server.config.server.host
      : '127.0.0.1'

    const sseUrl = `http://${host}:${port}${basePath}/sse`
    const messagesUrl = `http://${host}:${port}${basePath}/messages`

    const state: CopilotDevState = {
      pid: process.pid,
      port,
      host,
      sseUrl,
      messagesUrl,
      root: path.resolve(root),
      startedAt: Date.now(),
    }

    const jsonContent = JSON.stringify(state, null, 2)
    const filePaths = getStateFilePaths(root)

    for (const filePath of filePaths) {
      try {
        const dir = path.dirname(filePath)
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true })
        }
        fs.writeFileSync(filePath, jsonContent, 'utf-8')
      } catch {
        // 忽略局部路径写入失败（如 node_modules 尚未创建）
      }
    }

    return state
  } catch (err) {
    console.error('\x1b[33m%s\x1b[0m', '[Copilot-Dev] Warning: Failed to write workspace state file:', err)
    return null
  }
}

/**
 * 清理当前工作区生成的状态标记文件
 */
export function cleanStateFile(root: string): void {
  try {
    const filePaths = getStateFilePaths(root)
    for (const filePath of filePaths) {
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath)
        } catch {
          // ignore unlink error
        }
      }
    }
  } catch {
    // ignore
  }
}
