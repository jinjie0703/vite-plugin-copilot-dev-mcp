---
name: npm-release-guard
description: Use this skill to verify package exports, type declarations, CLI binaries, and run pre-publish checks before releasing to NPM. 在发布新版本到 NPM 或执行发版前产物完整性检查时触发。
---

# NPM Release Guard Skill

本技能用于在发布开源包前，严格校验构建产物、TypeScript 类型声明、子路径导出（`exports`）及 CLI 二进制的可执行性，防止发布损坏的破损版本。

## 🎯 触发条件

1. 用户要求“发布新版本”、“检查发版产物”、“打包验证”、“准备发布 NPM”。
2. 在打 Git Release Tag 前做最终门禁检查。

## 📋 执行步骤

### 1. 完整构建与质量门禁
- 依次运行代码风格检查、单元测试与打包构建：
  ```bash
  npm run prepublishOnly
  ```
  *(注：该脚本会自动串联运行 `npm run lint` && `vitest run` && `npm run build`)*

### 2. 产物与导出清单核查 (Exports Integrity)
核对 `dist/` 目录下是否生成了所有对应文件：
- `dist/index.js` & `dist/index.d.ts` (主插件入口)
- `dist/proxy.js` & `dist/proxy.d.ts` (`./proxy` 子路径导出)
- `mcp_stdio_proxy.mjs` (CLI 二进制与 STDIO 代理)
- `src/client/` (探针源码与运行时)

### 3. NPM 包打包模拟校验 (Dry Run)
- 运行 NPM 打包演练，检查打包体积与包含的文件列表：
  ```bash
  npm pack --dry-run
  ```
- 确认 `.npmignore` / `package.json` 的 `files` 字段没有漏打包关键文件，也没有将测试文件或敏感缓存打包进去。

### 4. 版本号与 Changelog 确认
- 检查 `package.json` 中的 `version` 是否遵循语义化版本（SemVer）；
- 检查 `CHANGELOG.md` 中是否记录了本次版本更新的特性与修复。

### 5. 提示用户授权发布
- 向用户展示验证清单，在用户最终确认后，由用户或在获得授权后执行正式发布命令：
  ```bash
  npm publish --access public
  ```
