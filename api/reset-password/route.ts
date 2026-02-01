import { NextRequest, NextResponse } from "next/server"
import { createAuthService } from "../../services/auth.service"
import { ResetPasswordInputSchema } from "../../types"
import { strictRateLimiter } from "../../middleware/rate-limit"

export async function POST(request: NextRequest) {
  // Rate limiting
  const rateLimitResponse = strictRateLimiter.apply(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  try {
    const body = await request.json()

    // Validate input
    const validation = ResetPasswordInputSchema.safeParse(body)
    if (!validation.success) {
      const firstError = validation.error.issues[0]
      return NextResponse.json(
        { error: firstError?.message || "Invalid input" },
        { status: 400 }
      )
    }

    const { email, code, newPassword } = validation.data
    const authService = createAuthService()

    // Reset password
    const result = await authService.resetPassword(email, code, newPassword)

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Reset password error:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    )
  }
}
