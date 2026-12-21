# ✅ Vite-Plugin-Copilot-Dev-MCP PR Review Checklist

在提交代码、合并 PR 或发布前，必须逐项核对以下项目专属关键底线：

---

### 1. 🏗️ 架构与生命周期 (Architecture & Lifecycle)
- [ ] **单例指针防竞态**：在 `context.ts` 或 Server 重启清理处，是否包含 `if (serverToClear && viteContext.server !== serverToClear) return;` 保护逻辑？
- [ ] **E2E 模式保护**：所有涉及 `server.restart()` 的代码，在 `VITE_E2E_TEST=true` 时是否均已进行安全 Mock？
- [ ] **中间件生命周期**：挂载在 `configureServer` 上的 SSE 路由在 Server 关闭时是否彻底清理了 session 队列？

---

### 2. 🪶 探针性能与轻量化 (Client Probe Lightweight)
- [ ] **零重型依赖**：`src/client/` 探针脚本是否保持原生纯 JavaScript 实现，未引入过大第三方依赖？
- [ ] **错误上报防雪崩**：探针上报是否具备基本的去重与节流机制，防止前端死循环报错导致请求风暴？

---

### 3. 📦 打包与模块导出 (Exports & Types)
- [ ] **Exports 映射**：`package.json` 中的 `.` 和 `./proxy` 导出是否与 `dist/` 产物一致？
- [ ] **CLI 二进制**：`mcp_stdio_proxy.mjs` 是否具有正确的 `#!/usr/bin/env node` 声明与可执行权限？
- [ ] **类型声明**：运行 `npm run build` 是否生成了完整的 `dist/index.d.ts` 和 `dist/proxy.d.ts`？

---

### 4. 🌐 双语文档与测试 (Docs & Testing)
- [ ] **文档同步**：若有新特性或配置项，`README.md` 与 `README.en.md` 是否已完全对齐？
- [ ] **全量绿灯**：`npm run lint` && `npm test` && `npm run build` 全部通过（0 Errors / 0 Warnings）？
