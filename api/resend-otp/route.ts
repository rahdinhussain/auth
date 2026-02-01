import { NextRequest, NextResponse } from "next/server"
import { createAuthService } from "../../services/auth.service"
import { ResendOTPInputSchema } from "../../types"
import { otpRateLimiter } from "../../middleware/rate-limit"

export async function POST(request: NextRequest) {
  // Rate limiting
  const rateLimitResponse = otpRateLimiter.apply(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  try {
    const body = await request.json()

    // Validate input
    const validation = ResendOTPInputSchema.safeParse(body)
    if (!validation.success) {
      const firstError = validation.error.issues[0]
      return NextResponse.json(
        { error: firstError?.message || "Invalid input" },
        { status: 400 }
      )
    }

    const { email, type } = validation.data
    const authService = createAuthService()

    // Resend based on type
    if (type === "email_verification") {
      const result = await authService.resendVerificationEmail(email)

      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }

      return NextResponse.json({ success: true })
    }

    // For password reset, use requestPasswordReset
    if (type === "password_reset") {
      const result = await authService.requestPasswordReset(email)

      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }

      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Resend OTP error:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    )
  }
}
