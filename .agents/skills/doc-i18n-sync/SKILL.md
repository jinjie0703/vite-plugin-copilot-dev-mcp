---
name: doc-i18n-sync
description: Use this skill to synchronize bilingual documentation (README.md and README.en.md) when features, configs, or APIs are added or changed. 当新增功能、修改配置或重构架构后同步中英文双语文档时触发。
---

# Bilingual Documentation Sync Skill (中英双语同步)

本技能用于保障本开源项目的 `README.md`（中文）与 `README.en.md`（英文）保持 100% 结构与内容同步，杜绝中英文档脱节。

## 🎯 触发条件

1. 修改了 `README.md` 或 `README.en.md` 中的任一文件。
2. 新增了 MCP Tools（如 `restart_dev_server`、`clear_vite_cache` 等）、Resources 或插件配置项。
3. 用户明确要求“同步中英文文档”、“更新双语 README”或“翻译文档更新”。

## 📋 执行步骤

### 1. 结构与差异比对
- 分别阅读 `README.md` 与 `README.en.md`；
- 检查以下核心章节是否完全对齐：
  - 🌟 **核心特性 (Key Features)**
  - 📦 **安装指南 (Installation)**
  - 🚀 **快速上手 (Quick Start & Usage)**
  - 🛠️ **MCP Tools & Resources 说明**
  - ⚙️ **配置项列表 (Plugin Options)**

### 2. 专业术语规范对照
在翻译与同步时，必须严格保持术语一致性：
- `探针 / 浏览器监控` -> `Client Probe / Browser Monitor`
- `单例防竞态` -> `Singleton Race Condition Prevention`
- `堆栈反解还原` -> `SourceMap Stack Trace Recovery`
- `模块热更新失效` -> `HMR / Module Invalidation`
- `STDIO 代理` -> `STDIO Proxy Gateway`

### 3. 同步修改与格式校验
- 编辑目标语言的 Markdown 文件，确保代码示例、Badge 徽章和表格排版与源文件完全一致。
- 保证中英双语的示例代码（如 `vite.config.ts`、`mcp_stdio_proxy.mjs` 调用示例）完全一致。

### 4. 汇报变更
向用户列出本次同步的具体章节与主要增量内容。
