// src/proxy/fallback-handler.ts
import type { JsonRpcRequest, JsonRpcResponse, PkgMeta } from './types'

export const OFFLINE_NOTICE =
  '⚠️ [Vite Copilot] 当前工作区尚未检测到运行中的 Vite Dev Server。\n\n' +
  '💡 请在终端中运行 `npm run dev` 启动前端工程。启动后助手将秒级自动接入，无需重启 IDE。'

/**
 * 离线 Standby 模式的 JSON-RPC 消息处理器
 * 当 Vite 尚未运行或暂未发现状态文件时，在本地模拟 MCP 握手与基础资源响应，
 * 保持 IDE（Cursor、Claude Desktop、Windsurf）连接不报红。
 */
export class FallbackHandler {
  constructor(
    public pkgMeta: PkgMeta = { name: 'vite-plugin-copilot-dev-mcp', version: '1.0.0' }
  ) {}

  /**
   * 处理离线模式下的 MCP JSON-RPC 请求
   * @param request - 解析出的 JSON-RPC 请求对象
   * @returns 标准的 JSON-RPC 响应对象，若为 Notification 则返回 null
   */
  public handleMessage(request: JsonRpcRequest): JsonRpcResponse | null {
    const { id, method, params } = request

    if (!method) return null

    switch (method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            protocolVersion: '2024-11-05',
            serverInfo: {
              name: `${this.pkgMeta.name}-proxy`,
              version: this.pkgMeta.version,
            },
            capabilities: {
              resources: {},
              tools: {},
              prompts: {},
            },
          },
        }

      case 'notifications/initialized':
        // Notification，协议规定不需要任何回包
        return null

      case 'ping':
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {},
        }

      case 'resources/list':
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            resources: [
              {
                uri: 'vite://status',
                name: 'Vite Server Status',
                description: 'Current Vite Dev Server and MCP runtime connection status',
                mimeType: 'text/markdown',
              },
              {
                uri: 'vite://errors/browser',
                name: 'Browser Runtime Errors',
                description: 'Runtime errors from browser with source-mapped stack traces',
                mimeType: 'text/markdown',
              },
              {
                uri: 'vite://errors/build',
                name: 'Build Errors',
                description: 'Vite compile and build errors/warnings',
                mimeType: 'text/markdown',
              },
              {
                uri: 'vite://config/resolved',
                name: 'Resolved Vite Configuration',
                description: 'Effective Vite runtime configuration including plugins and aliases',
                mimeType: 'application/json',
              },
              {
                uri: 'vite://module-graph',
                name: 'Vite Module Graph Statistics',
                description: 'Overview of loaded, transformed, and imported modules in Vite dev session',
                mimeType: 'application/json',
              },
            ],
          },
        }

      case 'resources/read': {
        const uri = (typeof params?.uri === 'string' ? params.uri : '')
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            contents: [
              {
                uri,
                mimeType: 'text/markdown',
                text: OFFLINE_NOTICE,
              },
            ],
          },
        }
      }

      case 'tools/list':
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            tools: [
              {
                name: 'restart_dev_server',
                description: 'Restart the Vite Dev Server',
                inputSchema: { type: 'object', properties: {} },
              },
              {
                name: 'clear_vite_cache',
                description: 'Clear Vite dependency pre-bundling cache and restart Dev Server',
                inputSchema: { type: 'object', properties: {} },
              },
              {
                name: 'invalidate_module',
                description: 'Force Vite to invalidate and reload a specific module triggering HMR',
                inputSchema: {
                  type: 'object',
                  properties: {
                    filePath: { type: 'string', description: 'File path or module URL to invalidate' },
                  },
                  required: ['filePath'],
                },
              },
            ],
          },
        }

      case 'tools/call':
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: '❌ Vite Dev Server 尚未启动，无法执行该操作。请先在终端运行 `npm run dev`。',
              },
            ],
            isError: true,
          },
        }

      case 'prompts/list':
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            prompts: [
              {
                name: 'diagnose_browser_crash',
                description: 'Diagnose browser runtime errors with source-mapped stack traces',
              },
              {
                name: 'diagnose_build_error',
                description: 'Diagnose Vite build and compile errors with configuration context',
              },
            ],
          },
        }

      case 'prompts/get':
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: OFFLINE_NOTICE,
                },
              },
            ],
          },
        }

      default:
        if (id !== undefined) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32601,
              message: `Method not found: ${method}`,
            },
          }
        }
        return null
    }
  }
}
