"use client"

// ============================================================================
// WORKSPACE ID MANAGEMENT
// ============================================================================

/**
 * Get the current workspace ID from localStorage
 */
export function getCurrentWorkspaceId(): string | null {
  if (typeof window === "undefined") return null
  return localStorage.getItem("currentWorkspaceId") || null
}

/**
 * Set the current workspace ID
 */
export function setCurrentWorkspaceId(workspaceId: string): void {
  if (typeof window !== "undefined") {
    localStorage.setItem("currentWorkspaceId", workspaceId)
  }
}

/**
 * Clear the current workspace
 */
export function clearCurrentWorkspace(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem("currentWorkspaceId")
    localStorage.removeItem("currentWorkspaceSlug")
  }
}

// ============================================================================
// AUTHENTICATED FETCH
// ============================================================================

/**
 * Utility for making API calls from the client.
 * Automatically includes workspace context headers and credentials.
 */
export async function authenticatedFetch(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const workspaceId = getCurrentWorkspaceId()

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  }

  if (workspaceId) {
    headers["X-Workspace-Id"] = workspaceId
  }

  return fetch(url, {
    ...options,
    headers,
    credentials: "include", // Include cookies for auth
  })
}

// ============================================================================
// API CLIENT CLASS
// ============================================================================

/**
 * Type-safe API client for auth endpoints
 */
export class AuthApiClient {
  private baseUrl: string

  constructor(baseUrl: string = "/api/auth") {
    this.baseUrl = baseUrl
  }

  /**
   * Sign in with email and password
   */
  async signIn(email: string, password: string): Promise<{
    success: boolean
    error?: string
    requiresVerification?: boolean
  }> {
    const response = await fetch(`${this.baseUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      credentials: "include",
    })

    const data = await response.json()

    if (!response.ok) {
      return { success: false, error: data.error || "Failed to sign in" }
    }

    return {
      success: true,
      requiresVerification: data.requiresVerification,
    }
  }

  /**
   * Sign up with email and password
   */
  async signUp(
    email: string,
    password: string,
    name?: string
  ): Promise<{
    success: boolean
    error?: string
  }> {
    const response = await fetch(`${this.baseUrl}/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name }),
      credentials: "include",
    })

    const data = await response.json()

    if (!response.ok) {
      return { success: false, error: data.error || "Failed to sign up" }
    }

    return { success: true }
  }

  /**
   * Verify email with OTP
   */
  async verifyEmail(email: string, code: string): Promise<{
    success: boolean
    error?: string
  }> {
    const response = await fetch(`${this.baseUrl}/verify-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code, type: "email_verification" }),
      credentials: "include",
    })

    const data = await response.json()

    if (!response.ok) {
      return { success: false, error: data.error || "Verification failed" }
    }

    return { success: true }
  }

  /**
   * Resend verification OTP
   */
  async resendVerification(email: string): Promise<{
    success: boolean
    error?: string
  }> {
    const response = await fetch(`${this.baseUrl}/resend-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, type: "email_verification" }),
      credentials: "include",
    })

    const data = await response.json()

    if (!response.ok) {
      return { success: false, error: data.error || "Failed to resend code" }
    }

    return { success: true }
  }

  /**
   * Request password reset
   */
  async requestPasswordReset(email: string): Promise<{
    success: boolean
    error?: string
  }> {
    const response = await fetch(`${this.baseUrl}/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    })

    const data = await response.json()

    if (!response.ok) {
      return { success: false, error: data.error || "Failed to request reset" }
    }

    return { success: true }
  }

  /**
   * Reset password with OTP
   */
  async resetPassword(
    email: string,
    code: string,
    newPassword: string
  ): Promise<{
    success: boolean
    error?: string
  }> {
    const response = await fetch(`${this.baseUrl}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code, newPassword }),
    })

    const data = await response.json()

    if (!response.ok) {
      return { success: false, error: data.error || "Failed to reset password" }
    }

    return { success: true }
  }

  /**
   * Sign out
   */
  async signOut(): Promise<void> {
    await fetch(`${this.baseUrl}/logout`, {
      method: "POST",
      credentials: "include",
    })
    clearCurrentWorkspace()
  }

  /**
   * Get current session
   */
  async getSession(): Promise<{
    session: import("../types").AuthSession | null
  }> {
    const response = await authenticatedFetch(`${this.baseUrl}/session`)

    if (!response.ok) {
      return { session: null }
    }

    const data = await response.json()
    return { session: data.session }
  }

  /**
   * Refresh tokens
   */
  async refreshTokens(): Promise<{
    success: boolean
    error?: string
  }> {
    const response = await fetch(`${this.baseUrl}/refresh`, {
      method: "POST",
      credentials: "include",
    })

    if (!response.ok) {
      return { success: false, error: "Failed to refresh tokens" }
    }

    return { success: true }
  }
}

/**
 * Default auth API client instance
 */
export const authApi = new AuthApiClient()
