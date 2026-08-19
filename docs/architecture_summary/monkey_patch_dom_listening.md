# 概念解析：猴子补丁 (Monkey Patching) 与 DOM 事件监听

在前端监控、数据埋点和插件开发中，**猴子补丁 (Monkey Patch)** 和 **DOM 事件监听** 是构建“端侧探针”最核心的两项基础技术。它们可以让监控系统在**零侵入**（不修改原有业务代码）的前提下，静默收集运行时的网络请求与错误信息。

---

## 1. 猴子补丁 (Monkey Patching)

### 1.1 什么是猴子补丁？
“猴子补丁”是一种**在运行时动态替换/扩展对象、模块或类的方法**的编程技巧。
由于 JavaScript 是一门高度动态的语言，对象的属性和原型链（Prototype）在运行时是可以被随意修改的。因此，我们可以通过替换全局对象（如 `window`、`console`）或构造函数原型（如 `XMLHttpRequest.prototype`）上的方法，来“劫持”其原本的行为。

### 1.2 猴子补丁的黄金三步法
要实现一个安全的、零副作用的猴子补丁，通常需要遵循以下三个步骤：

1.  **保存原函数**：防止丢失原生功能。
2.  **重写目标函数**：在其中加入我们的自定义拦截逻辑。
3.  **调用原函数**：使用 `.apply(this, arguments)` 或 `Reflect.apply`，确保原有的业务逻辑照常执行，且**保持 `this` 上下文不发生偏移**。

```javascript
// 示例：劫持 window.alert
// 1. 保存原函数
const originalAlert = window.alert;

// 2. 重写函数
window.alert = function (message) {
  console.log(`[监控日志] 业务代码调用了 alert，内容为: ${message}`);
  
  // 3. 调用原函数，并保持上下文与参数完整传入
  return originalAlert.apply(this, arguments);
};

// 业务调用
alert("Hello!"); // 控制台打印监控日志，同时依然会弹出系统弹窗
```

### 1.3 项目中的实际应用
*   **劫持 `window.fetch`**：通过覆写 `window.fetch`，在请求发生错误（`!response.ok`）时，克隆并分析其 HTTP 响应体，然后透明地将响应返回给业务层。
*   **劫持 `XMLHttpRequest` 原型链**：通过覆写 `XMLHttpRequest.prototype.open`、`setRequestHeader` 和 `send`，在原生的 Ajax 请求的各个生命周期阶段插入错误捕获监听器。
*   **劫持 `console.error`**：将代码中通过 `console.error` 主动打印但并未让程序崩溃的逻辑也纳入监控范围。

---

## 2. DOM 事件监听 (DOM Event Listening)

### 2.1 什么是 DOM 事件监听？
DOM 事件监听是浏览器原生的事件通知机制。通过调用 `target.addEventListener(type, listener)`，我们可以让浏览器在发生特定事件时通知我们的监听器。

在异常监控中，我们主要关注**冒泡并逃逸到最顶层（即 `window` 对象）的全局异常事件**。

### 2.2 监控中关键的全局 DOM 事件

#### ① `window.addEventListener('error', listener)`
捕获所有未被业务代码 `try-catch` 捕获的**常规 JavaScript 运行时错误**（如同步 JS 报错、定时器中的异步报错、DOM 操作报错等）。
*   **语法错误/类型错误**：例如 `Uncaught TypeError: Cannot read properties of undefined`。
*   **静态资源加载失败**：由于 `error` 事件也适用于 `<script>`、`<img>`、`<link>` 等 DOM 元素，所以当这些资源加载失败时（比如 404），该事件也会在捕获阶段被触发。

#### ② `window.addEventListener('unhandledrejection', listener)`
专门捕获**未被处理的 Promise Rejection**。
在现代前端开发中，大量的异步操作使用 `async/await` 或 `Promise` 编写。如果一个 Promise 失败（Reject）且没有任何 `.catch()` 回调或 `try-catch` 包裹，它不会触发常规的 `error` 事件，而是触发全局的 `unhandledrejection` 事件。

```javascript
// 示例：全局 Promise 异常监听
window.addEventListener('unhandledrejection', (event) => {
  console.warn(`[Promise 异常] 报错原因: ${event.reason}`);
  // 阻止浏览器默认在控制台抛出红色红字的报错
  event.preventDefault(); 
});

// 触发报错
Promise.reject("数据库连接超时");
```

---

## 3. 两者的对比与互补关系

在端侧探针中，这两种技术不是对立的，而是**深度互补**的：

| 维度 | 猴子补丁 (Monkey Patching) | DOM 事件监听 (Event Listening) |
| :--- | :--- | :--- |
| **主要目标** | 主动调用的 **API 或核心方法** (如 Fetch, Console) | 浏览器抛出的 **全局异常信号** (如 Error, Rejection) |
| **拦截时机** | 在操作**执行前**或**返回前**进行同步拦截与加工 | 在事件发生并**逃逸到顶层后**进行被动接收 |
| **副作用风险** | 较高。如果未重抛异常或未正确绑定 `this`，会导致业务崩溃。 | 极低。作为纯被动监听者，不会干扰正常的业务执行流。 |
| **实现难度** | 较复杂。需要深入修改原型链，处理异步状态机。 | 简单。调用原生事件注册 API 即可。 |
| **配合关系** | 负责采集**过程数据**（API 状态码、请求包、控制台输出） | 负责兜底捕获**崩溃数据**（逃逸到最顶层的 Fatal Error） |
