import type { DatabaseAdapter } from "../adapters/types"
import { getAdapter } from "../adapters"
import { getAuthConfig, type AuthConfig, type OAuthConfig } from "../config"
import type { User, OAuthProvider, OAuthProfile, TokenPair } from "../types"
import { createSessionService, type SessionService } from "./session.service"

// ============================================================================
// OAUTH SERVICE
// ============================================================================

export class OAuthService {
  private adapter: DatabaseAdapter
  private config: OAuthConfig
  private sessionService: SessionService
  private appUrl: string

  constructor(
    adapter: DatabaseAdapter,
    config: OAuthConfig,
    sessionService: SessionService,
    appUrl: string
  ) {
    this.adapter = adapter
    this.config = config
    this.sessionService = sessionService
    this.appUrl = appUrl
  }

  // -------------------------------------------------------------------------
  // GOOGLE OAUTH
  // -------------------------------------------------------------------------

  /**
   * Get Google OAuth authorization URL
   */
  getGoogleAuthUrl(state?: string, redirectUri?: string): string {
    if (!this.config.google) {
      throw new Error("Google OAuth is not configured")
    }

    const params = new URLSearchParams({
      client_id: this.config.google.clientId,
      redirect_uri: redirectUri || `${this.appUrl}${this.config.google.callbackUrl}`,
      response_type: "code",
      scope: this.config.google.scopes?.join(" ") || "email profile",
      access_type: "offline",
      prompt: "consent",
    })

    if (state) {
      params.set("state", state)
    }

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  }

