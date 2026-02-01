"use client"

import { useState, useEffect, type FormEvent } from "react"
import { useAuth } from "../client/auth-provider"

// ============================================================================
// TYPES
// ============================================================================

export type ResetPasswordPageProps = {
  /**
   * Email from URL or state
   */
  email?: string
  /**
   * Called after successful password reset
   */
  onSuccess?: () => void
  /**
   * URL to redirect to after reset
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
// RESET PASSWORD PAGE COMPONENT
// ============================================================================

export function ResetPasswordPage({
  email: initialEmail,
  onSuccess,
  redirectTo = "/login",
  loginUrl = "/login",
  className = "",
  logo,
}: ResetPasswordPageProps) {
  const { resetPassword } = useAuth()

  const [email, setEmail] = useState(initialEmail || "")
  const [code, setCode] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  // Get email from URL if not provided
  useEffect(() => {
    if (typeof window !== "undefined" && !initialEmail) {
      const params = new URLSearchParams(window.location.search)
      const emailParam = params.get("email")
      if (emailParam) {
        setEmail(emailParam)
      }
    }
  }, [initialEmail])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    // Validate passwords match
    if (password !== confirmPassword) {
      setError("Passwords do not match")
      setIsLoading(false)
      return
    }

    // Validate password length
    if (password.length < 8) {
      setError("Password must be at least 8 characters")
      setIsLoading(false)
      return
    }

    const result = await resetPassword(code, password)

    if (!result.success) {
      setError(result.error || "Failed to reset password")
      setIsLoading(false)
      return
    }

    setSuccess(true)

    if (onSuccess) {
      onSuccess()
    } else if (typeof window !== "undefined") {
      setTimeout(() => {
        window.location.href = redirectTo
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
            <h1 className="text-2xl font-bold tracking-tight">Password reset!</h1>
            <p className="text-gray-500">
              Your password has been successfully reset. You can now sign in with your new password.
            </p>
          </div>

          {/* Login link */}
          <a
            href={loginUrl}
            className="inline-block py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            Sign in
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
          <h1 className="text-2xl font-bold tracking-tight">Reset your password</h1>
          <p className="text-gray-500">
            Enter the code we sent to {email || "your email"} and create a new password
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

          {/* Code */}
          <div className="space-y-2">
            <label htmlFor="code" className="block text-sm font-medium">
              Reset Code
            </label>
            <input
              id="code"
              type="text"
              placeholder="Enter 6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 tracking-widest text-center text-lg"
              required
              maxLength={6}
              inputMode="numeric"
            />
          </div>

          {/* New Password */}
          <div className="space-y-2">
            <label htmlFor="password" className="block text-sm font-medium">
              New Password
            </label>
            <input
              id="password"
              type="password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </div>

          {/* Confirm Password */}
          <div className="space-y-2">
            <label htmlFor="confirmPassword" className="block text-sm font-medium">
              Confirm New Password
            </label>
            <input
              id="confirmPassword"
              type="password"
              placeholder="Confirm your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading || code.length !== 6}
            className="w-full py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? "Resetting..." : "Reset password"}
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

export default ResetPasswordPage
