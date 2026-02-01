import { NextRequest, NextResponse } from "next/server"
import { createAuthService } from "../../services/auth.service"
import { VerifyOTPInputSchema } from "../../types"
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
    const validation = VerifyOTPInputSchema.safeParse(body)
    if (!validation.success) {
      const firstError = validation.error.issues[0]
      return NextResponse.json(
        { error: firstError?.message || "Invalid input" },
        { status: 400 }
      )
    }

    const { email, code, type } = validation.data
    const authService = createAuthService()

    // Verify based on type
    if (type === "email_verification") {
      const result = await authService.verifyEmail(email, code)

      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }

      return NextResponse.json({
        success: true,
        user: result.user,
      })
    }

    // For other types, return generic success
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Verify OTP error:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    )
  }
}
