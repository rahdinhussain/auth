import { NextResponse, type NextRequest } from "next/server"
import { jwtVerify } from "jose"

// ============================================================================
// MIDDLEWARE CONFIGURATION
// ============================================================================

export type MiddlewareConfig = {
  /**
   * JWT secret for token verification
   */
  jwtSecret: string
  /**
   * Cookie name for access token
   * @default "auth-token"
   */
  cookieName?: string
  /**
   * Routes that don't require authentication
   */
  publicRoutes?: string[]
  /**
   * Routes that should redirect to dashboard if authenticated (e.g., login, signup)
   */
  authRoutes?: string[]
  /**
   * Where to redirect unauthenticated users
   * @default "/login"
   */
  loginUrl?: string
  /**
   * Where to redirect authenticated users from auth pages
   * @default "/dashboard"
   */
  dashboardUrl?: string
  /**
   * API routes that don't require authentication
   */
  publicApiRoutes?: string[]
  /**
   * Whether to add security headers
   * @default true
   */
  addSecurityHeaders?: boolean
}

// ============================================================================
// DEFAULT CONFIGURATION
// ============================================================================

const defaultConfig: Partial<MiddlewareConfig> = {
  cookieName: "auth-token",
  publicRoutes: [
    "/",
    "/features",
    "/pricing",
    "/about",
    "/contact",
    "/blog",
    "/docs",
    "/privacy",
    "/terms",
  ],
  authRoutes: ["/login", "/signup", "/forgot-password", "/reset-password"],
  loginUrl: "/login",
  dashboardUrl: "/dashboard",
  publicApiRoutes: [
    "/api/auth/login",
    "/api/auth/signup",
    "/api/auth/verify-otp",
    "/api/auth/resend-otp",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
    "/api/auth/oauth",
    "/api/auth/callback",
    "/api/health",
  ],
  addSecurityHeaders: true,
}

// ============================================================================
// ROUTE MATCHING HELPERS
// ============================================================================

function isRouteMatch(pathname: string, routes: string[]): boolean {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  )
}

// ============================================================================
// SECURITY HEADERS
// ============================================================================

function addSecurityHeaders(response: NextResponse): NextResponse {
  // Prevent clickjacking
  response.headers.set("X-Frame-Options", "DENY")

  // Prevent MIME type sniffing
  response.headers.set("X-Content-Type-Options", "nosniff")

  // Control referrer information
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")

  // Prevent XSS attacks (legacy, but still useful)
  response.headers.set("X-XSS-Protection", "1; mode=block")

  // DNS prefetch control
  response.headers.set("X-DNS-Prefetch-Control", "on")

  // Strict Transport Security (only in production)
  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    )
  }

  return response
}

// ============================================================================
// CREATE MIDDLEWARE
// ============================================================================

/**
 * Create a Next.js middleware function for authentication
 */
export function createAuthMiddleware(config: MiddlewareConfig) {
  const mergedConfig = { ...defaultConfig, ...config }
  const jwtSecret = new TextEncoder().encode(config.jwtSecret)

  return async function middleware(request: NextRequest): Promise<NextResponse> {
    const { pathname } = request.nextUrl

    // Skip middleware for static files and Next.js internals
    if (
      pathname.startsWith("/_next") ||
      pathname.startsWith("/favicon") ||
      pathname.includes(".")
    ) {
      return NextResponse.next()
    }

    let response = NextResponse.next({
      request: {
        headers: request.headers,
      },
    })

    // Get access token from cookies
    const accessToken = request.cookies.get(mergedConfig.cookieName!)?.value

    // Verify token
    let isAuthenticated = false
    let userId: string | null = null

    if (accessToken) {
      try {
        const { payload } = await jwtVerify(accessToken, jwtSecret)
        isAuthenticated = true
        userId = payload.userId as string
      } catch {
        // Token is invalid or expired
        isAuthenticated = false
      }
    }

    // Handle public routes
    if (isRouteMatch(pathname, mergedConfig.publicRoutes!)) {
      // If authenticated and on auth page, redirect to dashboard
      if (isAuthenticated && isRouteMatch(pathname, mergedConfig.authRoutes!)) {
        return NextResponse.redirect(
          new URL(mergedConfig.dashboardUrl!, request.url)
        )
      }
      return mergedConfig.addSecurityHeaders
        ? addSecurityHeaders(response)
        : response
    }

    // Handle public API routes
    if (isRouteMatch(pathname, mergedConfig.publicApiRoutes!)) {
      return response
    }

    // Handle protected routes
    if (!isAuthenticated) {
      // API routes return 401
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: "Unauthorized", code: "UNAUTHORIZED" },
          { status: 401 }
        )
      }

      // Other routes redirect to login
      const redirectUrl = new URL(mergedConfig.loginUrl!, request.url)
      if (pathname !== "/" && pathname !== mergedConfig.dashboardUrl) {
        redirectUrl.searchParams.set("redirect", pathname)
      }
      return NextResponse.redirect(redirectUrl)
    }

    // Add user ID to request headers for API routes
    if (userId && pathname.startsWith("/api/")) {
      response.headers.set("X-User-Id", userId)
    }

    // User is authenticated, add security headers and continue
    return mergedConfig.addSecurityHeaders
      ? addSecurityHeaders(response)
      : response
  }
}

// ============================================================================
// MIDDLEWARE MATCHER HELPER
// ============================================================================

/**
 * Generate middleware config matcher for Next.js
 */
export function getMiddlewareMatcher(): string[] {
  return [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ]
}

// ============================================================================
// HOC FOR API ROUTES
// ============================================================================

type AuthenticatedHandler = (
  request: NextRequest,
  context: { userId: string; params?: Promise<Record<string, string>> }
) => Promise<NextResponse>

/**
 * Higher-order function to protect API routes
 * Simplified version that checks for user ID in headers (set by middleware)
 */
export function withAuth(handler: AuthenticatedHandler) {
  return async (
    request: NextRequest,
    context?: { params?: Promise<Record<string, string>> }
  ): Promise<NextResponse> => {
    const userId = request.headers.get("X-User-Id")

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized", code: "UNAUTHORIZED" },
        { status: 401 }
      )
    }

    return handler(request, { userId, params: context?.params })
  }
}
