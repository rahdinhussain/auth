import { getAdapter } from "../adapters"
import type { DatabaseAdapter } from "../adapters/types"
import { getAuthConfig, type AuthConfig } from "../config"
import type {
  User,
  AuthResult,
  SignInCredentials,
  SignUpCredentials,
  TokenPair,
} from "../types"
import { createSessionService, type SessionService } from "./session.service"
import { createOTPService, type OTPService } from "./otp.service"
import { createEmailService, type EmailService } from "./email.service"

// ============================================================================
// PASSWORD HASHING
// ============================================================================

/**
 * Hash a password using bcrypt-compatible algorithm
 * Note: In production, use bcrypt or argon2. This uses Web Crypto for portability.
 */
async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  
  // Generate a random salt
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('')
  
  // Hash password with salt
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    data,
    "PBKDF2",
    false,
    ["deriveBits"]
  )
  
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  )
  
  const hashArray = Array.from(new Uint8Array(derivedBits))
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  
  return `$pbkdf2$100000$${saltHex}$${hashHex}`
}

/**
 * Verify a password against a hash
 */
async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const parts = hash.split('$')
  if (parts.length !== 5 || parts[1] !== 'pbkdf2') {
    return false
  }
  
  const iterations = parseInt(parts[2])
  const saltHex = parts[3]
  const storedHashHex = parts[4]
  
  // Reconstruct salt
  const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map(byte => parseInt(byte, 16)))
  
  // Hash the provided password
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    data,
    "PBKDF2",
    false,
    ["deriveBits"]
  )
  
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  )
  
  const hashArray = Array.from(new Uint8Array(derivedBits))
  const computedHashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  
  return computedHashHex === storedHashHex
}

// ============================================================================
// AUTH SERVICE
// ============================================================================

export class AuthService {
  private adapter: DatabaseAdapter
  private config: AuthConfig
  private sessionService: SessionService
  private otpService: OTPService
  private emailService: EmailService

  constructor(
    adapter: DatabaseAdapter,
    config: AuthConfig,
    sessionService: SessionService,
    otpService: OTPService,
    emailService: EmailService
  ) {
    this.adapter = adapter
    this.config = config
    this.sessionService = sessionService
    this.otpService = otpService
    this.emailService = emailService
  }

  // -------------------------------------------------------------------------
  // SIGN UP
  // -------------------------------------------------------------------------

  /**
   * Register a new user with email and password
   */
  async signUp(credentials: SignUpCredentials): Promise<AuthResult> {
    try {
      // Check if user already exists
      const existingUser = await this.adapter.getUserByEmail(credentials.email)
      if (existingUser) {
        return {
          success: false,
          error: "An account with this email already exists",
        }
      }

      // Hash password
      const passwordHash = await hashPassword(credentials.password)

      // Create user
      const user = await this.adapter.createUser({
        email: credentials.email.toLowerCase(),
        passwordHash,
        name: credentials.name,
        emailVerified: false,
      })

      // Send verification OTP
      await this.sendVerificationEmail(user)

      // Create session (optional - might want to require verification first)
      const tokens = await this.sessionService.createSession(user.id)

      return {
        success: true,
        user,
        tokens,
        requiresVerification: true,
      }
    } catch (error) {
      console.error("Sign up error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to create account",
      }
    }
  }

  /**
   * Send verification email to user
   */
  async sendVerificationEmail(user: User): Promise<void> {
    const otp = await this.otpService.generateOTP(user.id, "email_verification")
    await this.emailService.sendVerificationEmail(user.email, otp.code, user.name)
  }

  // -------------------------------------------------------------------------
  // SIGN IN
  // -------------------------------------------------------------------------

  /**
   * Sign in with email and password
   */
  async signIn(
    credentials: SignInCredentials,
    options?: { userAgent?: string; ipAddress?: string }
  ): Promise<AuthResult> {
    try {
      // Find user
      const user = await this.adapter.getUserByEmail(credentials.email)
      if (!user) {
        return {
          success: false,
          error: "Invalid email or password",
        }
      }

      // Get password hash
      const passwordHash = await this.adapter.getUserPasswordHash(user.id)
      if (!passwordHash) {
        return {
          success: false,
          error: "Account does not have a password. Try signing in with Google.",
        }
      }

      // Verify password
      const isValid = await verifyPassword(credentials.password, passwordHash)
      if (!isValid) {
        return {
          success: false,
          error: "Invalid email or password",
        }
      }

      // Create session
      const tokens = await this.sessionService.createSession(
        user.id,
        options?.userAgent,
        options?.ipAddress
      )

      return {
        success: true,
        user,
        tokens,
        requiresVerification: !user.emailVerified,
      }
    } catch (error) {
      console.error("Sign in error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to sign in",
      }
    }
  }

  // -------------------------------------------------------------------------
  // EMAIL VERIFICATION
  // -------------------------------------------------------------------------

  /**
   * Verify email with OTP code
   */
  async verifyEmail(email: string, code: string): Promise<AuthResult> {
    try {
      const user = await this.adapter.getUserByEmail(email)
      if (!user) {
        return {
          success: false,
          error: "User not found",
        }
      }

      const result = await this.otpService.verifyOTP(user.id, code, "email_verification")
      if (!result.valid) {
        return {
          success: false,
          error: result.error || "Invalid or expired verification code",
        }
      }

      // Update user as verified
      const updatedUser = await this.adapter.updateUser(user.id, {
        emailVerified: true,
      })

      return {
        success: true,
        user: updatedUser,
      }
    } catch (error) {
      console.error("Verify email error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to verify email",
      }
    }
  }

