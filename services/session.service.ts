import { SignJWT, jwtVerify, type JWTPayload } from "jose"
import type { DatabaseAdapter } from "../adapters/types"
import { getAdapter } from "../adapters"
import { getAuthConfig, type AuthConfig, type SessionConfig } from "../config"
import type { TokenPayload, TokenPair, Session, User } from "../types"

// ============================================================================
// SESSION SERVICE
// ============================================================================

export class SessionService {
  private adapter: DatabaseAdapter
  private config: SessionConfig
  private jwtSecret: Uint8Array

  constructor(adapter: DatabaseAdapter, config: SessionConfig) {
    this.adapter = adapter
    this.config = config
    this.jwtSecret = new TextEncoder().encode(config.jwtSecret)
  }

  // -------------------------------------------------------------------------
  // TOKEN GENERATION
  // -------------------------------------------------------------------------

  /**
   * Create a new session and return token pair
   */
  async createSession(
    userId: string,
    userAgent?: string,
    ipAddress?: string
  ): Promise<TokenPair> {
    // Get user for email
    const user = await this.adapter.getUserById(userId)
    if (!user) {
      throw new Error("User not found")
    }

    // Generate refresh token for session tracking
    const refreshToken = this.generateRefreshToken()
    
    // Calculate expiry
    const refreshExpiry = this.parseExpiry(this.config.refreshTokenExpiry)
    const accessExpiry = this.parseExpiry(this.config.accessTokenExpiry)

    let sessionId: string | undefined

    // Optionally track session in database
    if (this.config.trackSessions) {
      // Enforce max sessions per user
      const existingSessions = await this.adapter.getUserSessions(userId)
      if (existingSessions.length >= this.config.maxSessionsPerUser) {
        // Delete oldest session
        const oldest = existingSessions.sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        )[0]
        await this.adapter.deleteSession(oldest.id)
      }

      // Create session record
      const session = await this.adapter.createSession({
        userId,
        token: refreshToken,
        expiresAt: refreshExpiry,
        userAgent,
        ipAddress,
      })
      sessionId = session.id
    }

    // Generate JWT access token
    const accessToken = await this.generateAccessToken(user, sessionId)

