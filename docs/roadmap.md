# Vite Copilot Plugin Roadmap & Future Features

本文档记录了 `vite-plugin-copilot-dev` 插件未来计划实现的 MCP (Model Context Protocol) 资源和工具。这些功能旨在将 Vite 开发服务器的内存状态更精细、更高效地暴露给 AI Agent，以提供更强大的开发上下文。

## 1. 按需查询工具 (Targeted Query Tools)
>
> 解决全局 Module Graph 过大导致的 Token 爆炸和 AI 注意力分散问题。

- [ ] **`Tool: resolve_id`**: 测试路径解析。允许 AI 输入如 `@/components/Button` 这样的路径，返回 Vite 解析后的真实绝对路径。彻底消灭 AI 伪造或猜测相对路径导致的导入 Bug。
- [ ] **`Tool: get_dependents`**: 获取“谁引用了我”。输入一个文件路径，返回所有依赖它的上层文件。帮助 AI 在修改底层组件或工具函数时，预先评估影响范围，防止漏改。
- [ ] **`Tool: get_dependencies`**: 获取“我引用了谁”。输入一个文件路径，返回它导入的所有子模块列表。

## 2. 独立的环境变量切片 (Environment Variables Resource)
>
> 将环境变量与庞杂的 `vite-config.ts` 分离，提供更清晰的上下文。

- [ ] **`Resource: vite://env`**: 单独暴露当前模式下所有可用的（暴露给客户端的，即以 `VITE_` 开头的）环境变量名和值。在 AI 编写 API 请求或使用特性开关时，直接提供可靠的变量列表。

## 3. 插件生态概览 (Active Plugins Overview)
>
> 让 AI 瞬间感知当前项目的技术栈风格（如 Vue, React, Tailwind 等）。

- [ ] **`Resource: vite://plugins`**: 提供一个扁平化、清晰的当前激活插件列表（仅包含插件 `name` 和执行顺序 `enforce`）。相比于直接读取复杂的 `vite.config` 对象，这个资源更容易让 AI 解析和理解。

## 4. 性能与瓶颈诊断 (Performance Metrics)
>
> 辅助 AI 分析项目编译卡顿问题。

- [ ] **`Resource/Tool: vite://metrics`**: 记录并暴露各个模块的 `transform` 耗时。AI 可以借此找出拖慢编译速度的“罪魁祸首”（例如某个巨大的依赖被错误地全量转换），并自动提出 `optimizeDeps` 或 `exclude` 的优化建议。

## 5. 客户端 RPC 通信与日志 (Client-to-Agent Messaging)
>
> 打通 AI 与浏览器的双向通信。

- [ ] **`Tool: send_client_event`**: 允许 AI 直接通过 Vite 的 WebSocket 机制向浏览器客户端发送自定义事件（如控制浏览器弹出提示、高亮页面元素等），辅助 Debug 流程。
- [ ] **`Resource/Event: browser_console_logs`**: 拦截客户端控制台中的 `console.warn` 或带特殊标记的 `console.log`，通过 WebSocket 发送回 Vite Server，并作为 MCP 资源暴露给 AI，丰富运行时的诊断上下文。

## 6. CSS Modules 与样式映射 (In-Memory CSS Module Maps)
>
> 将 Vite 内存中的 CSS 编译结果暴露给 AI，用于精准的 UI 代码修改。

- [ ] **`Tool: get_css_module_map`**: 当项目使用 `.module.css` 时，Vite 会在内存中生成类名映射表（例如 `container` -> `_container_1x2y3`）。让 AI 可以查询这个映射表，这样当 AI 修改组件代码时，就能极其精准地引用真实的 CSS 类名，而不是瞎猜。

## 7. 模块真实导出查询 (Resolved Exports Query)
>
> 利用 Vite 内存中已经解析好的模块 AST，辅助精准 Auto-Import。

- [ ] **`Tool: get_module_exports`**: 仅仅通过正则去分析文件很难处理复杂的 `export * from` 嵌套。由于 Vite 在处理模块图时已经解析了 AST，它可以精准地告诉 AI 某个文件到底导出了哪些变量和函数。AI 在修改当前文件想要引入外部依赖时，可以先查一下这个工具，确保引用的名字绝对正确。

## 8. HMR 边界与影响范围分析 (HMR Boundary Simulation)
>
> 在 AI 修改代码前，通过 Vite 的内存状态评估修改风险。

- [ ] **`Tool: simulate_hmr_impact`**: 利用 Vite 的 `server.moduleGraph`，让 AI 询问：“如果我修改了这个文件，会导致局部热更新，还是全页面 Reload？” 这能帮助 AI 在执行大规模重构时，选择更稳妥的修改策略。

## 9. 实时诊断中心 (Real-time Diagnostics Center)
>
> 零延迟捕获类型检查与代码规范报错，为 AI 自我修复提供燃料。

- [ ] **`Resource: vite://diagnostics`**: 拦截 Vite 内部的错误管道，将实时的 TS/ESLint 报错整合为诊断集合暴露给 AI。
  **实现原理与机制：**
  Vite 默认使用 `esbuild` 仅剥离类型而不做类型和规范检查。因此，该功能依赖于项目中的集成方式：
  
  1. **已集成 `vite-plugin-checker` 等插件 (推荐场景)**：
     - **机制**：这些插件会在后台增量运行 `tsc` 和 `eslint`，并在发现错误时通过 Vite 的 WebSocket 发送 `vite:error` 事件（即浏览器中的红色 Error Overlay）。
     - **插件作为**：拦截这些在内存中流转的 WebSocket payload，直接提取精确的行号、列号和错误码（如 `TS2322`）塞给 AI。
     - **价值**：速度远超执行 CLI 命令。AI 可以瞬间拿到局部的报错上下文，并在用户甚至还没发觉报错时，立刻原地完成代码自愈 (Self-Healing)。
  
  2. **未集成检查插件 (终端跑 `tsc --watch`)**：
     - **机制**：Vite 内存中完全没有这些报错信息。
     - **插件作为**：无法通过内存提供数据。AI 将回退到调用常规 CLI 工具（如 `eslint .`）获取全局报错。