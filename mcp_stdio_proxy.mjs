#!/usr/bin/env node
// mcp_stdio_proxy.mjs - Lightweight CLI loader for Stdio MCP Proxy
import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distProxyPath = path.resolve(__dirname, 'dist/proxy.js')

if (fs.existsSync(distProxyPath)) {
  await import(pathToFileURL(distProxyPath).href)
} else {
  const srcProxyPath = path.resolve(__dirname, 'src/proxy/index.ts')
  const { runCli } = await import(pathToFileURL(srcProxyPath).href)
  runCli()
}
