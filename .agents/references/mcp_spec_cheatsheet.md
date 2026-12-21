# 📡 MCP 协议与 SDK (v1.x) 实现速查

本项目基于 `@modelcontextprotocol/sdk` 实现，支持 SSE 传输与 STDIO 代理。

## 1. 协议核心架构

- **SSE Transport (Vite 内部)**：
  - GET `/sse`：建立客户端长连接，返回 `endpoint` URL；
  - POST `/messages?sessionId=xxx`：客户端向服务端发送 JSON-RPC 消息。
- **STDIO Proxy (`mcp_stdio_proxy.mjs`)**：
  - 供 Claude Desktop、Cursor、Antigravity 等 STDIO 客户端通过管道直连 Vite Dev Server 的 SSE 服务。

## 2. Resources 暴露模式

在 `src/mcp/resources.ts` 中注册：
```ts
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: "vite://browser/errors",
        name: "Browser Runtime Errors",
        mimeType: "application/json",
        description: "Latest captured browser uncaught errors with source-mapped stack traces"
      },
      {
        uri: "vite://build/errors",
        name: "Vite Build & Transform Errors",
        mimeType: "application/json",
        description: "Vite compilation and module transformation errors"
      }
    ]
  };
});
```

## 3. Tools 注册与错误处理

在 `src/mcp/tools.ts` 中使用 Zod 校验入参，返回符合规范的 `content` 数组：
```ts
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  
  if (name === "clear_vite_cache") {
    // 执行清理...
    return {
      content: [
        {
          type: "text",
          text: "Successfully cleared Vite cache directory."
        }
      ]
    };
  }
  
  throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
});
```
