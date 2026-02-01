"use client"

import { useState, useEffect, useRef, type FormEvent } from "react"
import { useAuth } from "../client/auth-provider"

// ============================================================================
// TYPES
// ============================================================================

export type VerifyOTPPageProps = {
  /**
   * Email to verify (from URL or state)
   */
  email?: string
  /**
   * Type of OTP verification
   */
  type?: "email_verification" | "password_reset" | "login"
  /**
   * Called after successful verification
   */
  onSuccess?: () => void
  /**
   * URL to redirect to after verification
   */
  redirectTo?: string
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
// VERIFY OTP PAGE COMPONENT
// ============================================================================

export function VerifyOTPPage({
  email: initialEmail,
  type = "email_verification",
  onSuccess,
  redirectTo = "/dashboard",
  className = "",
  logo,
}: VerifyOTPPageProps) {
  const { verifyEmail, resendVerification } = useAuth()

  const [email, setEmail] = useState(initialEmail || "")
  const [code, setCode] = useState(["", "", "", "", "", ""])
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)

  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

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

  // Cooldown timer
  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [cooldown])

  const handleCodeChange = (index: number, value: string) => {
    // Only allow digits
    if (!/^\d*$/.test(value)) return

    const newCode = [...code]
    newCode[index] = value.slice(-1) // Only keep last character

    setCode(newCode)
    setError(null)

    // Move to next input
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }

    // Auto-submit when complete
    if (newCode.every((digit) => digit !== "") && newCode.join("").length === 6) {
      handleSubmit(undefined, newCode.join(""))
    }
  }

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6)
    
    if (pasted.length === 6) {
      const newCode = pasted.split("")
      setCode(newCode)
      inputRefs.current[5]?.focus()
      handleSubmit(undefined, pasted)
    }
  }

  const handleSubmit = async (e?: FormEvent, codeOverride?: string) => {
    e?.preventDefault()
    
    const verificationCode = codeOverride || code.join("")
    
    if (verificationCode.length !== 6) {
      setError("Please enter the 6-digit code")
      return
    }

    setIsLoading(true)
    setError(null)

    const result = await verifyEmail(verificationCode)

    if (!result.success) {
      setError(result.error || "Verification failed")
      setIsLoading(false)
      return
    }

    if (onSuccess) {
      onSuccess()
    } else if (typeof window !== "undefined") {
      window.location.href = redirectTo
    }
  }

  const handleResend = async () => {
    if (cooldown > 0) return

    setIsResending(true)
    setError(null)
    setSuccess(null)

    const result = await resendVerification()

    if (!result.success) {
      setError(result.error || "Failed to resend code")
    } else {
      setSuccess("A new code has been sent to your email")
      setCooldown(60) // 60 second cooldown
    }

    setIsResending(false)
  }

  const getTitle = () => {
    switch (type) {
      case "email_verification":
        return "Verify your email"
      case "password_reset":
        return "Reset your password"
      case "login":
        return "Enter login code"
      default:
        return "Enter verification code"
    }
  }

  const getDescription = () => {
    switch (type) {
      case "email_verification":
        return `We sent a verification code to ${email || "your email"}`
      case "password_reset":
        return `Enter the code we sent to ${email || "your email"}`
      case "login":
        return `Enter the login code we sent to ${email || "your email"}`
      default:
        return "Enter the 6-digit code"
    }
  }

  return (
    <div className={`min-h-screen flex items-center justify-center px-4 ${className}`}>
      <div className="w-full max-w-md space-y-8">
        {/* Logo */}
        {logo && <div className="flex justify-center">{logo}</div>}

        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">{getTitle()}</h1>
          <p className="text-gray-500">{getDescription()}</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Error message */}
          {error && (
            <div className="p-3 text-sm text-red-600 bg-red-50 rounded-md border border-red-200">
              {error}
            </div>
          )}

          {/* Success message */}
          {success && (
            <div className="p-3 text-sm text-green-600 bg-green-50 rounded-md border border-green-200">
              {success}
            </div>
          )}

          {/* OTP Input */}
          <div className="flex justify-center gap-2">
            {code.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el
                }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleCodeChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={handlePaste}
                className="w-12 h-14 text-center text-2xl font-bold border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isLoading}
              />
            ))}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading || code.some((d) => !d)}
            className="w-full py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? "Verifying..." : "Verify"}
          </button>
        </form>

        {/* Resend */}
        <div className="text-center">
          <p className="text-sm text-gray-500">
            Didn&apos;t receive the code?{" "}
            <button
              type="button"
              onClick={handleResend}
              disabled={isResending || cooldown > 0}
              className="text-blue-600 hover:text-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isResending
                ? "Sending..."
                : cooldown > 0
                  ? `Resend in ${cooldown}s`
                  : "Resend code"}
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}

export default VerifyOTPPage