    return {
      accessToken,
      refreshToken,
      expiresAt: accessExpiry,
    }
  }

  /**
   * Generate a JWT access token
   */
  private async generateAccessToken(user: User, sessionId?: string): Promise<string> {
    const payload: Partial<TokenPayload> = {
      userId: user.id,
      email: user.email,
      type: "access",
    }

    if (sessionId) {
      payload.sessionId = sessionId
    }

    const expiry = this.config.accessTokenExpiry
    
    return new SignJWT(payload as JWTPayload)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(expiry)
      .sign(this.jwtSecret)
  }

  /**
   * Generate a random refresh token
   */
  private generateRefreshToken(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('')
  }

  // -------------------------------------------------------------------------
  // TOKEN VERIFICATION
  // -------------------------------------------------------------------------

  /**
   * Verify and decode an access token
   */
  async verifyAccessToken(token: string): Promise<TokenPayload | null> {
    try {
      const { payload } = await jwtVerify(token, this.jwtSecret)
      
      const tokenPayload = payload as unknown as TokenPayload
      
      if (tokenPayload.type !== "access") {
        return null
      }

      // If tracking sessions, verify session is still valid
      if (this.config.trackSessions && tokenPayload.sessionId) {
        const session = await this.adapter.getSessionById(tokenPayload.sessionId)
        if (!session || new Date(session.expiresAt) < new Date()) {
          return null
        }
      }

      return tokenPayload
    } catch {
      return null
    }
  }

  /**
   * Verify a refresh token and get the session
   */
  async verifyRefreshToken(token: string): Promise<Session | null> {
    if (!this.config.trackSessions) {
      // Without session tracking, refresh tokens can't be verified
      return null
    }

    const session = await this.adapter.getSessionByToken(token)
    if (!session) {
      return null
    }

    // Check expiry
    if (new Date(session.expiresAt) < new Date()) {
      await this.adapter.deleteSession(session.id)
      return null
    }

    return session
  }

  // -------------------------------------------------------------------------
  // TOKEN REFRESH
  // -------------------------------------------------------------------------

  /**
   * Refresh tokens using a refresh token
   */
  async refreshTokens(refreshToken: string): Promise<TokenPair | null> {
    const session = await this.verifyRefreshToken(refreshToken)
    if (!session) {
      return null
    }

    const user = await this.adapter.getUserById(session.userId)
    if (!user) {
      return null
    }

    // Generate new access token
    const accessToken = await this.generateAccessToken(user, session.id)
    
    // Optionally rotate refresh token
    const newRefreshToken = this.generateRefreshToken()
    const refreshExpiry = this.parseExpiry(this.config.refreshTokenExpiry)

    if (this.config.trackSessions) {
      // Update session with new refresh token
      await this.adapter.deleteSession(session.id)
      await this.adapter.createSession({
        userId: session.userId,
        token: newRefreshToken,
        expiresAt: refreshExpiry,
        userAgent: session.userAgent || undefined,
        ipAddress: session.ipAddress || undefined,
      })
    }

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresAt: refreshExpiry,
    }
  }

  // -------------------------------------------------------------------------
  // SESSION MANAGEMENT
  // -------------------------------------------------------------------------

  /**
   * Get all sessions for a user
   */
  async getUserSessions(userId: string): Promise<Session[]> {
    if (!this.config.trackSessions) {
      return []
    }
    return this.adapter.getUserSessions(userId)
  }

  /**
   * Invalidate a session by refresh token
   */
  async invalidateSession(refreshToken: string): Promise<void> {
    if (!this.config.trackSessions) {
      return
    }
    await this.adapter.deleteSessionByToken(refreshToken)
  }

  /**
   * Invalidate a session by ID
   */
  async invalidateSessionById(sessionId: string): Promise<void> {
    if (!this.config.trackSessions) {
      return
    }
    await this.adapter.deleteSession(sessionId)
  }

  /**
   * Invalidate all sessions for a user
   */
  async invalidateAllSessions(userId: string): Promise<void> {
    if (!this.config.trackSessions) {
      return
    }
    await this.adapter.deleteUserSessions(userId)
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions(): Promise<number> {
    if (!this.config.trackSessions) {
      return 0
    }
    return this.adapter.deleteExpiredSessions()
  }

  // -------------------------------------------------------------------------
  // HELPERS
  // -------------------------------------------------------------------------

  /**
   * Parse expiry string to Date
   */
  private parseExpiry(expiry: string): Date {
    const now = Date.now()
    const match = expiry.match(/^(\d+)([smhd])$/)
    
    if (!match) {
      // Default to 15 minutes
      return new Date(now + 15 * 60 * 1000)
    }

    const value = parseInt(match[1])
    const unit = match[2]

    let ms: number
    switch (unit) {
      case "s":
        ms = value * 1000
        break
      case "m":
        ms = value * 60 * 1000
        break
      case "h":
        ms = value * 60 * 60 * 1000
        break
      case "d":
        ms = value * 24 * 60 * 60 * 1000
        break
      default:
        ms = 15 * 60 * 1000
    }

    return new Date(now + ms)
  }

  /**
   * Get cookie options for the session
   */
  getCookieOptions(): {
    name: string
    secure: boolean
    sameSite: "strict" | "lax" | "none"
    httpOnly: boolean
    path: string
    maxAge: number
  } {
    const refreshExpiry = this.parseExpiry(this.config.refreshTokenExpiry)
    const maxAge = Math.floor((refreshExpiry.getTime() - Date.now()) / 1000)

    return {
      name: this.config.cookieName,
      secure: this.config.cookieSecure,
      sameSite: this.config.cookieSameSite,
      httpOnly: true,
      path: "/",
      maxAge,
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

let sessionServiceInstance: SessionService | null = null

/**
 * Create a SessionService instance
 */
export function createSessionService(
  adapter?: DatabaseAdapter,
  config?: AuthConfig
): SessionService {
  const resolvedAdapter = adapter || getAdapter()
  const resolvedConfig = config || getAuthConfig()

  return new SessionService(resolvedAdapter, resolvedConfig.session)
}

/**
 * Get the SessionService singleton instance
 */
export function getSessionService(): SessionService {
  if (!sessionServiceInstance) {
    sessionServiceInstance = createSessionService()
  }
  return sessionServiceInstance
}

/**
 * Reset the SessionService instance (for testing)
 */
export function resetSessionService(): void {
  sessionServiceInstance = null
}
