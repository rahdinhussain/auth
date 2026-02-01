import type { DatabaseAdapter } from "../adapters/types"
import { getAdapter } from "../adapters"
import { getAuthConfig, type AuthConfig, type OTPConfig } from "../config"
import type { OTP, OTPType } from "../types"

// ============================================================================
// OTP SERVICE
// ============================================================================

export class OTPService {
  private adapter: DatabaseAdapter
  private config: OTPConfig

  constructor(adapter: DatabaseAdapter, config: OTPConfig) {
    this.adapter = adapter
    this.config = config
  }

  // -------------------------------------------------------------------------
  // OTP GENERATION
  // -------------------------------------------------------------------------

  /**
   * Generate a new OTP for a user
   */
  async generateOTP(userId: string, type: OTPType): Promise<OTP> {
    // Generate random code
    const code = this.generateCode()

    // Calculate expiry
    const expiresAt = new Date(
      Date.now() + this.config.expiryMinutes * 60 * 1000
    )

    // Delete any existing OTPs of this type for the user
    await this.adapter.deleteUserOTPs(userId, type)

    // Create new OTP
    const otp = await this.adapter.createOTP({
      userId,
      code,
      type,
      expiresAt,
    })

    return otp
  }

  /**
   * Generate a random numeric code
   */
  private generateCode(): string {
    const length = this.config.length
    const max = Math.pow(10, length)
    const min = Math.pow(10, length - 1)
    const code = Math.floor(Math.random() * (max - min) + min)
    return code.toString()
  }

  // -------------------------------------------------------------------------
  // OTP VERIFICATION
  // -------------------------------------------------------------------------

  /**
   * Verify an OTP code
   */
  async verifyOTP(
    userId: string,
    code: string,
    type: OTPType
  ): Promise<{ valid: boolean; error?: string }> {
    const otp = await this.adapter.getOTP(userId, type)

    if (!otp) {
      return {
        valid: false,
        error: "No verification code found. Please request a new one.",
      }
    }

    // Check expiry
    if (new Date(otp.expiresAt) < new Date()) {
      await this.adapter.deleteOTP(otp.id)
      return {
        valid: false,
        error: "Verification code has expired. Please request a new one.",
      }
    }

    // Check attempts
    if (otp.attempts >= this.config.maxAttempts) {
      await this.adapter.deleteOTP(otp.id)
      return {
        valid: false,
        error: "Too many failed attempts. Please request a new code.",
      }
    }

    // Verify code
    if (otp.code !== code) {
      await this.adapter.incrementOTPAttempts(otp.id)
      const remaining = this.config.maxAttempts - otp.attempts - 1
      return {
        valid: false,
        error: `Invalid code. ${remaining} attempt${remaining !== 1 ? "s" : ""} remaining.`,
      }
    }

    // Mark as verified and delete
    await this.adapter.markOTPVerified(otp.id)
    await this.adapter.deleteOTP(otp.id)

    return { valid: true }
  }

  /**
   * Verify OTP by code only (for password reset where user context might not be available)
   */
  async verifyOTPByCode(
    code: string,
    type: OTPType
  ): Promise<{ valid: boolean; userId?: string; error?: string }> {
    const otp = await this.adapter.getOTPByCode(code, type)

    if (!otp) {
      return {
        valid: false,
        error: "Invalid verification code.",
      }
    }

    // Check expiry
    if (new Date(otp.expiresAt) < new Date()) {
      await this.adapter.deleteOTP(otp.id)
      return {
        valid: false,
        error: "Verification code has expired. Please request a new one.",
      }
    }

    // Check attempts
    if (otp.attempts >= this.config.maxAttempts) {
      await this.adapter.deleteOTP(otp.id)
      return {
        valid: false,
        error: "Too many failed attempts. Please request a new code.",
      }
    }

    // Mark as verified and delete
    await this.adapter.markOTPVerified(otp.id)
    await this.adapter.deleteOTP(otp.id)

    return { valid: true, userId: otp.userId }
  }

  // -------------------------------------------------------------------------
  // RATE LIMITING
  // -------------------------------------------------------------------------

  /**
   * Check if user can request a new OTP (cooldown check)
   */
  async canResendOTP(userId: string, type: OTPType): Promise<boolean> {
    const existingOTP = await this.adapter.getOTP(userId, type)

    if (!existingOTP) {
      return true
    }

    // Check if cooldown has passed
    const createdAt = new Date(existingOTP.createdAt).getTime()
    const cooldownMs = this.config.resendCooldownSeconds * 1000
    const now = Date.now()

    return now - createdAt >= cooldownMs
  }

  /**
   * Get time remaining until resend is allowed
   */
  async getResendCooldown(userId: string, type: OTPType): Promise<number> {
    const existingOTP = await this.adapter.getOTP(userId, type)

    if (!existingOTP) {
      return 0
    }

    const createdAt = new Date(existingOTP.createdAt).getTime()
    const cooldownMs = this.config.resendCooldownSeconds * 1000
    const now = Date.now()
    const remaining = Math.max(0, cooldownMs - (now - createdAt))

    return Math.ceil(remaining / 1000)
  }

  // -------------------------------------------------------------------------
  // CLEANUP
  // -------------------------------------------------------------------------

  /**
   * Clean up expired OTPs
   */
  async cleanupExpiredOTPs(): Promise<number> {
    return this.adapter.deleteExpiredOTPs()
  }
}

// ============================================================================
// FACTORY
// ============================================================================

let otpServiceInstance: OTPService | null = null

/**
 * Create an OTPService instance
 */
export function createOTPService(
  adapter?: DatabaseAdapter,
  config?: AuthConfig
): OTPService {
  const resolvedAdapter = adapter || getAdapter()
  const resolvedConfig = config || getAuthConfig()

  const otpConfig: OTPConfig = resolvedConfig.otp || {
    length: 6,
    expiryMinutes: 10,
    maxAttempts: 3,
    resendCooldownSeconds: 60,
  }

  return new OTPService(resolvedAdapter, otpConfig)
}

/**
 * Get the OTPService singleton instance
 */
export function getOTPService(): OTPService {
  if (!otpServiceInstance) {
    otpServiceInstance = createOTPService()
  }
  return otpServiceInstance
}

/**
 * Reset the OTPService instance (for testing)
 */
export function resetOTPService(): void {
  otpServiceInstance = null
}
