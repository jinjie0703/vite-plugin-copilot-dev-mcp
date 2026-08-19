// MCP Resource Template: vite://transform/{filePath}
// 暴露文件经过 Vite 插件管线转换后的代码（和源码可能差异很大）

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js'
import { getServer } from '../context'

export function registerTransformedCodeResource(server: McpServer) {
  server.resource(
    'transformed-code',
    new ResourceTemplate('vite://transform/{filePath}', {
      list: undefined, // 按需查询，不主动列举
    }),
    {
      description: 'The transformed/compiled code of a file after passing through Vite\'s plugin pipeline. This shows what Vite actually serves to the browser, which can be very different from the original source code (e.g., Vue SFC compilation, JSX transform, TypeScript compilation).',
    },
    async (uri, { filePath }) => {
      const viteServer = getServer()
      if (!viteServer) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'text/plain',
              text: '⚠️ Vite Dev Server is not running.',
            },
          ],
        }
      }

      const decodedPath = decodeURIComponent(filePath as string)

      // 尝试从模块图中获取已缓存的转换结果
      const moduleNode =
        viteServer.moduleGraph.getModuleById(decodedPath) ||
        (await viteServer.moduleGraph.getModuleByUrl(decodedPath))

      let code = moduleNode?.transformResult?.code

      // 如果缓存中没有（如模块尚未在浏览器中请求过），主动触发 transformRequest 编译
      if (!code) {
        try {
          const transformResult = await viteServer.transformRequest(decodedPath)
          if (transformResult?.code) {
            code = transformResult.code
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          return {
            contents: [
              {
                uri: uri.href,
                mimeType: 'text/plain',
                text: `❌ Error transforming module: ${decodedPath}\n${msg}`,
              },
            ],
          }
        }
      }

      if (!code) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'text/plain',
              text: `⚠️ No transform result for: ${decodedPath}\nThe file may not exist or cannot be processed by Vite plugins.`,
            },
          ],
        }
      }

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/javascript',
            text: code,
          },
        ],
      }
    }
  )
}
