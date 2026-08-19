#!/usr/bin/env node
import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import readline from 'readline';

const explicitUrl = process.argv[2] && process.argv[2].startsWith('http') ? process.argv[2] : null;

let currentMode = 'DISCOVERY'; // 'DISCOVERY' | 'PROXY' | 'FALLBACK'
let activeSseUrl = explicitUrl;
let messagesEndpoint = null;
const messageQueue = [];
let pollTimer = null;
let currentSseReq = null;

function logDebug(msg) {
  // Debug output strictly to stderr
  console.error(`[Vite Copilot Proxy] ${msg}`);
}

function getHttpModule(urlStr) {
  return urlStr && urlStr.startsWith('https:') ? https : http;
}

/**
 * 探测当前工作区中的 Vite 状态文件
 */
function discoverStateFile() {
  if (explicitUrl) return explicitUrl;

  const cwd = process.cwd();
  const candidatePaths = [
    path.resolve(cwd, '.vite-copilot.json'),
    path.resolve(cwd, 'node_modules/.vite/copilot-state.json'),
    path.resolve(cwd, '../.vite-copilot.json'),
  ];

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      try {
        const content = fs.readFileSync(candidate, 'utf-8');
        const data = JSON.parse(content);
        if (data && data.sseUrl) {
          return data.sseUrl;
        }
      } catch {
        // ignore parse error
      }
    }
  }

  return null;
}

/**
 * Fallback MCP 消息处理器
 * 当 Vite 尚未运行或暂未发现状态文件时，代理脚本在本地模拟 MCP 握手，保持 IDE 连接不报红
 */
function handleFallbackMessage(jsonMsg) {
  const { id, method, params } = jsonMsg;

  if (!method) return;

  const offlineNotice = '⚠️ [Vite Copilot] 当前工作区尚未检测到运行中的 Vite Dev Server。\n\n💡 请在终端中运行 `npm run dev` 启动前端工程。启动后助手将秒级自动接入，无需重启 IDE。';

  let response = null;

  switch (method) {
    case 'initialize':
      response = {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: {
            name: 'vite-plugin-copilot-dev-proxy',
            version: '2.0.1',
          },
          capabilities: {
            resources: {},
            tools: {},
            prompts: {},
          },
        },
      };
      break;

    case 'notifications/initialized':
      // Notification, no reply needed
      return;

    case 'ping':
      response = { jsonrpc: '2.0', id, result: {} };
      break;

    case 'resources/list':
      response = {
        jsonrpc: '2.0',
        id,
        result: {
          resources: [
            {
              uri: 'vite://status',
              name: 'Vite Server Status',
              description: 'Current Vite Dev Server connection status',
              mimeType: 'text/markdown',
            },
            {
              uri: 'vite://errors/browser',
              name: 'Browser Runtime Errors',
              description: 'Runtime errors from browser',
              mimeType: 'text/markdown',
            },
            {
              uri: 'vite://errors/build',
              name: 'Build Errors',
              description: 'Vite compile and build errors',
              mimeType: 'text/markdown',
            },
          ],
        },
      };
      break;

    case 'resources/read': {
      const uri = params?.uri || '';
      response = {
        jsonrpc: '2.0',
        id,
        result: {
          contents: [
            {
              uri,
              mimeType: 'text/markdown',
              text: offlineNotice,
            },
          ],
        },
      };
      break;
    }

    case 'tools/list':
      response = {
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            {
              name: 'restart_dev_server',
              description: 'Restart the Vite Dev Server',
              inputSchema: { type: 'object', properties: {} },
            },
            {
              name: 'clear_vite_cache',
              description: 'Clear Vite cache and restart Dev Server',
              inputSchema: { type: 'object', properties: {} },
            },
          ],
        },
      };
      break;

    case 'tools/call':
      response = {
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: '❌ Vite Dev Server 尚未启动，无法执行该操作。请先在终端运行 `npm run dev`。',
            },
          ],
          isError: true,
        },
      };
      break;

    case 'prompts/list':
      response = {
        jsonrpc: '2.0',
        id,
        result: {
          prompts: [
            {
              name: 'diagnose_browser_crash',
              description: 'Diagnose browser runtime errors',
            },
            {
              name: 'diagnose_build_error',
              description: 'Diagnose Vite build and compile errors',
            },
          ],
        },
      };
      break;

    case 'prompts/get':
      response = {
        jsonrpc: '2.0',
        id,
        result: {
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: offlineNotice,
              },
            },
          ],
        },
      };
      break;

    default:
      if (id !== undefined) {
        response = {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32601,
            message: `Method not found: ${method}`,
          },
        };
      }
      break;
  }

  if (response) {
    process.stdout.write(JSON.stringify(response) + '\n');
  }
}

