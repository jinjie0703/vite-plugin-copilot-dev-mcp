# 诊断引擎：混淆栈逆向解析与源码 Codeframe 切片架构解析

在现代化前端工程中，浏览器执行的代码通常是经过 Vite/Esbuild 编译、混淆、压缩后的产物。当浏览器端发生运行时异常时，抛出的错误堆栈（Error Stack）通常对应编译后的临时文件（如带 `?t=xxx` 时间戳的虚拟模块），包含不正确的行列号，AI 无法直接基于这些“混淆栈”准确还原真实的源码上下文。

`vite-plugin-copilot-dev` 的**诊断引擎 (Diagnosis Engine)** 构建了一条完整的逆向解析与上下文切片流水线，将浏览器上报的原始混淆堆栈一步还原为高保真的物理源码及其报错现场切片。

---

## 1. 诊断引擎处理流水线

当浏览器端发生报错后，数据流转与逆向还原步骤如下：

```mermaid
flowchart TD
    Browser[1. 浏览器发生报错] -->|WS: copilot:browser-error| WSServer[2. Vite Dev Server 接收事件]
    WSServer --> StackParser[3. stacktrace-parser 提取堆栈帧]
    StackParser --> FilterNodeModules{4. 过滤 node_modules 帧?}
    FilterNodeModules -->|是| NodeModuleFrame[使用首帧兜底]
    FilterNodeModules -->|否| SourceFrame[提取用户业务源码帧]
    
    SourceFrame --> ModuleGraph[5. 检索 Vite ModuleGraph 缓存]
    ModuleGraph --> GetMap{6. 提取 transformResult.map?}
    
    GetMap -->|有 Map| SourceMapConsumer[7. source-map 逆向消费还原]
    GetMap -->|无 Map| NativeFallback[退化回编译后行列号]
    
    SourceMapConsumer --> GetCoords[8. 计算出原始文件绝对路径及真实行列号]
    NativeFallback --> GetCoords
    
    GetCoords --> ReadDisk[9. fs 读取磁盘源文件]
    ReadDisk --> BabelCodeFrame[10. @babel/code-frame 截取错误现场前后 5 行]
    BabelCodeFrame --> PushMCP[11. 注入 MCP 诊断上下文]
```

---

## 2. 关键核心模块技术拆解

### 2.1 堆栈帧提取与过滤 (`src/server/handlers/source-map-resolver.ts`)

当接收到浏览器回传的 `stack` 字符串后，诊断引擎使用 `stacktrace-parser` 将其解析为结构化的 `frames` 数组。
为了定位真实出错的业务文件，引擎会自动过滤掉 `node_modules` 以及浏览器内部的底层堆栈，定位到首个属于业务代码的帧：

```typescript
const frames = parse(stack)
// 寻找第一个不包含 node_modules 的用户源文件帧
const frame = frames.find(f => f.file && !f.file.includes('node_modules')) || frames[0]
```

---

### 2.2 借助 Vite `ModuleGraph` 检索内存 Sourcemap

在开发阶段，Vite 编译每一个模块（Vue 单文件组件、TSX、JSX 等）后，都会在内存中缓存其转换结果 `TransformResult`，其中包含了该模块的 `map` (Sourcemap) 结构。

诊断引擎将解析出的浏览器运行时 URL（如 `http://localhost:5173/src/components/Button.tsx?t=17180000`）进行协议与 Query 清洗，拿到相对路径后，从 Vite 的 `ModuleGraph` 检索对应的模块节点（`moduleNode`）：

```typescript
const moduleNode = await server.moduleGraph.getModuleByUrl(rawUrl) 
                || await server.moduleGraph.getModuleByUrl(cleanUrl)
```

---

### 2.3 `source-map` 消费者逆向解析原位置

如果 `moduleNode.transformResult?.map` 存在，引擎会**动态导入** `source-map` 的 `SourceMapConsumer` 对象进行坐标逆向还原：

*   **输入**：编译后的行号 `lineNumber` 与列号 `column`。
*   **消费**：调用 `consumer.originalPositionFor({ line, column })`。
*   **输出**：还原后的原文件路径 (`originalPosition.source`) 与原文件行号 (`originalPosition.line`)。
*   **内存清理**：调用 `consumer.destroy()` 销毁消费者实例，防止 C++ 绑定层底层的 WebAssembly 内存泄漏。

```typescript
if (moduleNode?.transformResult?.map) {
  const { SourceMapConsumer } = await import('source-map')
  const consumer = await new SourceMapConsumer(moduleNode.transformResult.map as any)
  
  const originalPosition = consumer.originalPositionFor({
    line: targetLine,
    column: targetCol,
  })

  if (originalPosition.line != null) {
    targetLine = originalPosition.line // 还原真实行号
    if (originalPosition.source && originalPosition.source !== 'null') {
      // 还原真实文件的物理绝对路径
      const resolvedSourcePath = path.resolve(root, originalPosition.source.replace(/^webpack:\/\/\//, '').replace(/^[\\/]/, ''))
      if (fs.existsSync(resolvedSourcePath)) {
        absPath = resolvedSourcePath
      }
    }
  }
  consumer.destroy() // 必须手动销毁
}
```

---

### 2.4 基于 `@babel/code-frame` 的源码现场切片

还原出真实的物理文件路径与行列号后，为了让 AI 拥有高保真的“第一现场”视野，引擎会使用 `@babel/code-frame` 渲染出排版格式化的代码片段：

*   **定位点标记**：传入 `start: { line: targetLine, column: targetCol }`，Babel 会在指定行下方用 `>` 或 `^` 符号高亮出错的具体字符。
*   **窗口截取**：通过配置 `linesAbove: 5` 与 `linesBelow: 5`，自动截取报错行上 5 行、下 5 行的代码范围。这样既给 AI 暴露了充足的上下文，又不会因为发送整个源文件导致上下文体积过大（Token 浪费）。

```typescript
const fileContent = fs.readFileSync(absPath, 'utf8')
const codeFrame = codeFrameColumns(fileContent, {
  start: { line: targetLine, column: targetCol }
}, {
  highlightCode: false, // 纯文本模式
  linesAbove: 5,
  linesBelow: 5
})

codeContext = `File: ${absPath}:${targetLine}\n\n${codeFrame}`
```

---

### 2.5 报错哈希去重与去抖缓存 (`src/server/handlers/browser-error-handler.ts`)

为了防止前端因为死循环报错（如在 React 渲染环中、或者 `requestAnimationFrame` 中报错）频繁发送 WebSocket 请求导致 Vite 消息拥堵并撑爆 AI 的诊断上下文，引擎设计了缓存去重机制：

1.  **MD5 哈希计算**：将 `type`、`payload`、`msg` 和 `stack` 拼接计算 MD5 值，生成全局唯一的错误指纹。
2.  **有效期过滤**：在内存中使用 `errorCache` (Map) 进行比对。若相同错误的发生间隔小于配置值（默认 120 秒），则静默丢弃，不向 MCP 报告，保证了运行期的稳定性。

---

## 3. 设计优势总结

1.  **无状态还原**：不需要像生产环境那样手动打包、存储、上传额外的 `.map` 文件。开发态下直接利用 Vite 在内存中缓存的编译结果动态解析，保证了实时性。
2.  **高保真上下文**：输出的 Codeframe 包含了文件名、绝对路径、行号，以及报错现场上下文。AI 拿到此格式化的上下文后，可以直接通过 MCP 的文件读取工具或写工具精准定位并自动修复，打通了“定位-诊断-修复”的闭环。
