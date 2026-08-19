# vite-plugin-copilot-dev-mcp

<p align="center">
  <a href="./README.md">简体中文</a> | <b>English</b>
</p>

<p align="center">
  <img src="https://img.shields.io/npm/v/vite-plugin-copilot-dev-mcp.svg?style=flat-square&color=646CFF" alt="npm version" />
  <img src="https://img.shields.io/badge/Vite-3.x%20~%208.x-646CFF?style=flat-square&logo=vite&logoColor=white" alt="vite compatibility" />
  <img src="https://img.shields.io/badge/MCP-Standard%20v1.0-blue?style=flat-square" alt="mcp standard" />
  <img src="https://img.shields.io/badge/License-MIT-green.svg?style=flat-square" alt="license" />
</p>

An AI-powered development assistant probe and **Model Context Protocol (MCP) intelligent gateway** designed specifically for Vite-powered frontend applications.

By integrating this plugin into your Vite dev server, it acts as a silent runtime probe: **intercepting Vue/React component crashes, uncaught Promise rejections, and network failures in real-time**; and leveraging Vite's internal SourceMap pipeline to **accurately reconstruct obfuscated stacks into original TSX/Vue source code locations with live code frames**.

Paired with the standard MCP gateway, it gives your **AI IDEs (Cursor, Claude Desktop, Cline, Antigravity)** a bird's-eye view into frontend runtime errors for zero-copy, one-click automated diagnosis and reverse control!

---

## 🌟 Core Features

- 🚀 **Zero Friction Setup**: Just add the plugin in `vite.config.ts`. Non-intrusive and zero business code pollution.
- 🔍 **Full Runtime Error Interception**: Intercepts `console.error`, `window.onerror`, `unhandledrejection`, and `fetch`/`XHR` network errors with sensitive credential redaction (Authorization, Cookies, Tokens masked).
- 🎯 **Source Code Precision**: Combines Vite `ModuleGraph`, `source-map`, and `@babel/code-frame` to map bundled locations directly back to original TSX/Vue code lines with contextual snippets.
- 🤖 **Native MCP Dual-Mode Support**: Supports **HTTP SSE** and **Stdio** bridging, natively supporting Cursor, Claude Desktop, Antigravity, and Cline.
- ⚡ **Zero Disconnect & Smart Standby**:
  - **Port Auto-Discovery**: Automatically adapts to dynamic project ports (5173, 5174, 3000, etc.) without manual IDE port reconfiguration.
  - **Standby Fallback**: When the dev server is offline, the MCP proxy stays active in fallback mode—**the IDE indicator stays green with no disconnect errors**—and auto-connects the second Vite starts!
- 🛠️ **Reverse Control Tools**: AI can restart the Vite server, clear pre-bundling caches (`node_modules/.vite`), and trigger hot module invalidation directly via MCP Tools.

---

## 📦 Installation

```bash
npm i -D vite-plugin-copilot-dev-mcp
# or with pnpm
pnpm i -D vite-plugin-copilot-dev-mcp
# or with yarn
yarn add -D vite-plugin-copilot-dev-mcp
```

---

## 🚀 Quick Start

### 1. Add Plugin to `vite.config.ts`

```typescript
import { defineConfig } from 'vite'
import copilotDev from 'vite-plugin-copilot-dev-mcp'

export default defineConfig({
  plugins: [
    copilotDev({
      // Browser monitor options (all enabled by default)
      browserMonitor: {
        console: { error: true, warn: false },
        window: { onerror: true, unhandledrejection: true },
        network: { error: false, timeout: false },
      },
      // MCP server options
      mcp: {
        enabled: true,
      },
    }),
  ],
})
```

Start your development server with `npm run dev`.

---

## 🤖 AI IDE Configuration (MCP Setup)

Add this plugin as an **MCP Server** in your AI IDE using either of the following methods:

### Method 1: Global Stdio Smart Auto-Discovery (⭐ Recommended)

In your MCP configuration file (e.g., `mcp_config.json` or Claude Desktop config):

```json
{
  "mcpServers": {
    "vite-copilot": {
      "command": "npx",
      "args": ["-y", "vite-plugin-copilot-dev-mcp"]
    }
  }
}
```

> **✨ Why is this recommended?**
> 1. **No Absolute Path Hardcoding**: Works universally across machines.
> 2. **No Port Hardcoding**: Automatically discovers the active dev server port in the current workspace.
> 3. **Never Disconnects**: Falls back to standby mode if Vite is not running, keeping the IDE connection indicator green.

---

### Method 2: Direct HTTP SSE (For Cursor / Cline)

If your IDE supports native `SSE (Server-Sent Events)`:

- **Protocol**: `SSE`
- **Name**: `vite-copilot`
- **URL**: `http://127.0.0.1:5173/__vite-plugin-copilot-dev-mcp/sse`

---

## 📚 MCP Capabilities

### 1. MCP Resources

| Resource URI | Description |
| :--- | :--- |
| `vite://status` | **Vite Server Connection Status** - Check connection status, port, and error metrics. |
| `vite://errors/browser` | **Browser Runtime Errors** - Intercepted runtime errors with SourceMap reconstructed code frames. |
| `vite://errors/build` | **Build & Compilation Errors** - Syntax errors, Rollup warnings, and compilation issues. |
| `vite://config/resolved` | **Resolved Vite Configuration** - Effective runtime configuration (plugins, aliases, proxies). |
| `vite://transform/{filePath}` | **Transformed Code** - View transformed output from Vite plugin pipeline. |
| `vite://module-graph/{filePath}` | **Module Dependency Graph** - Query module importers and imported dependencies. |

---

### 2. MCP Tools

- **`restart_dev_server`**: Safely restart Vite Dev Server.
- **`clear_vite_cache`**: Clean `node_modules/.vite` pre-bundling cache and restart dev server.
- **`invalidate_module`**: Force invalidate a module and trigger HMR / full-reload.

---

### 3. MCP Prompts

- **`diagnose_browser_crash`**: Packages recent browser errors, code frames, and environment context to generate root cause analysis and fix patches.
- **`diagnose_build_error`**: Packages compile errors and Vite configuration to diagnose packaging and build failures.

---

## 📄 License

[MIT License](https://opensource.org/licenses/MIT) © 2026 [jinjie0703](https://github.com/jinjie0703)
