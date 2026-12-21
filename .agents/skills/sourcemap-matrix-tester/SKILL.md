---
name: sourcemap-matrix-tester
description: Use this skill to test and verify SourceMap error stack trace parsing and cross-platform path normalization across Windows and Unix environments. 用于测试和验证跨平台路径与 SourceMap 堆栈解析还原能力。
---

# SourceMap Matrix Tester Skill

本技能专门用于验证 `src/sourcemap/` 模块在跨平台（Windows 反斜杠 `\` vs Linux 斜杠 `/`）及各种前端单文件组件（Vue SFC、React TSX、Svelte）下的错误堆栈还原准确率。

## 🎯 触发条件

1. 修改了 `src/sourcemap/` 目录下的任何代码（如堆栈解析、Babel Code Frame 生成、路径规范化逻辑）。
2. 处理与 Windows 绝对路径（如 `c:\...` 与 `/@fs/c:/...`）相关的 Bug 修复。
3. 用户要求“测试 sourcemap 解析”、“检查跨平台路径还原”或“验证错误堆栈高亮”。

## 📋 执行步骤

### 1. 运行 SourceMap 专属单测
- 执行 resolver 与 stacktrace 相关单元测试：
  ```bash
  npx vitest run tests/resolver.test.ts tests/client-utils.test.ts
  ```

### 2. 跨平台路径边缘用例排查
检查代码中是否存在以下常见跨平台隐患：
- **反斜杠遗漏**：Windows 下 `path.resolve` 产出的 `\` 是否未通过 `normalizePath` 转为 `/`；
- **虚拟前缀剥离**：Vite 内部的 `/@fs/` 和 `/@id/` 前缀是否被完整剥离后再去读取本地文件；
- **Line/Column 偏移量**：检查生成的代码帧（Code Frame）是否与原始行号 1-indexed / 0-indexed 一致。

### 3. 端到端报错模拟验证
在 `playground` 中构造不同类型的错误堆栈（运行时异常、异步 Promise rejection、语法转换错误），检查 MCP Resource `vite://browser/errors` 输出的代码帧是否高亮了正确的代码行。
