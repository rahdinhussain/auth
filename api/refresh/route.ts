import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createSessionService } from "../../services/session.service"
import { getAuthConfig } from "../../config"

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies()
    const refreshToken = cookieStore.get("auth-refresh-token")?.value

    if (!refreshToken) {
      return NextResponse.json(
        { error: "No refresh token" },
        { status: 401 }
      )
    }

    const config = getAuthConfig()
    const sessionService = createSessionService()

    // Refresh tokens
    const tokens = await sessionService.refreshTokens(refreshToken)

    if (!tokens) {
      // Clear invalid cookies
      cookieStore.delete(config.session.cookieName)
      cookieStore.delete("auth-refresh-token")

      return NextResponse.json(
        { error: "Invalid refresh token" },
        { status: 401 }
      )
    }

    // Set new cookies
    const cookieOptions = sessionService.getCookieOptions()

    cookieStore.set(cookieOptions.name, tokens.accessToken, {
      httpOnly: cookieOptions.httpOnly,
      secure: cookieOptions.secure,
      sameSite: cookieOptions.sameSite,
      path: cookieOptions.path,
      maxAge: 15 * 60, // 15 minutes for access token
    })

    cookieStore.set("auth-refresh-token", tokens.refreshToken, {
      httpOnly: true,
      secure: cookieOptions.secure,
      sameSite: cookieOptions.sameSite,
      path: "/",
      maxAge: cookieOptions.maxAge,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Refresh error:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    )
  }
}
