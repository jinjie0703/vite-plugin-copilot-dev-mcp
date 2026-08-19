# vite-plugin-copilot-dev 架构解析与文档汇总

本文档库汇总了我们在对话中，针对 `vite-plugin-copilot-dev` 插件进行的深度架构拆解与原理分析。它详细揭示了这一前端 AI 辅助开发中间件在**跨进程通信**、**端侧无感监控**、**混淆代码逆向**及**构建引擎反向控制**上的核心设计。

## 文档目录

### 1. 网关架构
- **文档：** [Stdio-to-SSE 跨进程双模通信桥接](./stdio_to_sse_bridge.md)
- **内容摘要：** 解析了如何通过 Node 代理脚本将 MCP 的 Stdio (标准输入输出) 转换为 HTTP SSE 流，从而在无侵入地接入 AI 客户端的同时，解决 Vite 自身控制台日志污染并实现了多客户端会话隔离。

### 2. 端侧探针
- **文档：** [零入侵网络劫持与异常收集架构解析](./client_side_interceptor.md)
- **内容摘要：** 解析了客户端拦截脚本。重点讲解了如何通过 `Response.clone()` 流式克隆完美解决 `window.fetch` 拦截时的流截断问题，以及对于 `XMLHttpRequest` 的多阶段（open/send）原型链劫持。

### 3. 诊断引擎
- **文档：** [混淆栈逆向解析与源码 Codeframe 切片架构解析](./sourcemap_codeframe_resolver.md)
- **内容摘要：** 解析了如何利用 `stacktrace-parser` 和 Vite 运行时的 `ModuleGraph`，使用 `source-map` 消费者将已混淆的前端报错堆栈逆向还原为精准的物理源码路径及行列坐标，并利用 `@babel/code-frame` 截取第一现场。

### 4. 反向控制
- **文档：** [构建控制权的原子化暴露与 HMR 级失效架构解析](./reverse_control_hmr.md)
- **内容摘要：** 解析了 MCP Tools 的底层能力，包括通过 Vite `invalidateModule` 和 WebSocket 精确触发热更新 (HMR)，以及依赖缓存（`.vite`）的物理清除与开发服务器的平滑冷启动。

### 5. 健壮性优化
- **文档：** [错误去重缓存与僵尸连接清理架构解析](./robustness_optimization.md)
- **内容摘要：** 阐述了插件的容错机制。包括使用 MD5 指纹和 120s TTL 缓存防止浏览器死循环报错冲垮 AI 会话；以及如何通过劫持 `httpServer` 的 `close` 事件物理切断所有残留的 SSE 套接字连接，根治端口占用。

### 6. 技术概念补充
- **文档：** [概念解析：猴子补丁 (Monkey Patching) 与 DOM 事件监听](./monkey_patch_dom_listening.md)
- **内容摘要：** 补充介绍了探针技术底座的理论知识，对比了猴子补丁主动劫持机制和 DOM 事件监听的被动兜底机制的黄金结合。
