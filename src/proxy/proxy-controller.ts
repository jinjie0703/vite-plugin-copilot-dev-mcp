// src/proxy/proxy-controller.ts
import http from 'http'
import https from 'https'
import readline from 'readline'
import type { ProxyMode, ProxyControllerOptions, JsonRpcRequest } from './types'
import { SseStreamParser } from './sse-parser'
import { StateDetector } from './state-detector'
import { FallbackHandler } from './fallback-handler'

export class ProxyController {
  private mode: ProxyMode = 'DISCOVERY'
  private explicitUrl: string | null = null
  private cwd: string
  private activeSseUrl: string | null = null
  private messagesEndpoint: string | null = null
  private messageQueue: string[] = []
  private pollTimer: NodeJS.Timeout | null = null
  private currentSseReq: http.ClientRequest | null = null
  private connectionFailures = 0
  private lastFailedUrl: string | null = null

  private sseParser = new SseStreamParser()
  private fallbackHandler: FallbackHandler
  private rl: readline.Interface | null = null

  private stdout: NodeJS.WriteStream
  private stdin: NodeJS.ReadStream
  private stderr: NodeJS.WriteStream
  private logger?: (msg: string) => void
  private pollInterval: number
  private connectTimeoutMs: number

  constructor(options: ProxyControllerOptions = {}) {
    this.explicitUrl = options.explicitUrl && options.explicitUrl.startsWith('http') ? options.explicitUrl : null
    this.cwd = options.cwd || process.cwd()
    this.fallbackHandler = new FallbackHandler(options.pkgMeta)
    this.stdout = options.stdout || process.stdout
    this.stdin = options.stdin || process.stdin
    this.stderr = options.stderr || process.stderr
    this.logger = options.logger
    this.pollInterval = options.pollInterval || 1500
    this.connectTimeoutMs = options.connectTimeoutMs || 5000
    this.activeSseUrl = this.explicitUrl
  }

  public getMode(): ProxyMode {
    return this.mode
  }

  public getActiveSseUrl(): string | null {
    return this.activeSseUrl
  }

  public getMessagesEndpoint(): string | null {
    return this.messagesEndpoint
  }

  public getQueueLength(): number {
    return this.messageQueue.length
  }

  private logDebug(msg: string): void {
    if (this.logger) {
      this.logger(msg)
    } else {
      this.stderr.write(`[Vite Copilot Proxy] ${msg}\n`)
    }
  }

  private getHttpModule(urlStr: string | null) {
    return urlStr && urlStr.startsWith('https:') ? https : http
  }

  /**
   * 启动代理服务
   */
  public start(): void {
    this.setupStdio()

    const initialUrl = StateDetector.discover(this.cwd, this.explicitUrl)
    if (initialUrl) {
      this.connectSSE(initialUrl)
    } else {
      this.logDebug('No active .vite-copilot.json found. Starting in standby fallback mode.')
      this.switchToFallback()
    }
  }

  /**
   * 停止代理服务并释放所有资源
   */
  public stop(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }

    if (this.currentSseReq) {
      try {
        this.currentSseReq.destroy()
      } catch {
        // ignore
      }
      this.currentSseReq = null
    }

