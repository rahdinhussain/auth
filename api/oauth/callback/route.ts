import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createOAuthService } from "../../../services/oauth.service"
import { createSessionService } from "../../../services/session.service"
import { createWorkspaceService } from "../../../workspace/workspace.service"
import { getAuthConfig } from "../../../config"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const code = searchParams.get("code")
    const state = searchParams.get("state")
    const error = searchParams.get("error")

    if (error) {
      console.error("OAuth error:", error)
      return NextResponse.redirect(
        new URL(`/login?error=${encodeURIComponent(error)}`, request.url)
      )
    }

    if (!code) {
      return NextResponse.redirect(
        new URL("/login?error=no_code", request.url)
      )
    }

    const config = getAuthConfig()
    const oauthService = createOAuthService()
    const sessionService = createSessionService()

    // Decode state to get redirect URL
    let redirectTo = config.routes?.afterLogin || "/dashboard"
    if (state) {
      const decoded = oauthService.decodeState(state)
      if (decoded.redirectTo) {
        redirectTo = decoded.redirectTo
      }
    }

    // Get request info for session
    const userAgent = request.headers.get("user-agent") || undefined
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      undefined

    // Sign in with Google
    const result = await oauthService.signInWithGoogle(code, {
      userAgent,
      ipAddress: ip,
    })

    // Create default workspace if this is a new user and workspaces are enabled
    if (
      result.isNewUser &&
      config.workspace?.enabled &&
      config.workspace?.autoCreateOnSignup
    ) {
      try {
        const workspaceService = createWorkspaceService()
        await workspaceService.createDefaultWorkspace(
          result.user.id,
          result.user.name || undefined
        )
      } catch (wsError) {
        console.error("Failed to create default workspace:", wsError)
      }
    }

    // Set cookies
    const cookieStore = await cookies()
    const cookieOptions = sessionService.getCookieOptions()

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

    // Redirect to destination
    return NextResponse.redirect(new URL(redirectTo, request.url))
  } catch (error) {
    console.error("OAuth callback error:", error)
    return NextResponse.redirect(
      new URL("/login?error=oauth_failed", request.url)
    )
  }
}
