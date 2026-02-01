import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createAuthService } from "../../services/auth.service"
import { createSessionService } from "../../services/session.service"
import { getAuthConfig } from "../../config"
import { SignInInputSchema } from "../../types"
import { authRateLimiter } from "../../middleware/rate-limit"

export async function POST(request: NextRequest) {
  // Rate limiting
  const rateLimitResponse = authRateLimiter.apply(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  try {
    const body = await request.json()

    // Validate input
    const validation = SignInInputSchema.safeParse(body)
    if (!validation.success) {
      const firstError = validation.error.issues[0]
      return NextResponse.json(
        { error: firstError?.message || "Invalid input" },
        { status: 400 }
      )
    }

    const { email, password } = validation.data
    const config = getAuthConfig()
    const authService = createAuthService()
    const sessionService = createSessionService()

    // Get request info for session
    const userAgent = request.headers.get("user-agent") || undefined
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      undefined

    // Sign in
    const result = await authService.signIn(
      { email, password },
      { userAgent, ipAddress: ip }
    )

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 401 })
    }

    // Set cookies
    const cookieStore = await cookies()
    const cookieOptions = sessionService.getCookieOptions()

    if (result.tokens) {
      // Set access token cookie
      cookieStore.set(cookieOptions.name, result.tokens.accessToken, {
        httpOnly: cookieOptions.httpOnly,
        secure: cookieOptions.secure,
        sameSite: cookieOptions.sameSite,
        path: cookieOptions.path,
        maxAge: 15 * 60, // 15 minutes for access token
      })

      // Set refresh token cookie
      cookieStore.set("auth-refresh-token", result.tokens.refreshToken, {
        httpOnly: true,
        secure: cookieOptions.secure,
        sameSite: cookieOptions.sameSite,
        path: "/",
        maxAge: cookieOptions.maxAge,
      })
    }

    return NextResponse.json({
      success: true,
      user: result.user,
      requiresVerification: result.requiresVerification,
    })
  } catch (error) {
    console.error("Login error:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    )
  }
}
