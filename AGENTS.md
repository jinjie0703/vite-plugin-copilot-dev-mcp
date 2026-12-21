# 🤖 Agent Guidelines & Project Rules

Welcome to `vite-plugin-copilot-dev-mcp`. This document serves as the persistent rulebook for AI agents working in this repository.

---

## 1. 🗺️ 架构地图与单点真实 (Architecture Baseline)

所有涉及插件生命周期、MCP 服务与浏览器探针的代码变更，必须严格遵循 [.agents/architecture_map.md](.agents/architecture_map.md) 中的设计：

1. **单例防竞态机制**：
   - 在 `src/mcp/context.ts` 中维护全局单例状态。
   - 当 Vite 重启 (`server.restart()`) 时，旧 Server 的 `httpServer.on('close')` 为异步触发。清理上下文时必须进行实例校验：`if (serverToClear && viteContext.server !== serverToClear) return`，防止误杀新重启的 Server 实例。
2. **SSE 传输层稳定性**：
   - 传输层位于 `src/mcp/transport.ts`，随 Vite Dev Server 启动挂载，关闭时清理 session。
   - E2E 测试环境下（`VITE_E2E_TEST=true`）必须 Mock 重启行为，防止 Playwright 与 MCP 之间的 SSE 连接意外中断。
3. **探针层隔离**：
   - 浏览器端错误监听 (`src/client`) 与 Node 端构建错误隔离存储，通过统一格式暴露为 MCP Resources 与 Tools。

---

## 2. 🛡️ 编码规范与类型安全 (TypeScript Standards)

1. **零 Any 容忍**：
   - 严禁滥用 `any`。在处理不确定类型时优先使用泛型、`unknown` 与 Type Guard。
2. **严禁暴力忽略报错**：
   - 绝对禁止使用 `@ts-ignore` 或 `@ts-nocheck` 敷衍类型报错，必须通过正确的类型定义彻底修复。
3. **文档与注释完整性**：
   - 保留所有既有 JSDoc、注释与中英文文档，修改代码逻辑时同步更新对应注释。

---

## 3. 🧪 测试与质量门禁 (Testing & Verification)

1. **测试驱动原则**：
   - 在修改核心数据流（`context.ts`、`transport.ts`、堆栈解析等）时，必须确保有对应单元测试（`tests/*.test.ts`）覆盖。
2. **验证命令**：
   - 单元测试：`npm test` (Vitest)
   - 完整测试（含 E2E）：`npm run test:all`
   - 类型打包构建：`npm run build` (tsup)
   - 代码风格检查：`npm run lint`

---

## 4. 🔄 自愈机制 (Self-Healing Requirement)

- 当构建命令（`npm run build`）或测试命令（`npm test`）输出报错时，智能体必须**自动循环排查并修复**代码，直至通过校验，严禁将未解决的编译错误抛给用户。

---

## 5. 🔒 安全与协作规范 (Git Safety & PR)

1. **严禁主分支直推**：严禁直接在 `main`/`master` 分支提交业务代码。
2. **提交与 PR 确认**：
   - 日常修改代码后保留在工作区等待用户指示。
   - 仅在用户明确发出提交/PR 指令时，触发 [create-standard-pr](.agents/skills/create-standard-pr/SKILL.md) 流程，并经用户确认后执行。
3. **高危操作快照**：
   - 跨 3 个以上核心文件重构或升级核心依赖前，触发 [auto-snapshot](.agents/skills/auto-snapshot/SKILL.md) 进行 Git 提交保护。
