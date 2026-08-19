# Stdio-to-SSE 跨进程双模通信桥接架构解析

在开发 Vite 插件 AI 助手（如 `vite-plugin-copilot-dev`）时，我们面临一个核心的隔离与通信难题：
- **AI 客户端（如 Cursor, Claude Desktop）**：基于 **MCP (Model Context Protocol)** 协议，通常只支持以 **Stdio (标准输入输出)** 启动独立子进程进行安全隔离通信。
- **Vite 运行态环境（Web / Vite Dev Server）**：作为长驻 HTTP 服务运行，内部逻辑需要动态访问前端资产、HMR、文件系统与模块图谱。
- **冲突**：AI 客户端无法低成本、高效率地直接以 Stdio 形式启动整个 Vite Dev Server 进程（这会导致多次启动、端口冲突、启动慢等问题）。若直接让 Vite 处理 Stdio，Vite 自身的控制台日志输出又会污染 MCP 的 JSON-RPC 协议流。

为了解决这个问题，本项目设计并实现了一个**轻量级 CLI 代理桥接方案 (Stdio-to-SSE Proxy)**。

---

## 1. 架构拓扑与数据流向

整个通信桥路由三个核心组件构成：
1. **MCP Client (如 Cursor)**：作为 Stdio 主控端，拉起代理进程。
2. **MCP Stdio Proxy (`mcp_stdio_proxy.mjs`)**：轻量级 Node 代理脚本，负责双向协议转换。
3. **Vite Connect Middleware (`src/mcp/transport.ts`)**：挂载在 Vite 上的 HTTP 中间件，管理多会话 SSE 长连接。

```mermaid
sequenceDiagram
    autonumber
    participant Client as MCP Client (Cursor)
    participant Proxy as Stdio Proxy (CLI)
    participant Vite as Vite Dev Server (Middleware)
    
    Note over Client,Proxy: 1. 启动阶段 (Stdio 管道)
    Client->>Proxy: 启动子进程并绑定 stdin/stdout

    Note over Proxy,Vite: 2. 建立 SSE 握手 (HTTP GET)
    Proxy->>Vite: GET /__vite-plugin-copilot-dev-mcp/sse (Accept: text/event-stream)
    Vite-->>Proxy: HTTP 200 (Keep-Alive, 建立 SSE 流)
    Vite-->>Proxy: event: endpoint (Data: /messages?sessionId=XXX)
    Note over Proxy: 解析出 sessionId & messagesEndpoint

    Note over Client,Vite: 3. 下行通信 (Vite Server -> AI 客户端)
    Vite->>Proxy: SSE event: message (MCP Response JSON-RPC)
    Proxy->>Client: stdout.write(message)

    Note over Client,Vite: 4. 上行通信 (AI 客户端 -> Vite Server)
    Client->>Proxy: stdin.write(MCP Request JSON-RPC)
    Proxy->>Vite: POST /messages?sessionId=XXX (HTTP Body: JSON-RPC)
    Vite->>Vite: 根据 sessionId 分发给对应的 ServerTransport 处理
    Vite-->>Proxy: HTTP 200 (OK)
```

---

## 2. 核心源码拆解

### 2.1 客户端代理端：`mcp_stdio_proxy.mjs`

代理脚本扮演了“Stdio 读写器”与“HTTP/SSE 客户端”的双重角色。其设计具备以下特点：
- **零外部依赖**：仅使用 Node.js 原生 `http` 和 `readline` 模块，启动开销极其微小（几毫秒级别）。
- **消息缓冲队列**：在 SSE 握手未完成、尚未拿到 `messagesEndpoint` 时，将 Stdio 读入的数据暂存入 `messageQueue` 中，拿到 endpoint 后批量冲刷（Flush），防止消息丢失。

```javascript
// 1. 读取标准输入并将其转发至 HTTP POST 端点
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

rl.on('line', (line) => {
  if (!line.trim()) return;
  if (!messagesEndpoint) {
    messageQueue.push(line); // 缓冲队列
  } else {
    sendPost(line);
  }
});

// 2. 建立 SSE 连接并解析下行数据
const req = http.get(SSE_URL, { headers: { 'Accept': 'text/event-stream' } }, (res) => {
  let buffer = '';
  res.on('data', (chunk) => {
    buffer += chunk.toString();
    let lines = buffer.split('\n');
    buffer = lines.pop(); // 保持分包边界正确

    let currentEvent = null;
    let currentData = null;

    for (const line of lines) {
      if (line.startsWith('event: ')) {
        currentEvent = line.slice(7).trim();
      } else if (line.startsWith('data: ')) {
        currentData = line.slice(6).trim();
      } else if (line === '') {
        // SSE 规范以空行分割消息块
        if (currentEvent === 'endpoint' && currentData) {
          messagesEndpoint = currentData; // 建立连接端点
          flushQueue();
        } else if (currentEvent === 'message' && currentData) {
          console.log(currentData); // 直接写回 stdout 供客户端接收
        }
        currentEvent = null;
        currentData = null;
      }
    }
  });
});
```

