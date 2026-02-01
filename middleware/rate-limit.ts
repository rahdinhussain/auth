import { NextRequest, NextResponse } from "next/server"
import type { ApiError } from "../types"

// ============================================================================
// RATE LIMITER CONFIGURATION
// ============================================================================

export type RateLimitConfig = {
  /**
   * Maximum number of requests per window
   */
  limit: number
  /**
   * Window size in milliseconds
   */
  windowMs: number
  /**
   * Custom key generator
   */
  keyGenerator?: (request: NextRequest) => string
  /**
   * Skip rate limiting for certain requests
   */
  skip?: (request: NextRequest) => boolean
  /**
   * Message to return when rate limited
   */
  message?: string
}

// ============================================================================
// IN-MEMORY STORE
// ============================================================================

interface RateLimitRecord {
  count: number
  resetAt: number
}

class MemoryStore {
  private records = new Map<string, RateLimitRecord>()
  private cleanupInterval: NodeJS.Timeout | null = null

  constructor() {
    // Cleanup expired records every minute
    if (typeof setInterval !== "undefined") {
      this.cleanupInterval = setInterval(() => this.cleanup(), 60000)
    }
  }

  get(key: string): RateLimitRecord | undefined {
    return this.records.get(key)
  }

  set(key: string, record: RateLimitRecord): void {
    this.records.set(key, record)
  }

  delete(key: string): void {
    this.records.delete(key)
  }

  private cleanup(): void {
    const now = Date.now()
    for (const [key, record] of this.records.entries()) {
      if (record.resetAt < now) {
        this.records.delete(key)
      }
    }
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
      this.cleanupInterval = null
    }
    this.records.clear()
  }
}

const globalStore = new MemoryStore()

// ============================================================================
// RATE LIMITER CLASS
// ============================================================================

export class RateLimiter {
  private config: Required<RateLimitConfig>
  private store: MemoryStore

  constructor(config: RateLimitConfig) {
    this.config = {
      limit: config.limit,
      windowMs: config.windowMs,
      keyGenerator: config.keyGenerator || this.defaultKeyGenerator,
      skip: config.skip || (() => false),
      message: config.message || "Too many requests, please try again later.",
    }
    this.store = globalStore
  }

  private defaultKeyGenerator(request: NextRequest): string {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown"
    return `ratelimit:${ip}`
  }

  /**
   * Check if request should be rate limited
   */
  check(request: NextRequest): {
    allowed: boolean
    limit: number
    remaining: number
    resetAt: number
  } {
    if (this.config.skip(request)) {
      return {
        allowed: true,
        limit: this.config.limit,
        remaining: this.config.limit,
        resetAt: Date.now() + this.config.windowMs,
      }
    }

    const key = this.config.keyGenerator(request)
    const now = Date.now()
    const record = this.store.get(key)

    if (!record || record.resetAt < now) {
      // New window
      const newRecord = { count: 1, resetAt: now + this.config.windowMs }
      this.store.set(key, newRecord)
      return {
        allowed: true,
        limit: this.config.limit,
        remaining: this.config.limit - 1,
        resetAt: newRecord.resetAt,
      }
    }

    if (record.count >= this.config.limit) {
      return {
        allowed: false,
        limit: this.config.limit,
        remaining: 0,
        resetAt: record.resetAt,
      }
    }

    record.count++
    this.store.set(key, record)

    return {
      allowed: true,
      limit: this.config.limit,
      remaining: this.config.limit - record.count,
      resetAt: record.resetAt,
    }
  }

  /**
   * Create rate limit response with headers
   */
  createResponse(result: {
    allowed: boolean
    limit: number
    remaining: number
    resetAt: number
  }): NextResponse<ApiError> | null {
    if (result.allowed) {
      return null
    }

    const response = NextResponse.json<ApiError>(
      {
        error: this.config.message,
        code: "RATE_LIMITED",
      },
      { status: 429 }
    )

    // Add rate limit headers
    response.headers.set("X-RateLimit-Limit", result.limit.toString())
    response.headers.set("X-RateLimit-Remaining", result.remaining.toString())
    response.headers.set(
      "X-RateLimit-Reset",
      Math.ceil(result.resetAt / 1000).toString()
    )
    response.headers.set(
      "Retry-After",
      Math.ceil((result.resetAt - Date.now()) / 1000).toString()
    )

    return response
  }

  /**
   * Apply rate limiting to a request
   */
  apply(request: NextRequest): NextResponse<ApiError> | null {
    const result = this.check(request)
    return this.createResponse(result)
  }
}

// ============================================================================
// PRE-CONFIGURED RATE LIMITERS
// ============================================================================

/**
 * Standard rate limiter for API routes
 * 100 requests per minute
 */
export const standardRateLimiter = new RateLimiter({
  limit: 100,
  windowMs: 60 * 1000,
})

/**
 * Strict rate limiter for sensitive operations
 * 10 requests per minute
 */
export const strictRateLimiter = new RateLimiter({
  limit: 10,
  windowMs: 60 * 1000,
  message: "Too many attempts. Please wait before trying again.",
})

/**
 * Auth rate limiter for login/signup
 * 5 requests per minute per IP
 */
export const authRateLimiter = new RateLimiter({
  limit: 5,
  windowMs: 60 * 1000,
  message: "Too many authentication attempts. Please try again later.",
})

/**
 * OTP rate limiter for resend operations
 * 3 requests per 5 minutes
 */
export const otpRateLimiter = new RateLimiter({
  limit: 3,
  windowMs: 5 * 60 * 1000,
  message: "Too many OTP requests. Please wait before requesting another code.",
})

// ============================================================================
// MIDDLEWARE HELPER
// ============================================================================

/**
 * Create a rate limiting middleware
 */
export function createRateLimitMiddleware(config: RateLimitConfig) {
  const limiter = new RateLimiter(config)

  return (request: NextRequest): NextResponse<ApiError> | null => {
    return limiter.apply(request)
  }
}

/**
 * Higher-order function to wrap an API handler with rate limiting
 */
export function withRateLimit<T>(
  handler: (request: NextRequest) => Promise<NextResponse<T>>,
  config: RateLimitConfig
) {
  const limiter = new RateLimiter(config)

  return async (request: NextRequest): Promise<NextResponse<T | ApiError>> => {
    const rateLimitResponse = limiter.apply(request)
    if (rateLimitResponse) {
      return rateLimitResponse
    }

    return handler(request)
  }
}
