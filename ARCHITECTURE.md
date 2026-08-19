# Vite-Plugin-Copilot-Dev 架构设计

## 🎯 核心定位 (The Goal)

本项目是一个连接 Vite/浏览器运行时 与 AI IDE (如 Cursor, Cline, Antigravity) 的 **双向智能网关 (Bridge)**。
旨在将原本对 AI 隐藏的**浏览器运行时环境**和 **Vite 构建内部状态** 暴露给 AI，从而实现自动化的智能诊断与反向控制。

## 🏛️ 模块划分 (Architecture)

项目严格解耦为 4 个核心模块。各自职责分明，互不越界：

### 1. 浏览器探针 (Browser Probe)

- **位置**: `src/client/` (核心: `monitor.ts`, `interceptors/`)
- **运行环境**: 浏览器客户端
- **职责**:
  - 拦截 `window.onerror`, `console.error/warn`, `unhandledrejection`。
  - 劫持 `fetch` / `XMLHttpRequest` 捕获网络失败，并进行敏感字段自动脱敏（Header / Body 掩码）。
  - 纯粹进行端侧错误收集，通过 WebSocket (`copilot:browser-error`) 向服务端上报原始日志。

### 2. 服务端数据处理 (Server Handlers)

- **位置**: `src/server/handlers/` (核心: `browser-error-handler.ts`, `build-error-interceptor.ts`, `source-map-resolver.ts`, `state-file-manager.ts`)
- **运行环境**: Node.js (Vite Dev Server 钩子中)
- **职责**:
  - 接收客户端传来的报错，利用 Vite ModuleGraph / SourceMap 将打包后的乱码堆栈映射回**真实的本地源码行**与 Code Frame。
  - 拦截 Vite 本身的 `server.ws.send`，主动捕获 HMR (热更新) 错误和语法编译报错。
  - 降噪、去重后，将结构化数据写入全局数据中心 (`Context`)。
  - 维护 `.vite-copilot.json` 状态文件，支撑免配置 Stdio 代理发现。

### 3. 全局数据中心 (State Context)

- **位置**: `src/mcp/context.ts`
- **运行环境**: Node.js 内存
- **职责**:
  - 作为唯一的 State 容器，保存当前的 `server` 实例，以及最新的 `BrowserErrors` 和 `BuildErrors` 队列。
  - 它是一道防火墙，**解耦了写入端（Vite 生命周期）和 读取端（MCP 请求）**。

### 4. MCP 网关 (AI Gateway)

- **位置**: `src/mcp/` (子目录: `resources/`, `tools/`, `prompts/`, `transport.ts`)
- **运行环境**: Node.js (作为 MCP Server)
- **职责**:
  - **Resources**: 将 `Context` 中的错误数据、状态、配置与转换代码格式化暴露给 AI 读取（如 `vite://status`, `vite://errors/*`）。
  - **Tools**: 把对 Vite `server` 实例的操作包装成 AI 可调用的工具（如 `clear_vite_cache`, `restart_dev_server`, `invalidate_module`）。
  - **Prompts**: 提供开箱即用的自动化诊断 Prompt 模版。

### 5. Stdio 代理网关 (Stdio Proxy Bridge)

- **位置**: `src/proxy/` (核心: `sse-parser.ts`, `state-detector.ts`, `fallback-handler.ts`, `proxy-controller.ts`)
- **运行环境**: Node.js CLI (独立进程，由 IDE 启动)
- **职责**:
  - 自动发现工作区中运行的 Vite Dev Server 状态文件并建立持久 SSE 连接。
  - 在 Vite 尚未启动时提供 Standby Fallback 模拟响应，防止 IDE 连接报红。
  - 标准化解析 SSE 协议流，透明双向桥接 IDE 的 Stdio 标准输入输出与 Vite 的 MCP SSE/POST 通道。

---


## 🔄 数据流向图 (Data Flow)

```mermaid
sequenceDiagram
    participant Browser as 网页探针 (monitor.ts)
    participant Server as 服务端处理器 (src/server/)
    participant Context as 数据中心 (context.ts)
    participant MCP as MCP 网关 (server.ts)
    participant AI as AI IDE

    Note over Browser, Context: 【单向写入链路】
    Browser->>Server: WebSocket 发送运行时报错
    Server->>Server: 拦截 Vite 编译/HMR 错误
    Server->>Server: 解析 SourceMap 定位源码及 Code Frame
    Server->>Context: pushBrowserError / pushBuildIssue

    Note over Context, AI: 【按需读取与控制链路】
    AI->>MCP: Call Resource: `vite://status` / `vite://errors/*`
    MCP->>Context: 获取最新状态与错误列表
    Context-->>MCP: 返回数据
    MCP-->>AI: 返回带源码上下文的 Markdown 日志
    AI->>MCP: Call Tool: `clear_vite_cache` / `invalidate_module`
    MCP->>Server: 触发 Vite 缓存清理或模块重载
```

## 🛡️ 架构维护原则

1. **入口极简**: `src/index.ts` 永远只做生命周期钩子的路由和胶水层，不可在此处编写大段逻辑。
2. **环境隔离**: `src/client/` 里的代码严禁出现 `fs`, `path` 等 Node API；`src/mcp/` 和 `src/server/` 中的逻辑绝对不可被打包到浏览器中。
3. **单向依赖**: `src/server/` 可以依赖 `context`，`src/mcp/` 也可以依赖 `context`，但 `mcp` 不应直接耦合具体业务 handler。一切状态流转通过 `context.ts` 完成。
