# 反向控制：构建控制权的原子化暴露与 HMR 级失效架构解析

传统的 AI 辅助编程工具通常局限于“读写文件”的单向操作，无法主动对正在运行中的构建系统施加控制，也无法解决开发阶段常见的**模块缓存过时、构建流卡死、依赖预构建缓存失效**等常见调试难题。

`vite-plugin-copilot-dev` 通过 **MCP (Model Context Protocol) Tools** 将 Vite Dev Server 的底层构建控制权以原子化工具的形式安全暴露给 AI。这让大模型在修改完修复代码后，可以通过触发细粒度热更新（HMR）、清除底层依赖预构建缓存或安全重启开发服务器，实现无人值守的闭环验证。

---

## 1. 架构拓扑与原子控制流

```mermaid
sequenceDiagram
    autonumber
    participant AI as AI Engine (Cursor/MCP Client)
    participant Tool as MCP Tools (Invalidate / Clear / Restart)
    participant Vite as Vite Dev Server
    participant Graph as Vite ModuleGraph
    participant WS as WebSocket Channel
    participant Browser as Browser Client

    Note over AI,Browser: 场景：AI 写入代码修复，强制刷新具体文件

    AI->>Tool: 调用 invalidate_module(filePath)
    Tool->>Vite: 获取 Vite Dev Server 实例
    Tool->>Graph: 检索模块节点 (getModuleById / getModuleByUrl)
    Graph-->>Tool: 返回 ModuleNode 实例
    Tool->>Graph: invalidateModule(moduleNode) (失效缓存与其依赖项)
    
    alt 模块可自接收热更新 (isSelfAccepting)
        Tool->>WS: 发送 js-update (仅刷新该模块)
        WS-->>Browser: 执行 HMR 增量加载更新
    else 模块不可自接收热更新
        Tool->>WS: 发送 full-reload (整页刷新)
        WS-->>Browser: 浏览器触发 Location.reload()
    end
    
    Tool-->>AI: 返回执行成功状态
```

---

## 2. 三大核心反向控制工具解析

### 2.1 模块热失效与定向 HMR (`src/mcp/tools/invalidate-module.ts`)

在开发大型应用时，如果每次改动都刷新整页，会丢失当前的表单输入状态、弹窗开启状态等宝贵的浏览器 Runtime State。Vite 本身基于 HMR 提供快速热更新，但在某些注入逻辑、副作用模块或热重载边界被打破时，模块可能会进入僵死状态。

该工具允许 AI 指定具体的文件路径：
1.  **ModuleGraph 检索**：
    从 `server.moduleGraph` 中通过 `getModuleById` (以物理路径检索) 或 `getModuleByUrl` (以虚拟/相对 URL 检索) 获取模块信息。
2.  **模块失效 (Invalidation)**：
    调用 `viteServer.moduleGraph.invalidateModule(moduleNode)`。该方法会递归清空该模块及其关联依赖的 `transformResult` 编译缓存，使其在下一次请求时强制重新被 Loader 编译。
3.  **精确 HMR 触达**：
    如果模块支持 HMR (`isSelfAccepting` 为真)，则避免全局刷新，通过 WS 下发 `js-update` 更新包：
    ```typescript
    viteServer.ws.send({
      type: 'update',
      updates: [{
        type: 'js-update',
        path: moduleNode.url,
        acceptedPath: moduleNode.url,
        timestamp: Date.now()
      }]
    })
    ```
    否则降级发送 `full-reload`。

---

### 2.2 缓存清除与依赖重构 (`src/mcp/tools/clear-cache.ts`)

Vite 使用 Esbuild 对 `node_modules` 里的第三方库进行 **Pre-bundling (预构建)** 并默认缓存到 `node_modules/.vite` 中。
当开发者更改了 `package.json` 中的依赖版本、手动编辑了依赖库调试、或者切换了包含不同库的分支时，经常会出现**旧依赖缓存造成的死锁或报错**。

该工具支持 AI 物理清理依赖预编译缓存：
1.  **路径定位**：
    动态获取 `viteServer.config.cacheDir`，若无配置则自动退化到物理磁盘上的默认缓存路径 `path.resolve(root, 'node_modules/.vite')`。
2.  **物理删除**：
    调用 Node.js 的原子同步删除函数 `fs.rmSync(cacheDir, { recursive: true, force: true })` 强制移除目录。
3.  **安全冷启动**：
    由于缓存被删除，服务器在原有状态下运行会导致请求 404。因此删除完毕后必须立刻调用 `viteServer.restart()` 重启开发服务器，强制触发 Esbuild 重新扫描并预构建当前所有的三方依赖。

---

### 2.3 开发服务器安全重启 (`src/mcp/tools/restart-server.ts`)

在某些系统级配置文件（如 `vite.config.ts`、环境变量 `.env`）修改后，或者因为第三方插件导致编译队列拥堵死锁时，需要对开发服务器进行重新初始化。

*   **轻量级重启**：
    调用 `viteServer.restart()`。相较于“杀死原进程并开新终端重新 `npm run dev`”，Vite 自带的 `.restart()` 是在当前 Node 进程内重新生成一套全新的服务器实例与中间件上下文。
*   **连接平滑接管**：
    它不会改变当前的本地端口号（如果配置了固定端口的话），而是会关闭老服务器底层的 `http.Server` 连接监听器并安全退出已打开的套接字，然后重新挂载监听，保持对本地网络环境的干净归还。

---

## 3. 设计亮点与安全思考

1.  **线程与进程安全**：
    全部反向控制工具均工作在 Vite 原生的 Node 进程运行时中，所有的修改操作都是原子化的 API 调用（如 `invalidateModule`），相比于强行通过 CLI 运行 shell 命令重启进程，具有更高的稳定性和跨平台兼容性，完全避免了多余子进程僵尸化和端口占用的隐患。
2.  **无人值守开发闭环**：
    通过上述工具，AI 插件能够执行以下自动化调试工作流：
    $$\text{捕获报错} \rightarrow \text{源码还原} \rightarrow \text{编写修复代码} \rightarrow \text{无效化缓存/发送 HMR 更新} \rightarrow \text{确认报错消失}$$
    真正将传统的半自动开发模式提升为了具备感知与控制能力的闭环开发。
