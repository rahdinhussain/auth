import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { jwtVerify } from "jose"
import { getAdapter } from "../adapters"
import { getAuthConfig } from "../config"
import type { User, Workspace, WorkspaceRole, ApiError } from "../types"

// ============================================================================
// TYPES
// ============================================================================

export type AuthenticatedContext = {
  user: User
  workspaceId: string | null
}

export type WorkspaceContext = {
  user: User
  workspace: Workspace
  role: WorkspaceRole
}

// ============================================================================
// GET AUTHENTICATED USER
// ============================================================================

/**
 * Get the current authenticated user from the request
 * Returns null if not authenticated
 */
export async function getAuthenticatedUser(): Promise<User | null> {
  try {
    const config = getAuthConfig()
    const cookieStore = await cookies()
    const accessToken = cookieStore.get(config.session.cookieName)?.value

    if (!accessToken) {
      return null
    }

    // Verify JWT
    const jwtSecret = new TextEncoder().encode(config.session.jwtSecret)
    const { payload } = await jwtVerify(accessToken, jwtSecret)

    const userId = payload.userId as string
    if (!userId) {
      return null
    }

    // Get user from database
    const adapter = getAdapter()
    const user = await adapter.getUserById(userId)

    return user
  } catch (error) {
    console.error("Error getting authenticated user:", error)
    return null
  }
}

// ============================================================================
// REQUIRE API AUTH
// ============================================================================

/**
 * Require authentication for an API route
 * Returns the user and workspace ID from the request
 * Throws an error response if not authenticated
 */
export async function requireApiAuth(
  request: NextRequest
): Promise<AuthenticatedContext | NextResponse<ApiError>> {
  const user = await getAuthenticatedUser()

  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401 }
    )
  }

  // Get workspace ID from header
  const workspaceId = request.headers.get("X-Workspace-Id") || null

  return { user, workspaceId }
}

// ============================================================================
// REQUIRE WORKSPACE API AUTH
// ============================================================================

/**
 * Require authentication and workspace context for an API route
 * Returns the user, workspace, and role
 * Throws an error response if not authenticated or not a workspace member
 */
