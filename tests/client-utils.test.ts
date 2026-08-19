import { describe, it, expect, vi } from 'vitest'
import { safeStringify, createInterceptor } from '../src/client/utils'

describe('client utils: safeStringify', () => {
  it('should stringify standard primitives and objects', () => {
    const obj = { a: 1, b: 'text', c: true }
    expect(JSON.parse(safeStringify(obj))).toEqual(obj)
  })

  it('should handle circular references gracefully without throwing', () => {
    const obj: any = { name: 'circular' }
    obj.self = obj

    const result = safeStringify(obj)
    expect(result).toContain('[Circular]')
    expect(() => JSON.parse(result)).not.toThrow()
  })

  it('should serialize Error instances with message and stack', () => {
    const error = new Error('Test error message')
    const result = safeStringify(error)
    const parsed = JSON.parse(result)

    expect(parsed.message).toBe('Test error message')
    expect(parsed.name).toBe('Error')
    expect(parsed.stack).toBeDefined()
  })
})

describe('client utils: createInterceptor', () => {
  it('should call original function and interceptor logic', () => {
    const originalFn = vi.fn()
    const interceptorLogic = vi.fn()

    const wrapped = createInterceptor(originalFn, interceptorLogic)
    wrapped('arg1', 'arg2')

    expect(interceptorLogic).toHaveBeenCalledWith('arg1', 'arg2')
    expect(originalFn).toHaveBeenCalledWith('arg1', 'arg2')
  })

  it('should prevent recursion / infinite loops when original function triggers interceptor', () => {
    let callCount = 0
    let wrapped: any

    const originalFn = vi.fn(() => {
      callCount++
      if (callCount < 5) {
        wrapped('nested')
      }
    })

    const interceptorLogic = vi.fn()

    wrapped = createInterceptor(originalFn, interceptorLogic)
    wrapped('initial')

    // Interceptor logic should only be called once for the top-level call because isSending is true
    expect(interceptorLogic).toHaveBeenCalledTimes(1)
    expect(originalFn).toHaveBeenCalledTimes(5)
  })
})
