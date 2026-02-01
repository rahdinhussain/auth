import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createAuthService } from "../../services/auth.service"
import { getAuthConfig } from "../../config"

export async function POST(request: NextRequest) {
  try {
    const config = getAuthConfig()
    const cookieStore = await cookies()

    // Get refresh token
    const refreshToken = cookieStore.get("auth-refresh-token")?.value

    // Invalidate session if refresh token exists
    if (refreshToken) {
      const authService = createAuthService()
      await authService.signOut(refreshToken)
    }

    // Clear cookies
    cookieStore.delete(config.session.cookieName)
    cookieStore.delete("auth-refresh-token")

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Logout error:", error)
    
    // Still clear cookies even if there's an error
    const cookieStore = await cookies()
    const config = getAuthConfig()
    
    cookieStore.delete(config.session.cookieName)
    cookieStore.delete("auth-refresh-token")

    return NextResponse.json({ success: true })
  }
}