export async function requireWorkspaceApiAuth(
  request: NextRequest,
  requiredRoles?: WorkspaceRole[]
): Promise<WorkspaceContext | NextResponse<ApiError>> {
  const authResult = await requireApiAuth(request)

  if (authResult instanceof NextResponse) {
    return authResult
  }

  const { user, workspaceId } = authResult

  if (!workspaceId) {
    return NextResponse.json(
      { error: "Workspace ID required", code: "WORKSPACE_REQUIRED" },
      { status: 400 }
    )
  }

  const adapter = getAdapter()

  // Check if adapter supports workspaces
  if (!adapter.getWorkspaceMember) {
    return NextResponse.json(
      { error: "Workspace features not enabled", code: "WORKSPACE_DISABLED" },
      { status: 400 }
    )
  }

  // Get workspace membership
  const member = await adapter.getWorkspaceMember(workspaceId, user.id)

  if (!member) {
    return NextResponse.json(
      { error: "Access denied to this workspace", code: "FORBIDDEN" },
      { status: 403 }
    )
  }

  // Get workspace
  const workspace = await adapter.getWorkspaceById!(workspaceId)

  if (!workspace) {
    return NextResponse.json(
      { error: "Workspace not found", code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  // Check required roles
  if (requiredRoles && !requiredRoles.includes(member.role)) {
    return NextResponse.json(
      {
        error: `Insufficient permissions. Required: ${requiredRoles.join(" or ")}`,
        code: "INSUFFICIENT_PERMISSIONS",
      },
      { status: 403 }
    )
  }

  return {
    user,
    workspace,
    role: member.role,
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Helper to check if a result is an error response
 */
export function isApiError(
  result: AuthenticatedContext | WorkspaceContext | NextResponse<ApiError>
): result is NextResponse<ApiError> {
  return result instanceof NextResponse
}

/**
 * Create a standardized error response
 */
export function apiError(
  message: string,
  status: number = 500,
  code?: string,
  details?: unknown
): NextResponse<ApiError> {
  return NextResponse.json(
    {
      error: message,
      code: code || getDefaultErrorCode(status),
      details,
    },
    { status }
  )
}

function getDefaultErrorCode(status: number): string {
  switch (status) {
    case 400:
      return "BAD_REQUEST"
    case 401:
      return "UNAUTHORIZED"
    case 403:
      return "FORBIDDEN"
    case 404:
      return "NOT_FOUND"
    case 409:
      return "CONFLICT"
    case 429:
      return "RATE_LIMITED"
    default:
      return "INTERNAL_ERROR"
  }
}

/**
 * Create a standardized success response
 */
export function apiSuccess<T>(data: T, status: number = 200): NextResponse<T> {
  return NextResponse.json(data, { status })
}

// ============================================================================
// RATE LIMITING
// ============================================================================

// Simple in-memory rate limiter (for production, use Redis)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()

/**
 * Check rate limit for a key (IP address, user ID, etc.)
 * Returns true if allowed, false if rate limited
 */
export function checkRateLimit(
  key: string,
  limit: number = 100,
  windowMs: number = 60000
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now()
  const record = rateLimitMap.get(key)

  // Clean up expired entries periodically
  if (Math.random() < 0.01) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (v.resetAt < now) {
        rateLimitMap.delete(k)
      }
    }
  }

  if (!record || record.resetAt < now) {
    // New window
    const newRecord = { count: 1, resetAt: now + windowMs }
    rateLimitMap.set(key, newRecord)
    return { allowed: true, remaining: limit - 1, resetAt: newRecord.resetAt }
  }

  if (record.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: record.resetAt }
  }

  record.count++
  return { allowed: true, remaining: limit - record.count, resetAt: record.resetAt }
}

/**
 * Get rate limit key from request
 */
export function getRateLimitKey(request: NextRequest, userId?: string): string {
  if (userId) {
    return `user:${userId}`
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"

  return `ip:${ip}`
}

/**
 * Apply rate limiting to a request
 * Returns an error response if rate limited, otherwise null
 */
export function applyRateLimit(
  request: NextRequest,
  userId?: string,
  limit: number = 100,
  windowMs: number = 60000
): NextResponse<ApiError> | null {
  const key = getRateLimitKey(request, userId)
  const { allowed, resetAt } = checkRateLimit(key, limit, windowMs)

  if (!allowed) {
    const response = NextResponse.json(
      { error: "Too many requests", code: "RATE_LIMITED" },
      { status: 429 }
    )
    response.headers.set("X-RateLimit-Limit", limit.toString())
    response.headers.set("X-RateLimit-Remaining", "0")
    response.headers.set(
      "X-RateLimit-Reset",
      Math.ceil(resetAt / 1000).toString()
    )
    response.headers.set(
      "Retry-After",
      Math.ceil((resetAt - Date.now()) / 1000).toString()
    )
    return response
  }

  return null
}

// ============================================================================
// API HANDLER WRAPPER
// ============================================================================

/**
 * Wrap an API handler with error handling and optional auth
 */
export function withApiHandler<T>(
  handler: (
    request: NextRequest,
    context?: { params: Promise<Record<string, string>> }
  ) => Promise<NextResponse<T>>
) {
  return async (
    request: NextRequest,
    context?: { params: Promise<Record<string, string>> }
  ): Promise<NextResponse<T | ApiError>> => {
    try {
      return await handler(request, context)
    } catch (error) {
      console.error("API Error:", error)

      if (error instanceof Error) {
        // Check for known error types
        if (error.message === "Unauthorized") {
          return apiError("Unauthorized", 401)
        }
        if (error.message.startsWith("Forbidden")) {
          return apiError(error.message, 403)
        }

        return apiError(
          process.env.NODE_ENV === "production"
            ? "Internal server error"
            : error.message,
          500
        )
      }

      return apiError("Internal server error", 500)
    }
  }
}