    if (this.rl) {
      this.rl.close()
      this.rl = null
    }
  }

  private setupStdio(): void {
    if (this.rl) return

    this.rl = readline.createInterface({
      input: this.stdin,
      terminal: false,
    })

    this.rl.on('line', (line) => {
      this.handleStdioLine(line)
    })
  }

  /**
   * 处理从标准输入接收到的一行文本
   */
  public handleStdioLine(line: string): void {
    const trimmed = line.trim()
    if (!trimmed) return

    if (this.mode === 'PROXY' && this.messagesEndpoint) {
      this.sendPost(trimmed)
    } else if (this.mode === 'PROXY' && !this.messagesEndpoint) {
      this.messageQueue.push(trimmed)
    } else {
      // FALLBACK mode
      try {
        const jsonMsg = JSON.parse(trimmed) as JsonRpcRequest
        const response = this.fallbackHandler.handleMessage(jsonMsg)
        if (response) {
          this.stdout.write(JSON.stringify(response) + '\n')
        }
      } catch {
        // 忽略无法解析的脏数据
      }
    }
  }

  private connectSSE(targetUrl: string): void {
    if (this.currentSseReq) {
      try {
        this.currentSseReq.destroy()
      } catch {
        // ignore
      }
      this.currentSseReq = null
    }

    this.messagesEndpoint = null
    this.activeSseUrl = targetUrl
    this.sseParser.reset()
    const client = this.getHttpModule(targetUrl)

    try {
      const req = client.get(
        targetUrl,
        {
          headers: { Accept: 'text/event-stream' },
          timeout: this.connectTimeoutMs,
        },
        (res) => {
          if (res.statusCode !== 200) {
            this.logDebug(`SSE connect status ${res.statusCode}. Falling back...`)
            this.handleConnectFailure(targetUrl)
            return
          }

          // 核心修复：建立连接成功后，禁用 Socket 空闲超时，防止长连接被 Node.js 3秒强制掐断
          req.setTimeout(0)

          this.mode = 'PROXY'
          this.connectionFailures = 0
          this.lastFailedUrl = null
          this.logDebug(`Successfully attached to Vite MCP at ${targetUrl}`)

          res.on('data', (chunk: Buffer | string) => {
            const events = this.sseParser.feed(chunk.toString())
            for (const ev of events) {
              if (ev.event === 'endpoint' && ev.data) {
                this.messagesEndpoint = ev.data.trim()
                this.flushQueue()
              } else if (ev.event === 'message' && ev.data) {
                // 透明透传给 IDE stdout
                this.stdout.write(ev.data + '\n')
              }
            }
          })

          res.on('end', () => {
            this.logDebug('Vite Dev Server SSE connection closed. Switching to fallback mode...')
            this.switchToFallback()
          })

          res.on('error', (err) => {
            this.logDebug(`SSE response stream error: ${err.message}`)
            this.handleConnectFailure(targetUrl)
          })
        }
      )

      req.on('timeout', () => {
        this.logDebug(`SSE connection timeout to ${targetUrl}`)
        req.destroy()
        this.handleConnectFailure(targetUrl)
      })

      req.on('error', (err) => {
        this.logDebug(`SSE connection error: ${err.message}`)
        this.handleConnectFailure(targetUrl)
      })

      this.currentSseReq = req
    } catch (err) {
      this.logDebug(`SSE init error: ${err instanceof Error ? err.message : String(err)}`)
      this.handleConnectFailure(targetUrl)
    }
  }

  private sendPost(line: string): void {
    if (!this.messagesEndpoint || !this.activeSseUrl) {
      this.messageQueue.push(line)
      return
    }

    try {
      const postUrl = new URL(this.messagesEndpoint, this.activeSseUrl)
      const client = this.getHttpModule(postUrl.protocol)

      const postReq = client.request(
        postUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(line),
          },
        },
        (postRes) => {
          postRes.on('data', () => {}) // 消费响应体以释放 Socket
        }
      )

      postReq.on('error', (err) => {
        this.logDebug(`POST error: ${err.message}`)
      })

      postReq.write(line)
      postReq.end()
    } catch (err) {
      this.logDebug(`Failed to send POST message: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  private flushQueue(): void {
    while (this.messageQueue.length > 0 && this.messagesEndpoint && this.activeSseUrl) {
      const line = this.messageQueue.shift()
      if (line) {
        this.sendPost(line)
      }
    }
  }

  private switchToFallback(): void {
    this.mode = 'FALLBACK'
    this.messagesEndpoint = null
    if (!this.pollTimer) {
      this.pollTimer = setInterval(() => this.pollForViteServer(), this.pollInterval)
    }
  }

  private pollForViteServer(): void {
    const discovered = StateDetector.discover(this.cwd, this.explicitUrl)
    if (discovered) {
      // 若上次连接此 URL 失败，按节流策略每 4 次 tick (~6s) 重试一次
      if (this.lastFailedUrl === discovered && this.connectionFailures > 0 && this.connectionFailures % 4 !== 0) {
        this.connectionFailures++
        return
      }

      if (this.mode !== 'PROXY' || this.activeSseUrl !== discovered) {
        this.logDebug(`Discovered active Vite Dev Server state at ${discovered}`)
        if (this.pollTimer) {
          clearInterval(this.pollTimer)
          this.pollTimer = null
        }
        this.connectSSE(discovered)
      }
    } else {
      this.lastFailedUrl = null
      this.connectionFailures = 0
    }
  }

  private handleConnectFailure(url: string): void {
    this.lastFailedUrl = url
    this.connectionFailures++
    this.switchToFallback()
  }
}
