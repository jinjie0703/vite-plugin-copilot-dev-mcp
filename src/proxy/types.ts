// src/proxy/types.ts

export type ProxyMode = 'DISCOVERY' | 'PROXY' | 'FALLBACK'

export interface SseEvent {
  event: string
  data: string
}

export interface JsonRpcRequest {
  jsonrpc: string
  id?: string | number
  method: string
  params?: Record<string, unknown>
}

export interface JsonRpcResponse {
  jsonrpc: '2.0'
  id?: string | number | null
  result?: unknown
  error?: {
    code: number
    message: string
    data?: unknown
  }
}

export interface PkgMeta {
  name: string
  version: string
}

export interface ProxyControllerOptions {
  explicitUrl?: string | null
  cwd?: string
  pkgMeta?: PkgMeta
  pollInterval?: number
  connectTimeoutMs?: number
  stdout?: NodeJS.WriteStream
  stdin?: NodeJS.ReadStream
  stderr?: NodeJS.WriteStream
  logger?: (msg: string) => void
}
