import { safeStringify, createInterceptor } from '../utils'
import type { BrowserMonitorOptions } from '../../types'

type SendErrorFn = (type: string, payload: unknown, msg: string, stack: string) => void

function extractStack(args: unknown[]): string {
  for (const arg of args) {
    if (arg instanceof Error && arg.stack) {
      return arg.stack
    }
    if (typeof arg === 'object' && arg !== null && 'stack' in arg && typeof (arg as { stack: unknown }).stack === 'string') {
      return (arg as { stack: string }).stack
    }
  }
  return new Error().stack || ''
}

/**
 * 设置控制台相关的监控拦截器 (console.error, console.warn)
 */
export function setupConsoleInterceptor(config: BrowserMonitorOptions, sendError: SendErrorFn) {
  // Intercept console.error if enabled
  if (config.console?.error) {
    console.error = createInterceptor(console.error, (...args: unknown[]) => {
      try {
        const errorStr = args
          .map((arg) => (typeof arg === 'object' ? safeStringify(arg) : String(arg)))
          .join(' ')
        const stack = extractStack(args)
        sendError('console.error', errorStr, 'Console Error', stack)
      } catch {
        sendError('console.error', 'Stringify error', 'Console Error', '')
      }
    })
  }

  // Intercept console.warn if enabled
  if (config.console?.warn) {
    console.warn = createInterceptor(console.warn, (...args: unknown[]) => {
      try {
        const warnStr = args
          .map((arg) => (typeof arg === 'object' ? safeStringify(arg) : String(arg)))
          .join(' ')
        const stack = extractStack(args)
        sendError('console.warn', warnStr, 'Console Warning', stack)
      } catch {
        sendError('console.warn', 'Stringify error', 'Console Warning', '')
      }
    })
  }
}
