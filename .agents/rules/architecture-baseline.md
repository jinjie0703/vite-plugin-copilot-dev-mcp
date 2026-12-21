# 🗺️ 核心架构与并发防护规则 (Architecture Baseline)

所有涉及插件生命周期、MCP 服务与浏览器探针的代码变更，必须遵循以下不可动摇的底线：

1. **单例与异步关闭防竞态**：
   - 运行时全局状态维护在 `src/mcp/context.ts` 中。
   - 当 Vite Dev Server 重启（`server.restart()`）时，旧 Server 触发的 `httpServer.on('close')` 为异步事件。在上下文清理逻辑中，必须强制校验实例指针：
     ```ts
     if (serverToClear && viteContext.server !== serverToClear) return;
     ```
   - 严禁盲目调用 `viteContext.clear()` 误杀新创建的 Vite 实例。

2. **E2E 环境 SSE 保护**：
   - E2E 自动化测试（`VITE_E2E_TEST=true`）下，插件内部的 `restart()` 动作必须被 Mock 处理，严防 Dev Server 物理重启掐断 Playwright 与 MCP 之间的 SSE 连接。

3. **探针与服务端隔离**：
   - 浏览器端探针代码（`src/client/`）通过虚拟模块 `virtual:copilot-dev-client` 注入。
   - 探针上报的错误通过统一的结构暂存在 Context 单例中，分别供 MCP Resources 与 Tools 查询。
