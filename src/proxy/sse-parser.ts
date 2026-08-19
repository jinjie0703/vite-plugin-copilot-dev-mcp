// src/proxy/sse-parser.ts
import type { SseEvent } from './types'

/**
 * 遵循 W3C SSE (Server-Sent Events) 规范的高性能流式解析器
 * 
 * 特性：
 * 1. 完整兼容 \r\n (CRLF) 与 \n (LF) 换行符
 * 2. 具备 Chunk 拆包缓存能力，跨多个 TCP Chunk 的长消息不会丢失状态
 * 3. 完整支持多行 `data:` 拼接 (依规范以 \n 连接)
 * 4. 严格遵循规范，默认事件类型为 'message'
 */
export class SseStreamParser {
  private buffer = ''
  private currentEvent = 'message'
  private currentDataLines: string[] = []

  /**
   * 推入新的网络 Chunk 数据并解析
   * @param chunk - 从 Socket 或 HTTP 响应接收到的原始字符串片段
   * @returns 解析出的完整 SSE 事件列表
   */
  public feed(chunk: string): SseEvent[] {
    this.buffer += chunk
    const rawLines = this.buffer.split('\n')
    // 最后一段可能是不完整的行，保留在 buffer 中等待下个 chunk
    this.buffer = rawLines.pop() || ''

    const events: SseEvent[] = []

    for (const rawLine of rawLines) {
      // 剔除末尾可能存在的 \r (兼容 CRLF)
      const line = rawLine.replace(/\r$/, '')

      if (line.startsWith('event:')) {
        // 允许 'event: custom' 或 'event:custom'
        const eventName = line.startsWith('event: ') ? line.slice(7) : line.slice(6)
        this.currentEvent = eventName.trim() || 'message'
      } else if (line.startsWith('data:')) {
        // 依据规范，仅移除字段名后面的第一个空格
        const dataContent = line.startsWith('data: ') ? line.slice(6) : line.slice(5)
        this.currentDataLines.push(dataContent)
      } else if (line.startsWith(':')) {
        // SSE 注释行 / Heartbeat 保活 ping，直接忽略
        continue
      } else if (line === '') {
        // 遇到空行表示一个 SSE 事件块结束
        if (this.currentDataLines.length > 0) {
          events.push({
            event: this.currentEvent || 'message',
            data: this.currentDataLines.join('\n'),
          })
        }
        // 重置下一个事件的收集状态
        this.currentEvent = 'message'
        this.currentDataLines = []
      }
    }

    return events
  }

  /**
   * 重置解析器状态（在断线重连时调用）
   */
  public reset(): void {
    this.buffer = ''
    this.currentEvent = 'message'
    this.currentDataLines = []
  }
}
