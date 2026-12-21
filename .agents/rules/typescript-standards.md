# 🛡️ TypeScript 规范与质量门禁 (TypeScript & Testing Standards)

1. **零 Any 容忍**：
   - 严禁滥用 `any`。遇到复杂未知对象（如 MCP JSON-RPC Payload、Vite 内部私有属性）时，优先使用泛型参数、`unknown` 配合 Type Guard 或 Zod Schema 校验。

2. **绝对禁止暴力忽略错误**：
   - 严禁使用 `@ts-ignore` 或 `@ts-nocheck` 绕过类型检查。
   - 所有类型不匹配必须通过精确的接口声明、类型收窄（Type Narrowing）或类型断言彻底修复。

3. **测试驱动与质量验证**：
   - 修改 `src/mcp/`、`src/sourcemap/` 等核心层逻辑后，必须运行 `npm test`（Vitest）验证测试用例。
   - 保证随时执行 `npm run build` 打包均能无报错产出。
