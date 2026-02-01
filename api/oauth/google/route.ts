import { NextRequest, NextResponse } from "next/server"
import { createOAuthService } from "../../../services/oauth.service"
import { getAuthConfig } from "../../../config"

export async function GET(request: NextRequest) {
  try {
    const config = getAuthConfig()

    if (!config.oauth?.google) {
      return NextResponse.json(
        { error: "Google OAuth is not configured" },
        { status: 400 }
      )
    }

    const oauthService = createOAuthService()

    // Get redirect URL from query params
    const { searchParams } = new URL(request.url)
    const redirectTo = searchParams.get("redirect") || undefined

    // Generate state with redirect URL
    const state = oauthService.encodeState(redirectTo)

    // Get authorization URL
    const authUrl = oauthService.getGoogleAuthUrl(state)

    // Redirect to Google
    return NextResponse.redirect(authUrl)
  } catch (error) {
    console.error("Google OAuth error:", error)
    return NextResponse.redirect(
      new URL("/login?error=oauth_error", request.url)
    )
  }
}
