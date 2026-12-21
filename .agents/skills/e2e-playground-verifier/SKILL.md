---
name: e2e-playground-verifier
description: Use this skill to run and debug end-to-end (E2E) probe and MCP integration tests in the playground environment. 当需要执行或调试 Playground E2E 探针与端到端自动化测试时触发。
---

# E2E Playground Verifier Skill

本技能指导智能体在 `playground/` 目录下运行并验证浏览器探针、Vite 插件与 MCP 通信的端到端（E2E）闭环。

## 🎯 触发条件

1. 修改了浏览器探针代码（`src/client/*`）。
2. 修改了 SSE 传输层或 MCP 端点路由（`src/mcp/transport.ts`、`src/index.ts`）。
3. 用户要求“运行 E2E 测试”、“验证端到端功能”或“检查 playground 运行情况”。

## 📋 执行步骤

### 1. 预检查与构建
- 在运行 E2E 之前，先在根目录运行打包，确保 `dist/` 产物最新：
  ```bash
  npm run build
  ```

### 2. 注入环境变量与执行 E2E 测试
- 在 E2E 测试环境下，必须保证 `VITE_E2E_TEST=true`，让 Dev Server 重启行为被安全 Mock：
  ```bash
  npm --prefix playground test:e2e
  ```
  或者运行全量测试套件：
  ```bash
  npm run test:all
  ```

### 3. 测试失败自愈排查清单
如果 E2E 测试失败，按以下顺序排查：
- **SSE 连接超时**：检查 `src/mcp/transport.ts` 中的 session 注册与心跳逻辑；
- **探针未捕获错误**：检查 `src/client/index.ts` 中的 `console.error` 重写与 `virtual:copilot-dev-client` 虚拟模块注入；
- **端口冲突**：确保 Playground 测试启动时使用的端口未被占用。

### 4. 汇报结果
向用户清晰说明 E2E 测试的覆盖情况（探针上报 -> Vite 上下文 -> MCP 消费）以及各测试用例的通过状态。
