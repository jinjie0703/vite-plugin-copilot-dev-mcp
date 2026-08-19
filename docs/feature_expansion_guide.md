# AI 前端全能超级探针 (AI Frontend DevTools) 功能拓展与技术实现方案

> 本文档详细阐述 `vite-plugin-copilot-dev` 在未来演进中可拓展的 5 大硬核功能及其底层技术实现细节。
> 所有的设计均基于现有架构增量开发，**无需重构现有基础，100% 可行落地**。

---

## 🌟 拓展功能全景概览

```
                         ┌─────────────────────────────────────────┐
                         │   vite-plugin-copilot-dev (AI DevTools) │
                         └────────────────────┬────────────────────┘
                                              │
         ┌──────────────────┬─────────────────┼─────────────────┬──────────────────┐
         ▼                  ▼                 ▼                 ▼                  ▼
  【1. 状态时空快照】  【2. 组件树透视】  【3. 动态网络Mock】 【4. 慢编译与性能】  【5. 测试用例生成】
   Pinia/Redux/Zustand  Vue/React Props    AI 控制注入 500/延时   Vitals & Plugin耗时  根据报错现场一键生成
```

---

## 一、 【状态时空快照】Pinia / Redux / Zustand 状态流转透视

### 1. 痛点场景
页面出现**逻辑 Bug**（例如：商品数量算错、权限判断失灵、Tab 切换未更新），但控制台**没有任何报错**。此时传统报错探针无法感知，AI 缺乏数据依据。

### 2. 底层实现原理
在浏览器客户端探针中增加状态库劫持层：
- **Pinia 劫持**：监听 `window.__PINIA__` 或通过 Pinia 插件机制注册 `store.$onAction` 与 `store.$subscribe`；
- **Redux / Zustand 劫持**：通过 Redux DevTools 扩展钩子 `window.__REDUX_DEVTOOLS_EXTENSION__` 监听全局 Action 派发；
- **增量 Diff**：每次状态变化时，记录 `{ action: 'cart/addItem', payload: { id: 1 }, timestamp, stateSnapshot }`；
- **上报服务端**：通过 WebSocket `import.meta.hot.send('copilot:state-change', ...)` 存入环形队列（最近 50 条）。

### 3. MCP 契约设计
- **Resource: `vite://state/current`**：暴露当前所有 Store 的最新状态 JSON。
- **Resource: `vite://state/timeline`**：暴露按时间线排序的 Action 触发序列与状态变更 Diff。
- **AI 体验**：
  > 开发者：“为什么我点击了支付，购物车没有清空？”
  > 
  > AI 读取 `vite://state/timeline`，发现 `cart/clearCart` Action 虽被派发，但后续被 `auth/refresh` 覆盖了状态。

---

## 二、 【组件树透视】Vue / React 组件层级与 Props/Data 实时检查

### 1. 痛点场景
组件未渲染（`v-if` 条件有误）、样式错乱、或者子组件接收到的 Props 为 `undefined`。

### 2. 底层实现原理
- **Vue 3 实现**：
  - 访问根 DOM 节点上的 `el.__vueParentComponent` 实例；
  - 递归遍历 `component.subTree` 与 `component.children`，提取组件名、`props`、`setupState`、`computed` 响应式数据；
  - 过滤掉 DOM 引用等循环对象（使用现有的 `safeStringify` 算法）。
- **React 18/19 实现**：
  - 通过 DOM 节点的 `_reactRootContainer` 或 `__reactFiber$` 属性遍历 Fiber 树，提取组件名和 `memoizedProps` / `memoizedState`。
- **按需拉取**：为避免数据量过大，首次仅发送轻量组件树骨架，AI 指定某个组件 ID 时再拉取完整 Props。

### 3. MCP 契约设计
- **Resource: `vite://components/tree`**：当前页面的组件嵌套层级树（格式化为可读的 YAML / JSON）。
- **Resource Template: `vite://components/{componentName}`**：指定组件的完整 Props、State 与插槽数据。
- **AI 体验**：
  > 开发者：“为什么 UserProfile 组件里的头像显示为默认图片？”
  > 
  > AI 读取组件 Props，指出：`UserProfile` 接收到的 `avatarUrl` 为空字符串，建议检查父组件数据源。

---

## 三、 【动态网络 Mock 与弱网注入】AI 动态控制后端接口

### 1. 痛点场景
前端开发时后端接口尚未就绪，或开发者想快速测试“接口 500 报错”、“超时 10 秒”、“弱网骨架屏”等极端边界场景。