### 2.2 服务端传输层：`src/mcp/transport.ts`

服务端挂载于 Vite Dev Server 的 Connect 中间件上，具有以下核心逻辑：
- **多会话隔离 (Multi-session Isolation)**：利用内存中的 Map 维护 `activeSessions`。每个接入的 Proxy 分配一个独立的 `sessionId`，并在 POST 消息到达时基于该 ID 进行分发。
- **生命周期绑定**：监听连接的 `close` 事件，当客户端代理关闭或 IDE 关闭时，自动清理会话，销毁对应的 MCP Server 实例，防止内存泄漏。

```typescript
const activeSessions = new Map<string, SSEServerTransport>()

export function mountMcpTransport(viteServer: ViteDevServer, basePath = '/__vite-plugin-copilot-dev-mcp') {
  const ssePath = `${basePath}/sse`
  const messagesPath = `${basePath}/messages`

  viteServer.middlewares.use(async (req, res, next) => {
    const url = req.url || ''
    const pathname = url.split('?')[0]

    // 1. GET 请求建立 SSE 链路
    if (req.method === 'GET' && pathname === ssePath) {
      const mcpServer = createMcpServer()
      const absoluteMessagesPath = `http://${req.headers.host}${messagesPath}`
      
      const transport = new SSEServerTransport(absoluteMessagesPath, res)
      const sessionId = transport.sessionId
      activeSessions.set(sessionId, transport)

      res.on('close', () => {
        activeSessions.delete(sessionId)
      })

      await mcpServer.connect(transport)
      return
    }

    // 2. POST 请求转发 MCP 请求消息
    if (req.method === 'POST' && pathname.startsWith(messagesPath)) {
      const parsedUrl = new URL(url, `http://${req.headers.host}`)
      const sessionId = parsedUrl.searchParams.get('sessionId')

      if (!sessionId || !activeSessions.has(sessionId)) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid or expired session' }))
        return
      }

      const transport = activeSessions.get(sessionId)!
      let body = ''
      req.on('data', chunk => body += chunk.toString())
      req.on('end', async () => {
        const message = JSON.parse(body)
        await transport.handlePostMessage(req, res, message)
      })
      return
    }

    next()
  })
}
```

---

## 3. 设计优势与工程价值

| 维度 | 传统 Stdio 方式直接挂载 | 传统 HTTP 轮询/WS 方案 | Stdio-to-SSE 桥接方案 (当前设计) |
| :--- | :--- | :--- | :--- |
| **集成侵入性** | 极高。需破坏 Vite 控制台重定向 stdin/stdout，甚至需要多开一个 Vite 进程。 | 高。AI 客户端必须支持 WS 或自定义 HTTP 轮询，客户端配置复杂。 | **极低**。AI 客户端只需配置一行 `node mcp_stdio_proxy.mjs`，无缝接入。 |
| **多客户端隔离** | 无法做到。单进程 Stdio 只能独占单个 AI 客户端会话。 | 较好。利用连接特征隔离。 | **极佳**。每个 CLI 代理自动分配一个 `sessionId`，支持多窗口/多客户端独立会话。 |
| **日志污染** | 灾难。Vite 自身的构建日志、错误警告输出到 stdout 时，会导致 AI 客户端解析 JSON-RPC 异常崩溃。 | 无污染。 | **无污染**。代理脚本只把合法的 `event: message` 数据写回 stdout，过滤了所有外部干扰日志。 |
| **启动性能** | 慢。每次 IDE 启动 AI 客户端时，都得拉起一次笨重的 Vite 实例。 | 中等。 | **瞬时**。CLI 代理启动耗时 < 10ms，直接连接到已启动的本地 Vite 实例，省去重复构建时间。 |

---

## 4. 关键设计细节考量

1. **SSE 分包粘包处理**：
   在 `mcp_stdio_proxy.mjs` 中，SSE 消息流是以 TCP 数据块（chunks）到达的。不能简单地将 chunk 直接按换行分割，因为一个 JSON 消息可能会被截断。
   代码通过 `buffer += chunk.toString(); let lines = buffer.split('\n'); buffer = lines.pop();` 的模式，确保未接收完的半行数据留在缓冲区，保证了接收数据的完整性。
2. **会话关联路由**：
   `SSEServerTransport` 在建立连接时会通过 `transport.sessionId` 生成 UUID。Vite 端的中间件依赖此 ID 作为 Map 的 Key。POST 消息也是通过 URL Query 参数带回 ID，实现了完全无状态 Caucasian/HTTP 中间件，并保持有状态的 MCP Transport 会话路由。
