# 健壮性优化：错误去重缓存与僵尸连接清理架构解析

作为一个底层的开发工具网关，`vite-plugin-copilot-dev` 需要面对不稳定的开发期浏览器环境以及 Vite 的频繁热重启。如果缺乏健壮性设计，网关极易导致：
1.  **AI 接口拥堵/额度耗尽**：浏览器死循环报错在微秒级内重复上报，撑爆消息通道和 AI 诊断上下文。
2.  **内存泄露与端口占用**：Vite 在热重启（例如修改配置文件）时，如果老服务器上的 SSE (Server-Sent Events) 连接未被完全断开释放，会导致 socket 残留，触发 `EADDRINUSE`（端口占用）错误并阻止新服务启动。

为此，插件设计并实现了**错误去重缓存**与**生命周期注销清理**双重健壮性屏障。

---

## 1. 健壮性屏障双轨设计

```mermaid
graph TD
    subgraph 流量治理 (浏览器报错去重)
        Error[浏览器触发报错] --> Hash[1. 序列化并计算 MD5 唯一指纹]
        Hash --> CacheCheck{2. 命中 120s TTL 缓存?}
        CacheCheck -->|Yes| Drop[3. 静默丢弃]
        CacheCheck -->|No| Report[4. 写入缓存并上报 MCP]
    end

    subgraph 生命周期治理 (Vite 退出清理)
        ViteClose[Vite Dev Server 触发 Close] --> Hook[1. 触发 httpServer close 监听器]
        Hook --> CloseSessions[2. 遍历 activeSessions Map 并逐个调用 transport.close]
        CloseSessions --> ClearRefs[3. 释放共享上下文 Server 引用]
        ClearRefs --> Terminate[4. 彻底释放物理 Socket, 干净归还端口]
    end
```

---

## 2. 核心模块设计与源码分析

### 2.1 基于 MD5 指纹与 TTL 缓存的报错去重机制

在 `src/server/handlers/browser-error-handler.ts` 中，为防止重复报错污染 AI 视野，采用了基于内存 Map 的缓存去重设计：

1.  **指纹生成 (Fingerprinting)**：
    将错误的 `type`、`payload`、`msg` 和 `stack` 强绑定为一个唯一字符串，并通过 MD5 算法转换为 32 位哈希值作为缓存 Key。这确保了只要是“同一个报错现场”，指纹就会保持完全一致。
2.  **生存时间限制 (TTL)**：
    系统通过 `cacheExpirySeconds` (默认 120 秒) 设置缓存淘汰时间。如果在 120 秒内收到相同指纹的报错，则直接拦截并退出。

```typescript
// 生成唯一指纹
const errorStringContext = `${type}:${JSON.stringify(payload)}:${msg}:${stack}`
const hash = createHash('md5').update(errorStringContext).digest('hex')

const now = Date.now()
const cached = errorCache.get(hash)

// 判定缓存有效期
if (cached && now - cached.timestamp < cacheExpirySeconds) {
  return // 命中缓存，直接拦截
}

// 首次捕获，进行上报并更新缓存
pushBrowserError({ type, message: msg, payload: JSON.stringify(payload), stack, codeContext })
errorCache.set(hash, { hash, result: 'cached', timestamp: now })
```

*注：在构建期日志收集 (`src/index.ts`) 中，也采用了类似的防抖去重设计，通过 `collectedIssues` 列表判定已存在的消息并做 `count++` 计数，而不再重复向 MCP 推送冗余日志。*

---

### 2.2 僵尸连接注销与端口防占机制

Vite 的开发服务器支持动态热重启。如果之前的 SSE 客户端代理（如 `mcp_stdio_proxy.mjs`）保持着与旧开发服务器的 HTTP 长连接，旧的 HTTP 服务监听器（`http.Server`）就无法真正关闭并释放端口，同时由于 `activeSessions` 对底层 HTTP 响应对象 (`res`) 的强引用，还会造成严重的 Node 内存泄露。

为了解决这一隐患，插件在初始化时对 Vite 的 `configureServer` 周期进行了全局垃圾回收管理：

1.  **宿主生命周期监听**：
    在 `configureServer` 内部，监听 `server.httpServer` 的 `'close'` 事件。当 Vite 卸载或重启服务器时，该钩子会被同步调用。
2.  **SSE 强注销**：
    调用 `closeMcpTransport`，遍历全局 SSE 传输通道会话表 (`activeSessions`)，逐一调用 `transport.close()`，物理切断底层挂起的 HTTP Socket 响应流。
3.  **消除强引用**：
    从 `activeSessions` 中安全 `delete` 已关闭的 sessionId，并执行 `clearServer()` 重置共享引用，释放全部闭包引用，使垃圾回收器（GC）能顺利回收该会话的所有内存。

```typescript
// 1. src/index.ts
server.httpServer?.on('close', () => {
  if (enableMcp) {
    closeMcpTransport(); // 清理活跃的 SSE 会话
    clearServer();      // 释放全局 Server 引用指针
  }
});

// 2. src/mcp/transport.ts
export function closeMcpTransport() {
  for (const [sessionId, transport] of activeSessions) {
    try {
      transport.close() // 关闭连接，切断 socket
    } catch {
      // 捕获异常，防止影响后续清理
    }
    activeSessions.delete(sessionId) // 从 Map 中移除，释放内存引用
  }
  console.log('[Copilot-Dev] MCP: All SSE sessions closed.')
}
```

---

## 3. 健壮性设计收益评估

1.  **极高容错性**：浏览器端由于异步微任务死循环抛错时，探针依然能以零成本（O(1) 内存查询）静默丢弃多余日志，避免了海量数据对开发服务通道的冲刷。
2.  **热重启零阻塞**：确保在任何手动或自动重启开发服务器时，所有的长连接都会在毫秒级内被安全断开，新服务可以立即接管老端口，彻底告别了前端开发中高频出现的 `EADDRINUSE: port 5173 already in use` 痛点。
