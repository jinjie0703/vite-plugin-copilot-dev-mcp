import fs from 'fs'
import path from 'path'
import type { ViteDevServer } from 'vite'
import { parse } from 'stacktrace-parser'
import { codeFrameColumns } from '@babel/code-frame'

/**
 * 将 Vite URL 路径（如 /src/App.vue、/@fs/C:/...、/node_modules/...）还原为本地磁盘绝对路径
 */
function resolveUrlToFsPath(root: string, url: string): string {
  let clean = url.split('?')[0]
  if (clean.startsWith('/@fs/')) {
    clean = clean.slice(5)
    // Windows 盘符兼容: /C:/path -> C:/path
    if (/^\/?[a-zA-Z]:/.test(clean)) {
      clean = clean.replace(/^\//, '')
    } else if (!clean.startsWith('/')) {
      clean = '/' + clean
    }
    return path.normalize(clean)
  }
  if (path.isAbsolute(clean)) {
    // 已经是绝对路径（或 Windows 盘符）
    if (/^[a-zA-Z]:/.test(clean) && fs.existsSync(clean)) {
      return path.normalize(clean)
    }
  }
  return path.resolve(root, clean.replace(/^[\\/]/, ''))
}

export async function resolveErrorCodeContext(
  server: ViteDevServer,
  root: string,
  stack: string
): Promise<string> {
  let codeContext = ''
  if (!stack || typeof stack !== 'string') return codeContext

  const frames = parse(stack)
  if (!frames || frames.length === 0) return codeContext

  const frame = frames.find(f => f.file && !f.file.includes('node_modules')) || frames[0]
  if (!frame || !frame.file) return codeContext

  let rawUrl = frame.file
  if (rawUrl.startsWith('http')) {
    try {
      rawUrl = new URL(rawUrl).pathname + new URL(rawUrl).search
    } catch {
      // ignore parsing error
    }
  }
  
  const cleanUrl = rawUrl.split('?')[0]
  let targetLine = frame.lineNumber || 1
  const targetCol = frame.column || 1

  // 转换 Vite URL 到本地文件系统真实路径 (支持 /@fs/ 绝对路径与 Windows 盘符)
  let absPath = resolveUrlToFsPath(root, cleanUrl)

  // 尝试通过 Vite ModuleGraph 拿到 Sourcemap 还原真实位置
  try {
    const moduleNode = await server.moduleGraph.getModuleByUrl(rawUrl) || await server.moduleGraph.getModuleByUrl(cleanUrl)
    if (moduleNode?.transformResult?.map) {
      const { SourceMapConsumer } = await import('source-map')
      const consumer = await new SourceMapConsumer(moduleNode.transformResult.map as import('source-map').RawSourceMap)
      try {
        const originalPosition = consumer.originalPositionFor({
          line: targetLine,
          column: targetCol,
        })

        if (originalPosition.line != null) {
          targetLine = originalPosition.line
          if (originalPosition.source && originalPosition.source !== 'null') {
            const cleanSource = originalPosition.source.replace(/^webpack:\/\/\//, '')
            const resolvedSourcePath = resolveUrlToFsPath(root, cleanSource)
            if (fs.existsSync(resolvedSourcePath)) {
              absPath = resolvedSourcePath
            }
          }
        }
      } finally {
        consumer.destroy()
      }
    }
  } catch {
    // SourceMap 解析失败，静默降级到原始行列号
  }

  if (fs.existsSync(absPath)) {
    try {
      const fileContent = fs.readFileSync(absPath, 'utf8')
      const codeFrame = codeFrameColumns(fileContent, {
        start: { line: targetLine, column: targetCol }
      }, {
        highlightCode: false,
        linesAbove: 5,
        linesBelow: 5
      })
      
      // 把真实的文件路径和行号附加到上下文中
      codeContext = `File: ${absPath}:${targetLine}\n\n${codeFrame}`
    } catch {
      /* ignore */
    }
  }

  return codeContext
}
