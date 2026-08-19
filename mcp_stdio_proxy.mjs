#!/usr/bin/env node
import http from 'http';
import https from 'https';
import readline from 'readline';

const SSE_URL = process.argv[2] || 'http://127.0.0.1:5173/__vite-plugin-copilot-dev-mcp/sse';

let messagesEndpoint = null;
const messageQueue = [];
let retryTimer = null;

function getHttpModule(urlStr) {
  return urlStr.startsWith('https:') ? https : http;
}

function flushQueue() {
  while (messageQueue.length > 0 && messagesEndpoint) {
    const line = messageQueue.shift();
    sendPost(line);
  }
}

function sendPost(line) {
  if (!messagesEndpoint) {
    messageQueue.push(line);
    return;
  }

  try {
    const postUrl = new URL(messagesEndpoint, SSE_URL);
    const client = getHttpModule(postUrl.protocol);
    
    const postReq = client.request(postUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(line)
      }
    }, (postRes) => {
      postRes.on('data', () => {}); // Consume response
    });

    postReq.on('error', (err) => {
      console.error('[Vite Copilot Proxy] POST error:', err.message);
    });

    postReq.write(line);
    postReq.end();
  } catch (err) {
    console.error('[Vite Copilot Proxy] Failed to send POST message:', err.message);
  }
}

// 1. Connect to SSE with auto-reconnection
function connectSSE() {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }

  messagesEndpoint = null;
  const client = getHttpModule(SSE_URL);

  const req = client.get(SSE_URL, {
    headers: { 'Accept': 'text/event-stream' }
  }, (res) => {
    if (res.statusCode !== 200) {
      console.error(`[Vite Copilot Proxy] SSE returned status ${res.statusCode}. Retrying in 2s...`);
      scheduleReconnect(2000);
      return;
    }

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
            flushQueue(); // Send any queued messages
          } else if (currentEvent === 'message' && currentData) {
            // Stdout must strictly contain only valid MCP JSON-RPC messages
            process.stdout.write(currentData + '\n');
          }
          currentEvent = null;
          currentData = null;
        }
      }
    });

    res.on('end', () => {
      console.error('[Vite Copilot Proxy] SSE connection closed. Reconnecting in 1s...');
      scheduleReconnect(1000);
    });
  });

  req.on('error', (err) => {
    console.error(`[Vite Copilot Proxy] SSE connection error: ${err.message}. Retrying in 2s...`);
    scheduleReconnect(2000);
  });
}

function scheduleReconnect(delayMs) {
  if (!retryTimer) {
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connectSSE();
    }, delayMs);
  }
}

connectSSE();

// 2. Read from stdin and POST to messages endpoint (no stdout echo)
const rl = readline.createInterface({
  input: process.stdin,
  terminal: false
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  if (!messagesEndpoint) {
    messageQueue.push(trimmed);
  } else {
    sendPost(trimmed);
  }
});