function flushQueue() {
  while (messageQueue.length > 0 && messagesEndpoint && activeSseUrl) {
    const line = messageQueue.shift();
    if (line) sendPost(line);
  }
}

function sendPost(line) {
  if (!messagesEndpoint || !activeSseUrl) {
    messageQueue.push(line);
    return;
  }

  try {
    const postUrl = new URL(messagesEndpoint, activeSseUrl);
    const client = getHttpModule(postUrl.protocol);

    const postReq = client.request(
      postUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(line),
        },
      },
      (postRes) => {
        postRes.on('data', () => {}); // Consume response
      }
    );

    postReq.on('error', (err) => {
      logDebug(`POST error: ${err.message}`);
    });

    postReq.write(line);
    postReq.end();
  } catch (err) {
    logDebug(`Failed to send POST message: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * 尝试连接真实 Vite 的 SSE 端点
 */
function connectSSE(targetUrl) {
  if (currentSseReq) {
    try {
      currentSseReq.destroy();
    } catch {
      // ignore
    }
    currentSseReq = null;
  }

  messagesEndpoint = null;
  activeSseUrl = targetUrl;
  const client = getHttpModule(targetUrl);

  try {
    const req = client.get(
      targetUrl,
      {
        headers: { Accept: 'text/event-stream' },
      },
      (res) => {
        if (res.statusCode !== 200) {
          logDebug(`SSE connect status ${res.statusCode}. Falling back...`);
          switchToFallback();
          return;
        }

        currentMode = 'PROXY';
        logDebug(`Successfully attached to Vite MCP at ${targetUrl}`);

        let buffer = '';
        res.on('data', (chunk) => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          let currentEvent = null;
          let currentData = null;

          for (const line of lines) {
            if (line.startsWith('event: ')) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith('data: ')) {
              currentData = line.slice(6).trim();
            } else if (line === '') {
              if (currentEvent === 'endpoint' && currentData) {
                messagesEndpoint = currentData;
                flushQueue();
              } else if (currentEvent === 'message' && currentData) {
                // Transparent forward to IDE stdout
                process.stdout.write(currentData + '\n');
              }
              currentEvent = null;
              currentData = null;
            }
          }
        });

        res.on('end', () => {
          logDebug('Vite Dev Server SSE connection closed. Switching to fallback mode...');
          switchToFallback();
        });
      }
    );

    req.on('error', (err) => {
      logDebug(`SSE connection error: ${err.message}`);
      switchToFallback();
    });

    currentSseReq = req;
  } catch (err) {
    logDebug(`SSE init error: ${err instanceof Error ? err.message : String(err)}`);
    switchToFallback();
  }
}

function switchToFallback() {
  currentMode = 'FALLBACK';
  messagesEndpoint = null;
  if (!pollTimer) {
    pollTimer = setInterval(pollForViteServer, 1500);
  }
}

function pollForViteServer() {
  const discovered = discoverStateFile();
  if (discovered) {
    if (currentMode !== 'PROXY' || activeSseUrl !== discovered) {
      logDebug(`Discovered active Vite Dev Server state at ${discovered}`);
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      connectSSE(discovered);
    }
  }
}

// 1. 初始化启动探测
const initialUrl = discoverStateFile();
if (initialUrl) {
  connectSSE(initialUrl);
} else {
  logDebug('No active .vite-copilot.json found. Starting in standby fallback mode.');
  switchToFallback();
}

// 2. 读取 Stdio 消息并根据模式进行处理
const rl = readline.createInterface({
  input: process.stdin,
  terminal: false,
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  if (currentMode === 'PROXY' && messagesEndpoint) {
    sendPost(trimmed);
  } else if (currentMode === 'PROXY' && !messagesEndpoint) {
    messageQueue.push(trimmed);
  } else {
    // FALLBACK mode
    try {
      const jsonMsg = JSON.parse(trimmed);
      handleFallbackMessage(jsonMsg);
    } catch {
      // ignore parse error
    }
  }
});
