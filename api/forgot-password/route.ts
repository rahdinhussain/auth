import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { createAuthService } from "../../services/auth.service"
import { authRateLimiter } from "../../middleware/rate-limit"

const ForgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
})

export async function POST(request: NextRequest) {
  // Rate limiting
  const rateLimitResponse = authRateLimiter.apply(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  try {
    const body = await request.json()

    // Validate input
    const validation = ForgotPasswordSchema.safeParse(body)
    if (!validation.success) {
      const firstError = validation.error.issues[0]
      return NextResponse.json(
        { error: firstError?.message || "Invalid input" },
        { status: 400 }
      )
    }

    const { email } = validation.data
    const authService = createAuthService()

    // Request password reset
    const result = await authService.requestPasswordReset(email)

    // Always return success to prevent email enumeration
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Forgot password error:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    )
  }
}
