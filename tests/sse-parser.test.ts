// tests/sse-parser.test.ts
import { describe, it, expect } from 'vitest'
import { SseStreamParser } from '../src/proxy/sse-parser'

describe('SseStreamParser', () => {
  it('should parse a standard SSE event with event name and data', () => {
    const parser = new SseStreamParser()
    const events = parser.feed('event: endpoint\ndata: http://localhost:5173/messages?sessionId=abc\n\n')

    expect(events.length).toBe(1)
    expect(events[0]).toEqual({
      event: 'endpoint',
      data: 'http://localhost:5173/messages?sessionId=abc',
    })
  })

  it('should default event to "message" when event line is omitted', () => {
    const parser = new SseStreamParser()
    const events = parser.feed('data: {"jsonrpc":"2.0","result":"ok"}\n\n')

    expect(events.length).toBe(1)
    expect(events[0]).toEqual({
      event: 'message',
      data: '{"jsonrpc":"2.0","result":"ok"}',
    })
  })

  it('should seamlessly handle CRLF (\\r\\n) line endings', () => {
    const parser = new SseStreamParser()
    const events = parser.feed('event: message\r\ndata: {"hello":"world"}\r\n\r\n')

    expect(events.length).toBe(1)
    expect(events[0]).toEqual({
      event: 'message',
      data: '{"hello":"world"}',
    })
  })

  it('should concatenate multiline data with newline characters', () => {
    const parser = new SseStreamParser()
    const events = parser.feed('event: custom\ndata: Line 1\ndata: Line 2\ndata: Line 3\n\n')

    expect(events.length).toBe(1)
    expect(events[0]).toEqual({
      event: 'custom',
      data: 'Line 1\nLine 2\nLine 3',
    })
  })

  it('should maintain state across multiple TCP chunks', () => {
    const parser = new SseStreamParser()

    // Chunk 1: Header and partial data
    const events1 = parser.feed('event: message\ndata: {"id": 1, "text": "hel')
    expect(events1.length).toBe(0)

    // Chunk 2: Rest of data
    const events2 = parser.feed('lo world"}')
    expect(events2.length).toBe(0)

    // Chunk 3: Event boundary
    const events3 = parser.feed('\n\n')
    expect(events3.length).toBe(1)
    expect(events3[0]).toEqual({
      event: 'message',
      data: '{"id": 1, "text": "hello world"}',
    })
  })

  it('should parse multiple events in a single chunk', () => {
    const parser = new SseStreamParser()
    const chunk =
      'event: ping\ndata: 1\n\n' +
      'event: pong\ndata: 2\n\n'

    const events = parser.feed(chunk)
    expect(events.length).toBe(2)
    expect(events[0]).toEqual({ event: 'ping', data: '1' })
    expect(events[1]).toEqual({ event: 'pong', data: '2' })
  })

  it('should ignore comment lines starting with colon', () => {
    const parser = new SseStreamParser()
    const chunk = ': heartbeat ping\nevent: message\ndata: actual payload\n\n'

    const events = parser.feed(chunk)
    expect(events.length).toBe(1)
    expect(events[0]).toEqual({ event: 'message', data: 'actual payload' })
  })

  it('should properly reset state on reset()', () => {
    const parser = new SseStreamParser()
    parser.feed('event: custom\ndata: partial')
    parser.reset()

    const events = parser.feed('data: clean\n\n')
    expect(events.length).toBe(1)
    expect(events[0]).toEqual({ event: 'message', data: 'clean' })
  })
})
