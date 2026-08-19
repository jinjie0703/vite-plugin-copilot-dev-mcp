import { describe, it, expect } from 'vitest'
import {
  sanitizeHeaders,
  sanitizeBody,
  parseHeaders,
  parseBody,
  parseXHRHeaders,
} from '../src/client/interceptors/network'

describe('network interceptor sanitization', () => {
  it('should redact sensitive authorization and token headers', () => {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer super-secret-jwt-token',
      Cookie: 'session_id=123456; csrf=abcdef',
      'X-Api-Key': 'my-secret-api-key',
      Accept: 'text/html',
    }

    const sanitized = sanitizeHeaders(headers)
    expect(sanitized['Content-Type']).toBe('application/json')
    expect(sanitized['Accept']).toBe('text/html')
    expect(sanitized['Authorization']).toBe('[REDACTED]')
    expect(sanitized['Cookie']).toBe('[REDACTED]')
    expect(sanitized['X-Api-Key']).toBe('[REDACTED]')
  })

  it('should recursively redact sensitive fields in JSON bodies', () => {
    const body = {
      username: 'developer',
      password: 'mypassword123',
      nested: {
        apiKey: 'sk-abcdef123456',
        normalField: 'hello',
        auth_token: 'secret_token',
      },
      list: [
        { id: 1, secret: 'top_secret' },
        { id: 2, name: 'public' },
      ],
    }

    const sanitized = sanitizeBody(body) as any
    expect(sanitized.username).toBe('developer')
    expect(sanitized.password).toBe('[REDACTED]')
    expect(sanitized.nested.apiKey).toBe('[REDACTED]')
    expect(sanitized.nested.normalField).toBe('hello')
    expect(sanitized.nested.auth_token).toBe('[REDACTED]')
    expect(sanitized.list[0].secret).toBe('[REDACTED]')
    expect(sanitized.list[1].name).toBe('public')
  })

  it('should parse and sanitize XHR header strings', () => {
    const rawXHRHeaders = `content-type: application/json\r\nauthorization: Basic dXNlcjpwYXNz\r\nx-custom: value`
    const parsed = parseXHRHeaders(rawXHRHeaders)

    expect(parsed['content-type']).toBe('application/json')
    expect(parsed['x-custom']).toBe('value')
    expect(parsed['authorization']).toBe('[REDACTED]')
  })

  it('should parse body string and sanitize parsed JSON', () => {
    const jsonString = JSON.stringify({
      user: 'alice',
      password: 'secret_password_here',
    })

    const parsed = parseBody(jsonString) as any
    expect(parsed.user).toBe('alice')
    expect(parsed.password).toBe('[REDACTED]')
  })
})
