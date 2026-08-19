// src/proxy/state-detector.ts
import fs from 'fs'
import path from 'path'

/**
 * 工作区 Vite Dev Server 状态标记文件探测器
 */
export class StateDetector {
  /**
   * 探测当前工作区中的 Vite MCP 状态
   * 
   * @param cwd - 工作区根路径，默认为 process.cwd()
   * @param explicitUrl - 用户通过命令行显式传入的 URL（如果存在则优先使用）
   * @returns 探测到的有效 SSE 连接 URL，若未运行则返回 null
   */
  public static discover(cwd: string = process.cwd(), explicitUrl?: string | null): string | null {
    if (explicitUrl && explicitUrl.startsWith('http')) {
      return explicitUrl
    }

    const candidatePaths = [
      path.resolve(cwd, '.vite-copilot.json'),
      path.resolve(cwd, 'node_modules/.vite/copilot-state.json'),
      path.resolve(cwd, '../.vite-copilot.json'),
    ]

    for (const candidate of candidatePaths) {
      if (fs.existsSync(candidate)) {
        try {
          const content = fs.readFileSync(candidate, 'utf-8')
          const data = JSON.parse(content)
          if (data && typeof data.sseUrl === 'string' && data.sseUrl.startsWith('http')) {
            return data.sseUrl
          }
        } catch {
          // 忽略解析错误或并发读写时的临时空文件
        }
      }
    }

    return null
  }
}
