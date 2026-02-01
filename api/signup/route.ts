import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createAuthService } from "../../services/auth.service"
import { createSessionService } from "../../services/session.service"
import { createWorkspaceService } from "../../workspace/workspace.service"
import { getAuthConfig } from "../../config"
import { SignUpInputSchema } from "../../types"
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
    const validation = SignUpInputSchema.safeParse(body)
    if (!validation.success) {
      const firstError = validation.error.issues[0]
      return NextResponse.json(
        { error: firstError?.message || "Invalid input" },
        { status: 400 }
      )
    }

    const { email, password, name } = validation.data
    const config = getAuthConfig()
    const authService = createAuthService()
    const sessionService = createSessionService()

    // Sign up
    const result = await authService.signUp({ email, password, name })

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    // Create default workspace if enabled
    if (config.workspace?.enabled && config.workspace?.autoCreateOnSignup && result.user) {
      try {
        const workspaceService = createWorkspaceService()
        await workspaceService.createDefaultWorkspace(result.user.id, name)
      } catch (wsError) {
        console.error("Failed to create default workspace:", wsError)
        // Don't fail signup if workspace creation fails
      }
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
    console.error("Signup error:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    )
  }
}