### 2. 底层实现原理
- **双层拦截**：
  - 客户端：在已有的 `network.ts` 拦截器中，增加**规则匹配引擎**；
  - 服务端：在 Vite DevServer 中间件层同样支持拦截 Proxy 路由；
- **动态规则库**：在内存中维护 `MockRules: Array<{ match: RegExp, status: number, body: any, delayMs: number }>`；
- **MCP Tool 驱动**：AI 接收开发者自然语言指令后，调用 MCP Tool 动态下发 Mock 规则到 Vite，立即生效。

### 3. MCP 契约设计
- **Tool: `mock_api_response`**
  ```json
  {
    "urlPattern": "/api/v1/order/create",
    "status": 500,
    "delayMs": 2000,
    "responseBody": { "code": 50001, "message": "Database transaction failed" }
  }
  ```
- **Tool: `clear_mock_rules`**：一键清除所有 Mock 规则，恢复真实网络。
- **AI 体验**：
  > 开发者：“帮我把 `/api/user/info` 接口模拟成 403 权限不足，我想测试一下无权限提示弹窗。”
  > 
  > AI 调用 `mock_api_response` 工具，浏览器无需刷新，下一次请求立即命中 403 Mock！

---

## 四、 【慢编译与页面性能瓶颈诊断】Performance Profiler

### 1. 痛点场景
前端页面加载慢、首屏白屏时间长、或者 Vite 保存代码后热更新（HMR）需要卡顿好几秒。

### 2. 底层实现原理
- **前端 Web Vitals 采集**：
  - 客户端探针利用 `PerformanceObserver` 自动采集 Core Web Vitals：
    - **FCP / LCP**（最大内容绘制时间）
    - **CLS**（累积布局偏移）
    - **Long Tasks**（长任务卡顿，超过 50ms 的主线程阻塞）
- **Vite 插件编译耗时监控**：
  - 插件在 `transform(code, id)` 钩子中记录各个文件的转换耗时；
  - 统计耗时最长的前 10 个慢模块（如大型第三方包、未经缓存的 TS 复杂类型计算）。

### 3. MCP 契约设计
- **Resource: `vite://performance/report`**：输出包含首屏耗时、长任务列表、慢模块编译排行的性能诊断报告。
- **AI 体验**：
  > 开发者：“帮我分析下为什么当前页面第一次打开这么慢？”
  > 
  > AI 读取性能资源分析指出：`src/views/Dashboard.vue` 引入了 8MB 的完整 `lodash` 未做按需加载，且图表组件触发了 120ms 的主线程 Long Task。

---

## 五、 【AI 自动生成回归测试用例】Test Case Auto-Generator

### 1. 痛点场景
当 AI 帮你修复了一个复杂的 Bug 后，往往缺少回归测试保护，后续代码重构极易发生 Regression。

### 2. 底层实现原理
- **现场操作黑匣子 (Flight Recorder)**：
  - 浏览器探针不仅记录 Error 堆栈，还自动记录报错前最近发生的 **3~5 次用户行为**（例如：点击的 DOM 选择器、表单输入、路由切换）；
  - 记录当时发送的失败 API 请求与响应 Payload；
- **MCP Prompt 模板**：
  - 将【用户交互轨迹 + 请求入参 + 错误堆栈 + 源码上下文】拼装成专门的测试用例生成 Prompt。

### 3. MCP 契约设计
- **Prompt: `generate_regression_test`**
  - 参数：`framework` (vitest | playwright | jest)
  - 自动输出一个完整的单元测试或 E2E 测试代码文件。
- **AI 体验**：
  > 开发者：“刚才那个 Bug 修好了，帮我生成一个 Vitest 测试用例。”
  > 
  > AI 直接在工程中生成 `tests/cart-checkout.test.ts`，精准模拟刚才引发 Bug 的参数组合！

---

## 📅 推荐分期落地路线 (Roadmap)

| 阶段 | 特性 | 预估工作量 | 价值亮点 |
| :--- | :--- | :--- | :--- |
| **Phase 1 (快速见效)** | **动态网络 Mock 控制 (Tool)** | 1~2 天 | 零依赖直接上手，大幅提升前端 Mock 调试效率 |
| **Phase 2 (解决深水区 Bug)** | **Pinia / Redux 状态快照 (Resource)** | 2~3 天 | 让 AI 具备诊断无报错逻辑 Bug 的能力 |
| **Phase 3 (透视视图)** | **Vue / React 组件树透视 (Resource)** | 3~4 天 | 解决 Props 丢失与组件渲染异常 |
| **Phase 4 (工程闭环)** | **AI 回归测试用例自动生成 (Prompt)** | 2 天 | 修完 Bug 立即生成测试，形成质量闭环 |
