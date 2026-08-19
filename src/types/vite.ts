// Vite 生命周期交互的类型

import type { z } from 'zod'
import type { BrowserMonitorOptionsSchema, CopilotDevOptionsSchema } from './schema'
import type { McpServerOptions } from './mcp'

export interface BrowserMonitorErrorContext {
  type: string
  msg: string
  payload: unknown
  stack: string
  codeContext: string
}

export type BrowserMonitorBeforeAnalyzeResult = {
  type?: string
  msg?: string
  payload?: unknown
  stack?: string
  codeContext?: string
} | false | null | void

export interface BrowserMonitorConsoleOptions {
  /** 是否拦截 console.error，默认 true */
  error?: boolean
  /** 是否拦截 console.warn，默认 false */
  warn?: boolean
}

export interface BrowserMonitorWindowOptions {
  /** 是否拦截 window.onerror (运行时 JS 错误)，默认 true */
  onerror?: boolean
  /** 是否拦截 window.onunhandledrejection (未捕获的 Promise 错误)，默认 true */
  unhandledrejection?: boolean
}

export interface BrowserMonitorNetworkOptions {
  /** 是否记录网络请求错误，默认 false */
  error?: boolean
  /** 是否记录网络超时，默认 false */
  timeout?: boolean
}

/** 浏览器监控配置选项 */
export interface BrowserMonitorOptions {
  /** 控制台拦截配置 */
  console?: BrowserMonitorConsoleOptions
  /** 全局窗口事件拦截配置 */
  window?: BrowserMonitorWindowOptions
  /** 网络请求拦截配置 (目前主要用于错误上报) */
  network?: BrowserMonitorNetworkOptions
  /**
   * 错误防抖/缓存时间（秒）。在指定时间内，如果出现完全相同的错误，只会处理一次。
   * 默认值：120
   */
  cacheExpirySeconds?: number
  /**
   * 错误处理前的拦截器钩子
   * 返回 false/null 可以拦截报错，返回对象可覆盖默认收集到的错误信息
   */
  beforeAnalyze?: (errorContext: BrowserMonitorErrorContext) => BrowserMonitorBeforeAnalyzeResult
}

export interface CopilotDevOptions {
  /** 浏览器终端监控配置。设置为 true 启用默认配置，设置为对象进行精细化配置，设置为 false 关闭。 */
  browserMonitor?: boolean | BrowserMonitorOptions
  /**
   * 自定义构建日志过滤函数，返回 false 的警告/报错将被丢弃，不会暴露给 MCP 上下文。
   * 可以用来过滤掉确知的第三方库无用警告，提高信噪比。
   */
  logFilter?: (level: 'warn' | 'error', msg: string) => boolean
  /**
   * MCP (Model Context Protocol) Server 配置。
   * 启用后，插件会在 Vite Dev Server 上暴露 MCP SSE 端点，
   * 让外部 AI IDE（如 Cursor、Claude Desktop）可以读取 Vite 运行时状态。
   * 设置为 true 使用默认配置，设置为对象进行自定义配置，设置为 false 禁用。
   * 默认启用。
   */
  mcp?: boolean | McpServerOptions
}

export type ResolvedBrowserMonitorOptions = z.output<typeof BrowserMonitorOptionsSchema> & {
  beforeAnalyze?: (errorContext: BrowserMonitorErrorContext) => BrowserMonitorBeforeAnalyzeResult
}

export type ResolvedCopilotDevOptions = z.output<typeof CopilotDevOptionsSchema> & {
  logFilter?: (level: 'warn' | 'error', msg: string) => boolean
  browserMonitor: boolean | ResolvedBrowserMonitorOptions
}