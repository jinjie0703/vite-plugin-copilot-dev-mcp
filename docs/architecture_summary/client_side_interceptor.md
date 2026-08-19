# 端侧探针：零入侵网络劫持与异常收集架构解析

在 `vite-plugin-copilot-dev` 插件中，**端侧探针 (Client Monitor Probe)** 负责在开发阶段静默、零副作用地收集前端运行时的各种异常和 API 错误。收集到的信息会被发送到开发服务器，提供给 AI 助手进行诊断。

探针核心由三大拦截器模块构成，均采用 **Monkey Patch (猴子补丁)** 和 **DOM 事件监听** 技术，在保障业务代码“零感知”和“零副作用”的前提下实现静默采集。

---

## 1. 架构拓扑与监控维度

```mermaid
graph TD
    App[前端业务应用] -->|运行时错误| Win[window 监听器]
    App -->|Explicit Logs| Cons[console 拦截器]
    App -->|API 请求| Net[网络拦截器]

    Win -->|error / unhandledrejection| Send[sendError 发送服务]
    Cons -->|error / warn| Send
    Net -->|fetch / XMLHttpRequest| Send

    Send -->|WebSocket / HTTP 上报| Vite[Vite 插件开发服务器]
```

---

## 2. 三大拦截器核心实现与原理解析

### 2.1 全局异常拦截器 (`src/client/interceptors/window.ts`)

利用浏览器的全局事件机制捕获逃逸的异常：

1. **`window.onerror` 监听器**：
   捕获常规的未捕获 JS 同步/异步运行时错误（例如 `TypeError`、`ReferenceError` 等）。通过 `event.error.stack` 获取完整的堆栈调用链，若无 stack，则降级拼装文件名与行列号。
2. **`unhandledrejection` 监听器**：
   专门捕获 Promise 未被 `.catch()` 或 `try-catch` 捕获的异常（即未处理的 Rejection 状态）。拦截器尝试从中解析出错误原因（`reason`）及堆栈。

---

### 2.2 控制台拦截器 (`src/client/interceptors/console.ts`)

为了收集被业务代码主动 `try-catch` 却通过 `console.error` 或 `console.warn` 打印出来的错误，探针对全局 `console` 进行了覆写。

*   **递归调用防护 (Recursion Guard)**：
    由于 `sendError` 本身或其底层的网络请求可能会意外触发 `console.warn`/`error`，如果不做限制，会导致死循环。代码通过布尔锁 `isSending` 对拦截逻辑进行了重入保护。
*   **参数序列化**：
    `console.error` 支持传入多参数（包括对象、字符串等），拦截器通过 `safeStringify` 对非字符串对象进行安全序列化并拼装为整段日志。

---

### 2.3 零入侵网络拦截器 (`src/client/interceptors/network.ts`)

网络监控是探针中最复杂的部分，它必须兼顾 `window.fetch` 和传统的 `XMLHttpRequest` (XHR)。

#### A. Fetch 拦截与 `Response.clone()` 流式克隆机制

Fetch 规范中规定 `Response` 对象的 Body 是一个 **ReadableStream (只读流)**，并且只能被读取一次（如调用 `.json()` 或 `.text()` 之后，流的 `disturbed` 状态会被标记为 `true`）。

如果拦截器为了分析错误直接读取了 `response.text()`，业务代码随后调用 `response.json()` 时就会抛出致命错误：
> `TypeError: Failed to execute 'json' on 'Response': body stream already read`

**解决方案：`Response.clone()` 机制**
探针在检测到 `!response.ok` (HTTP 状态码 >= 400) 时，先通过 `response.clone()` 拷贝一份完全相同的全新 Response 实例，在克隆体上进行流的读取（`resClone.text()`），而将原始的 `response` 完好无损地返回给业务流，实现了真正的**零副作用劫持**。

```typescript
// Fetch 劫持片段核心示意
const originalFetch = window.fetch
window.fetch = async function (...args: any[]) {
  const url = typeof args[0] === 'string' ? args[0] : args[0]?.url
  
  try {
    const response = await originalFetch.apply(this, args)
    
    if (!response.ok) { // 仅劫持异常状态 (4xx/5xx)
      const resClone = response.clone() // 核心：克隆响应流，防止破坏原业务读取
      const bodyText = await resClone.text() // 静默解析错误 Payload
      
      sendError('network-fetch', {
        request: { url, ... },
        response: { status: response.status, body: bodyText }
      })
    }
    return response // 完好返回原 response 
  } catch (err) {
    sendError('network-fetch-fatal', ...) // 物理网络错误/CORS 阻断
    throw err // 必须重新抛出异常，保证业务原有 Catch 逻辑正常运转
  }
}
```

#### B. XMLHttpRequest (XHR) 的多阶段劫持

XHR 的生命周期由状态机管理。为获取完整的请求头、请求体和响应体，探针需要同时重写 `open`、`setRequestHeader` 和 `send` 三个原型链方法：

1.  **`open` 劫持**：捕获请求方法 (Method) 和目标 URL，暂存在当前 XHR 实例的私有属性 `_requestUrl`、`_requestMethod` 上。
2.  **`setRequestHeader` 劫持**：捕获所有业务代码设置的自定义 Request Headers，存入私有属性 `_requestHeaders`。
3.  **`send` 劫持**：
    *   捕获 `body`（请求负载），使用 `parseBody` 进行格式化。
    *   动态监听实例的 `load` (完成)、`error` (失败)、`timeout` (超时) 事件。
    *   在 `load` 回调中，若发现状态码 `>= 400`，则提取 `responseText` 和 `getAllResponseHeaders()` 并进行上报。

---

## 3. 设计亮点与“零副作用”保障

| 维度 | 探针的规避/实现方案 |
| :--- | :--- |
| **流式响应读取冲突** | 通过 **`Response.clone()`** 复制数据流，彻底避免了 `body stream already read` 导致的业务请求中断。 |
| **死循环风险** | 通过逻辑重入锁 **`isSending`** 保护，确保当上报行为触发控制台打印时，不会导致无限递归。 |
| **业务异常流断裂** | 无论 Fetch 还是 XHR 触发的网络错误（如跨域或断网），探针捕获日志后，**必须通过 `throw err` 再次抛出**，保障业务本身的异常处理兜底（如 UI 提示）能够正常工作。 |
| **不同数据类型的安全解析** | 提供 `parseBody` 辅助函数，安全识别 `FormData`、`Blob`、`ArrayBuffer` 等格式，避免因为解析不受支持的响应体类型导致探针内部发生二次报错。 |