  /**
   * Exchange Google authorization code for tokens
   */
  async exchangeGoogleCode(
    code: string,
    redirectUri?: string
  ): Promise<{
    accessToken: string
    refreshToken?: string
    expiresAt?: Date
    profile: OAuthProfile
  }> {
    if (!this.config.google) {
      throw new Error("Google OAuth is not configured")
    }

    // Exchange code for tokens
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        code,
        client_id: this.config.google.clientId,
        client_secret: this.config.google.clientSecret,
        redirect_uri: redirectUri || `${this.appUrl}${this.config.google.callbackUrl}`,
        grant_type: "authorization_code",
      }),
    })

    if (!tokenResponse.ok) {
      const error = await tokenResponse.text()
      throw new Error(`Failed to exchange Google code: ${error}`)
    }

    const tokens = await tokenResponse.json()

    // Get user profile
    const profileResponse = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
        },
      }
    )

    if (!profileResponse.ok) {
      throw new Error("Failed to fetch Google profile")
    }

    const profileData = await profileResponse.json()

    const profile: OAuthProfile = {
      provider: "google",
      providerId: profileData.id,
      email: profileData.email,
      name: profileData.name || null,
      avatarUrl: profileData.picture || null,
    }

    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000)
        : undefined,
      profile,
    }
  }

  /**
   * Sign in or sign up with Google
   */
  async signInWithGoogle(
    code: string,
    options?: {
      redirectUri?: string
      userAgent?: string
      ipAddress?: string
    }
  ): Promise<{
    user: User
    tokens: TokenPair
    isNewUser: boolean
  }> {
    // Exchange code for tokens and profile
    const { accessToken, refreshToken, expiresAt, profile } =
      await this.exchangeGoogleCode(code, options?.redirectUri)

    // Check if OAuth account exists
    let oauthAccount = await this.adapter.getOAuthAccount("google", profile.providerId)
    let user: User | null = null
    let isNewUser = false

    if (oauthAccount) {
      // Existing OAuth account - get user
      user = await this.adapter.getUserById(oauthAccount.userId)

      // Update OAuth tokens
      await this.adapter.updateOAuthAccount(oauthAccount.id, {
        accessToken,
        refreshToken,
        expiresAt,
      })
    } else {
      // Check if user exists with this email
      user = await this.adapter.getUserByEmail(profile.email)

      if (user) {
        // Link OAuth account to existing user
        oauthAccount = await this.adapter.createOAuthAccount({
          userId: user.id,
          provider: "google",
          providerId: profile.providerId,
          accessToken,
          refreshToken,
          expiresAt,
        })
      } else {
        // Create new user
        isNewUser = true

        // Generate a random password hash (user won't use it for OAuth)
        const randomBytes = crypto.getRandomValues(new Uint8Array(32))
        const randomHash = Array.from(randomBytes)
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("")

        user = await this.adapter.createUser({
          email: profile.email,
          passwordHash: `$oauth$${randomHash}`, // Marker for OAuth-only accounts
          name: profile.name || undefined,
          emailVerified: true, // Google verifies emails
        })

        // Update avatar if available
        if (profile.avatarUrl) {
          user = await this.adapter.updateUser(user.id, {
            avatarUrl: profile.avatarUrl,
          })
        }

        // Create OAuth account link
        await this.adapter.createOAuthAccount({
          userId: user.id,
          provider: "google",
          providerId: profile.providerId,
          accessToken,
          refreshToken,
          expiresAt,
        })
      }
    }

    if (!user) {
      throw new Error("Failed to create or find user")
    }

    // Create session
    const sessionTokens = await this.sessionService.createSession(
      user.id,
      options?.userAgent,
      options?.ipAddress
    )

    return {
      user,
      tokens: sessionTokens,
      isNewUser,
    }
  }

  // -------------------------------------------------------------------------
  // OAUTH ACCOUNT MANAGEMENT
  // -------------------------------------------------------------------------

  /**
   * Get linked OAuth accounts for a user
   */
  async getLinkedAccounts(userId: string): Promise<
    Array<{
      provider: OAuthProvider
      providerId: string
      linkedAt: string
    }>
  > {
    const accounts = await this.adapter.getUserOAuthAccounts(userId)
    return accounts.map((a) => ({
      provider: a.provider,
      providerId: a.providerId,
      linkedAt: a.createdAt,
    }))
  }

  /**
   * Unlink an OAuth account
   */
  async unlinkAccount(
    userId: string,
    provider: OAuthProvider
  ): Promise<{ success: boolean; error?: string }> {
    const accounts = await this.adapter.getUserOAuthAccounts(userId)
    const account = accounts.find((a) => a.provider === provider)

    if (!account) {
      return {
        success: false,
        error: "Account is not linked",
      }
    }

    // Check if user has a password (can't unlink last auth method)
    const passwordHash = await this.adapter.getUserPasswordHash(userId)
    const isOAuthOnlyAccount = passwordHash?.startsWith("$oauth$")

    if (accounts.length === 1 && isOAuthOnlyAccount) {
      return {
        success: false,
        error: "Cannot unlink the only authentication method. Set a password first.",
      }
    }

    await this.adapter.deleteOAuthAccount(account.id)
    return { success: true }
  }

  // -------------------------------------------------------------------------
  // STATE MANAGEMENT (for CSRF protection)
  // -------------------------------------------------------------------------

  /**
   * Generate a state token for OAuth flow
   */
  generateState(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  }

  /**
   * Encode state with redirect URL
   */
  encodeState(redirectTo?: string): string {
    const state = this.generateState()
    if (redirectTo) {
      return Buffer.from(JSON.stringify({ state, redirectTo })).toString("base64url")
    }
    return state
  }

  /**
   * Decode state and extract redirect URL
   */
  decodeState(encodedState: string): { state: string; redirectTo?: string } {
    try {
      const decoded = JSON.parse(
        Buffer.from(encodedState, "base64url").toString()
      )
      return decoded
    } catch {
      return { state: encodedState }
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

let oauthServiceInstance: OAuthService | null = null

/**
 * Create an OAuthService instance
 */
export function createOAuthService(
  adapter?: DatabaseAdapter,
  config?: AuthConfig
): OAuthService {
  const resolvedAdapter = adapter || getAdapter()
  const resolvedConfig = config || getAuthConfig()

  if (!resolvedConfig.oauth) {
    throw new Error("OAuth is not configured")
  }

  const sessionService = createSessionService(resolvedAdapter, resolvedConfig)
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"

  return new OAuthService(
    resolvedAdapter,
    resolvedConfig.oauth,
    sessionService,
    appUrl
  )
}

/**
 * Get the OAuthService singleton instance
 */
export function getOAuthService(): OAuthService {
  if (!oauthServiceInstance) {
    oauthServiceInstance = createOAuthService()
  }
  return oauthServiceInstance
}

/**
 * Reset the OAuthService instance (for testing)
 */
export function resetOAuthService(): void {
  oauthServiceInstance = null
}
