# ⚙️ Vite 插件生命周期与 MCP 挂载机制速查

本项目为 Vite Dev Server 赋能 MCP (Model Context Protocol) 协议能力与探针监控。

## 1. 核心钩子生命周期执行时序

```mermaid
graph TD
    A["config / configResolved"] -->|"读取并存储 Vite 用户配置"| B["configureServer(server)"]
    B -->|"1. 挂载 MCP 中间件 (/sse, /messages)"| C["中间件就绪"]
    B -->|"2. 注册 Context 单例 (activeServer)"| D["上下文绑定"]
    B -->|"3. 劫持 Dev Server 重启事件"| E["重启钩子"]
    F["transformIndexHtml"] -->|"注入 virtual:copilot-dev-client 探针"| G["浏览器探针运行"]
    H["handleHotUpdate"] -->|"监控 HMR 状态与模块变更"| I["MCP 状态更新"]
    J["httpServer.on('close')"] -->|"清理 Session 与 Context 实例"| K["优雅卸载"]
```

## 2. 关键设计细节

### A. 探针注入机制 (`transformIndexHtml` & 虚拟模块)
- 插件拦截 HTML 入口，在 `<head>` 中注入 `<script type="module" src="/@id/virtual:copilot-dev-client"></script>`。
- 浏览器端 `virtual:copilot-dev-client` 劫持 `console.error`、`window.onerror` 和 `unhandledrejection`，将错误堆栈回传给 Vite Dev Server。

### B. 重启防护与竞态排查 (`server.restart()`)
- 当调用 `restart_dev_server` MCP Tool 时，执行 `server.restart()`。
- Vite 在内部会关闭旧 Server 并异步创建新 Server。
- **排查要点**：旧 Server 触发 `close` 时必须校验 `if (viteContext.server !== serverToClear) return;` 避免把新实例的上下文冲掉。

### C. SourceMap 解析 (`src/sourcemap/`)
- 浏览器抛出的错误堆栈通常是经过 Vite 转换后的虚拟文件（如 `/@fs/...` 或带 hash 的模块）。
- 插件利用 `source-map` 和 `@babel/code-frame` 对原始源码进行回溯与高亮展示，供 MCP Resources 读取。