  /**
   * Resend verification email
   */
  async resendVerificationEmail(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      const user = await this.adapter.getUserByEmail(email)
      if (!user) {
        // Don't reveal if user exists
        return { success: true }
      }

      if (user.emailVerified) {
        return {
          success: false,
          error: "Email is already verified",
        }
      }

      // Check cooldown
      const canResend = await this.otpService.canResendOTP(user.id, "email_verification")
      if (!canResend) {
        return {
          success: false,
          error: "Please wait before requesting another code",
        }
      }

      await this.sendVerificationEmail(user)
      return { success: true }
    } catch (error) {
      console.error("Resend verification error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to resend verification",
      }
    }
  }

  // -------------------------------------------------------------------------
  // PASSWORD RESET
  // -------------------------------------------------------------------------

  /**
   * Request password reset (sends OTP)
   */
  async requestPasswordReset(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      const user = await this.adapter.getUserByEmail(email)
      if (!user) {
        // Don't reveal if user exists
        return { success: true }
      }

      const otp = await this.otpService.generateOTP(user.id, "password_reset")
      await this.emailService.sendPasswordResetEmail(user.email, otp.code, user.name)

      return { success: true }
    } catch (error) {
      console.error("Password reset request error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to request password reset",
      }
    }
  }

  /**
   * Reset password with OTP code
   */
  async resetPassword(
    email: string,
    code: string,
    newPassword: string
  ): Promise<AuthResult> {
    try {
      const user = await this.adapter.getUserByEmail(email)
      if (!user) {
        return {
          success: false,
          error: "Invalid reset code",
        }
      }

      const result = await this.otpService.verifyOTP(user.id, code, "password_reset")
      if (!result.valid) {
        return {
          success: false,
          error: result.error || "Invalid or expired reset code",
        }
      }

      // Hash new password
      const passwordHash = await hashPassword(newPassword)

      // Update password
      const updatedUser = await this.adapter.updateUser(user.id, {
        passwordHash,
      })

      // Invalidate all sessions
      await this.sessionService.invalidateAllSessions(user.id)

      return {
        success: true,
        user: updatedUser,
      }
    } catch (error) {
      console.error("Reset password error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to reset password",
      }
    }
  }

  // -------------------------------------------------------------------------
  // SIGN OUT
  // -------------------------------------------------------------------------

  /**
   * Sign out (invalidate session)
   */
  async signOut(sessionToken: string): Promise<void> {
    await this.sessionService.invalidateSession(sessionToken)
  }

  /**
   * Sign out from all devices
   */
  async signOutAll(userId: string): Promise<void> {
    await this.sessionService.invalidateAllSessions(userId)
  }

  // -------------------------------------------------------------------------
  // USER MANAGEMENT
  // -------------------------------------------------------------------------

  /**
   * Get user by ID
   */
  async getUserById(id: string): Promise<User | null> {
    return this.adapter.getUserById(id)
  }

  /**
   * Get user by email
   */
  async getUserByEmail(email: string): Promise<User | null> {
    return this.adapter.getUserByEmail(email)
  }

  /**
   * Update user profile
   */
  async updateProfile(
    userId: string,
    data: { name?: string; avatarUrl?: string }
  ): Promise<User> {
    return this.adapter.updateUser(userId, data)
  }

  /**
   * Change password
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      // Verify current password
      const passwordHash = await this.adapter.getUserPasswordHash(userId)
      if (!passwordHash) {
        return {
          success: false,
          error: "Account does not have a password",
        }
      }

      const isValid = await verifyPassword(currentPassword, passwordHash)
      if (!isValid) {
        return {
          success: false,
          error: "Current password is incorrect",
        }
      }

      // Hash and update new password
      const newHash = await hashPassword(newPassword)
      await this.adapter.updateUser(userId, { passwordHash: newHash })

      return { success: true }
    } catch (error) {
      console.error("Change password error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to change password",
      }
    }
  }

  /**
   * Delete user account
   */
  async deleteAccount(userId: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Verify password
      const passwordHash = await this.adapter.getUserPasswordHash(userId)
      if (passwordHash) {
        const isValid = await verifyPassword(password, passwordHash)
        if (!isValid) {
          return {
            success: false,
            error: "Password is incorrect",
          }
        }
      }

      // Delete all sessions
      await this.sessionService.invalidateAllSessions(userId)

      // Delete user
      await this.adapter.deleteUser(userId)

      return { success: true }
    } catch (error) {
      console.error("Delete account error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to delete account",
      }
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

let authServiceInstance: AuthService | null = null

/**
 * Create an AuthService instance
 */
export function createAuthService(
  adapter?: DatabaseAdapter,
  config?: AuthConfig
): AuthService {
  const resolvedAdapter = adapter || getAdapter()
  const resolvedConfig = config || getAuthConfig()

  const sessionService = createSessionService(resolvedAdapter, resolvedConfig)
  const otpService = createOTPService(resolvedAdapter, resolvedConfig)
  const emailService = createEmailService(resolvedConfig)

  return new AuthService(
    resolvedAdapter,
    resolvedConfig,
    sessionService,
    otpService,
    emailService
  )
}

/**
 * Get the AuthService singleton instance
 */
export function getAuthService(): AuthService {
  if (!authServiceInstance) {
    authServiceInstance = createAuthService()
  }
  return authServiceInstance
}

/**
 * Reset the AuthService instance (for testing)
 */
export function resetAuthService(): void {
  authServiceInstance = null
}

// Export password utilities for testing
export { hashPassword, verifyPassword }
