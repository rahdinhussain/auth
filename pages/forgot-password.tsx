"use client"

import { useState, type FormEvent } from "react"
import { useAuth } from "../client/auth-provider"

// ============================================================================
// TYPES
// ============================================================================

export type ForgotPasswordPageProps = {
  /**
   * Called after reset email is sent
   */
  onSuccess?: (email: string) => void
  /**
   * URL to redirect to after sending reset email
   */
  redirectTo?: string
  /**
   * URL for login page
   */
  loginUrl?: string
  /**
   * Custom styles
   */
  className?: string
  /**
   * Logo component
   */
  logo?: React.ReactNode
}

// ============================================================================
// FORGOT PASSWORD PAGE COMPONENT
// ============================================================================

export function ForgotPasswordPage({
  onSuccess,
  redirectTo = "/reset-password",
  loginUrl = "/login",
  className = "",
  logo,
}: ForgotPasswordPageProps) {
  const { requestPasswordReset } = useAuth()

  const [email, setEmail] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    const result = await requestPasswordReset(email)

    if (!result.success) {
      setError(result.error || "Failed to send reset email")
      setIsLoading(false)
      return
    }

    setSuccess(true)

    if (onSuccess) {
      onSuccess(email)
    } else if (typeof window !== "undefined" && redirectTo) {
      setTimeout(() => {
        window.location.href = `${redirectTo}?email=${encodeURIComponent(email)}`
      }, 2000)
    }
  }

  if (success) {
    return (
      <div className={`min-h-screen flex items-center justify-center px-4 ${className}`}>
        <div className="w-full max-w-md space-y-8 text-center">
          {/* Logo */}
          {logo && <div className="flex justify-center">{logo}</div>}

          {/* Success Icon */}
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <svg
                className="w-8 h-8 text-green-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
          </div>

          {/* Success Message */}
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight">Check your email</h1>
            <p className="text-gray-500">
              We&apos;ve sent a password reset code to <strong>{email}</strong>
            </p>
          </div>

          {/* Back to login */}
          <a
            href={loginUrl}
            className="inline-block text-blue-600 hover:text-blue-500"
          >
            Back to login
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className={`min-h-screen flex items-center justify-center px-4 ${className}`}>
      <div className="w-full max-w-md space-y-8">
        {/* Logo */}
        {logo && <div className="flex justify-center">{logo}</div>}

        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">Forgot password?</h1>
          <p className="text-gray-500">
            Enter your email and we&apos;ll send you a reset code
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Error message */}
          {error && (
            <div className="p-3 text-sm text-red-600 bg-red-50 rounded-md border border-red-200">
              {error}
            </div>
          )}

          {/* Email */}
          <div className="space-y-2">
            <label htmlFor="email" className="block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              autoComplete="email"
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? "Sending..." : "Send reset code"}
          </button>
        </form>

        {/* Login link */}
        <p className="text-center text-sm text-gray-500">
          Remember your password?{" "}
          <a href={loginUrl} className="text-blue-600 hover:text-blue-500">
            Sign in
          </a>
        </p>
      </div>
    </div>
  )
}

export default ForgotPasswordPage
