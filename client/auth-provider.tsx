"use client"

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react"
import type {
  User,
  AuthSession,
  Workspace,
  WorkspaceRole,
  TokenPair,
} from "../types"
import { authenticatedFetch, setCurrentWorkspaceId } from "./api-client"

// ============================================================================
// AUTH CONTEXT TYPES
// ============================================================================

type AuthContextType = {
  // State
  session: AuthSession | null
  isLoading: boolean
  isAuthenticated: boolean

  // Auth actions
  signIn: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string; requiresVerification?: boolean }>
  signUp: (
    email: string,
    password: string,
    name?: string
  ) => Promise<{ success: boolean; error?: string; requiresVerification?: boolean }>
  signInWithGoogle: () => void
  signOut: () => Promise<void>

  // Email verification
  verifyEmail: (code: string) => Promise<{ success: boolean; error?: string }>
  resendVerification: () => Promise<{ success: boolean; error?: string }>

  // Password reset
  requestPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>
  resetPassword: (
    code: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string }>

  // Session
  refreshSession: () => Promise<void>

  // Workspace (when enabled)
  currentWorkspace: Workspace | null
  setCurrentWorkspace: (workspace: Workspace) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

// ============================================================================
// AUTH PROVIDER COMPONENT
// ============================================================================

type AuthProviderProps = {
  children: ReactNode
  /**
   * API base URL for auth endpoints
   * @default "/api/auth"
   */
  apiBaseUrl?: string
  /**
   * Callback when session changes
   */
  onSessionChange?: (session: AuthSession | null) => void
}

export function AuthProvider({
  children,
  apiBaseUrl = "/api/auth",
  onSessionChange,
}: AuthProviderProps) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [currentWorkspace, setCurrentWorkspaceState] = useState<Workspace | null>(null)
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)

  // -------------------------------------------------------------------------
  // INITIALIZE SESSION
  // -------------------------------------------------------------------------

  const fetchSession = useCallback(async () => {
    try {
      const response = await authenticatedFetch(`${apiBaseUrl}/session`)
      
      if (response.ok) {
        const data = await response.json()
        setSession(data.session)
        
        if (data.session?.currentWorkspace) {
          setCurrentWorkspaceState(data.session.currentWorkspace)
          setCurrentWorkspaceId(data.session.currentWorkspace.id)
        }
        
        onSessionChange?.(data.session)
      } else {
        setSession(null)
        setCurrentWorkspaceState(null)
        onSessionChange?.(null)
      }
    } catch (error) {
      console.error("Failed to fetch session:", error)
      setSession(null)
      onSessionChange?.(null)
    } finally {
      setIsLoading(false)
    }
  }, [apiBaseUrl, onSessionChange])

  useEffect(() => {
    fetchSession()
  }, [fetchSession])

  // -------------------------------------------------------------------------
  // SIGN IN
  // -------------------------------------------------------------------------

  const signIn = useCallback(
    async (email: string, password: string) => {
      try {
        const response = await fetch(`${apiBaseUrl}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
          credentials: "include",
        })

        const data = await response.json()

        if (!response.ok) {
          return { success: false, error: data.error || "Failed to sign in" }
        }

        setPendingEmail(email)

        if (data.requiresVerification) {
          return { success: true, requiresVerification: true }
        }

        // Fetch full session
        await fetchSession()

        return { success: true }
      } catch (error) {
        console.error("Sign in error:", error)
        return { success: false, error: "Failed to sign in" }
      }
    },
    [apiBaseUrl, fetchSession]
  )

  // -------------------------------------------------------------------------
  // SIGN UP
  // -------------------------------------------------------------------------

  const signUp = useCallback(
    async (email: string, password: string, name?: string) => {
      try {
        const response = await fetch(`${apiBaseUrl}/signup`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, name }),
          credentials: "include",
        })

        const data = await response.json()

        if (!response.ok) {
          return { success: false, error: data.error || "Failed to sign up" }
        }

        setPendingEmail(email)

        return { success: true, requiresVerification: true }
      } catch (error) {
        console.error("Sign up error:", error)
        return { success: false, error: "Failed to sign up" }
      }
    },
    [apiBaseUrl]
  )

  // -------------------------------------------------------------------------
  // GOOGLE OAUTH
  // -------------------------------------------------------------------------

  const signInWithGoogle = useCallback(() => {
    // Redirect to Google OAuth endpoint
    window.location.href = `${apiBaseUrl}/oauth/google`
  }, [apiBaseUrl])

  // -------------------------------------------------------------------------
  // SIGN OUT
  // -------------------------------------------------------------------------

  const signOut = useCallback(async () => {
    try {
      await fetch(`${apiBaseUrl}/logout`, {
        method: "POST",
        credentials: "include",
      })
    } catch (error) {
      console.error("Sign out error:", error)
    } finally {
      setSession(null)
      setCurrentWorkspaceState(null)
      setPendingEmail(null)
      localStorage.removeItem("currentWorkspaceId")
      localStorage.removeItem("currentWorkspaceSlug")
      onSessionChange?.(null)
    }
  }, [apiBaseUrl, onSessionChange])

  // -------------------------------------------------------------------------
  // EMAIL VERIFICATION
  // -------------------------------------------------------------------------

  const verifyEmail = useCallback(
    async (code: string) => {
      const email = pendingEmail || session?.user.email
      if (!email) {
        return { success: false, error: "No email to verify" }
      }

      try {
        const response = await fetch(`${apiBaseUrl}/verify-otp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, code, type: "email_verification" }),
          credentials: "include",
        })

        const data = await response.json()

        if (!response.ok) {
          return { success: false, error: data.error || "Verification failed" }
        }

        // Refresh session to get updated user
        await fetchSession()

        return { success: true }
      } catch (error) {
        console.error("Verify email error:", error)
        return { success: false, error: "Verification failed" }
      }
    },
    [apiBaseUrl, pendingEmail, session?.user.email, fetchSession]
  )

  const resendVerification = useCallback(async () => {
    const email = pendingEmail || session?.user.email
    if (!email) {
      return { success: false, error: "No email to verify" }
    }

    try {
      const response = await fetch(`${apiBaseUrl}/resend-otp`, {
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
    } catch (error) {
      console.error("Resend verification error:", error)
      return { success: false, error: "Failed to resend code" }
    }
  }, [apiBaseUrl, pendingEmail, session?.user.email])

  // -------------------------------------------------------------------------
  // PASSWORD RESET
  // -------------------------------------------------------------------------

  const requestPasswordReset = useCallback(
    async (email: string) => {
      try {
        const response = await fetch(`${apiBaseUrl}/forgot-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        })

        const data = await response.json()

        if (!response.ok) {
          return { success: false, error: data.error || "Failed to request reset" }
        }

        setPendingEmail(email)

        return { success: true }
      } catch (error) {
        console.error("Password reset request error:", error)
        return { success: false, error: "Failed to request reset" }
      }
    },
    [apiBaseUrl]
  )

  const resetPassword = useCallback(
    async (code: string, newPassword: string) => {
      if (!pendingEmail) {
        return { success: false, error: "No email for password reset" }
      }

      try {
        const response = await fetch(`${apiBaseUrl}/reset-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: pendingEmail,
            code,
            newPassword,
          }),
        })

        const data = await response.json()

        if (!response.ok) {
          return { success: false, error: data.error || "Failed to reset password" }
        }

        setPendingEmail(null)

        return { success: true }
      } catch (error) {
        console.error("Password reset error:", error)
        return { success: false, error: "Failed to reset password" }
      }
    },
    [apiBaseUrl, pendingEmail]
  )

  // -------------------------------------------------------------------------
  // WORKSPACE
  // -------------------------------------------------------------------------

  const setCurrentWorkspace = useCallback((workspace: Workspace) => {
    setCurrentWorkspaceState(workspace)
    setCurrentWorkspaceId(workspace.id)
    localStorage.setItem("currentWorkspaceSlug", workspace.slug)

    // Update session with new current workspace
    setSession((prev) => {
      if (!prev) return prev
      const membership = prev.workspaces.find(
        (w) => w.workspace.id === workspace.id
      )
      return {
        ...prev,
        currentWorkspace: workspace,
        currentRole: membership?.role || null,
      }
    })
  }, [])

  // -------------------------------------------------------------------------
  // CONTEXT VALUE
  // -------------------------------------------------------------------------

  const value: AuthContextType = {
    session,
    isLoading,
    isAuthenticated: !!session?.user,
    signIn,
    signUp,
    signInWithGoogle,
    signOut,
    verifyEmail,
    resendVerification,
    requestPasswordReset,
    resetPassword,
    refreshSession: fetchSession,
    currentWorkspace,
    setCurrentWorkspace,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// ============================================================================
// HOOKS
// ============================================================================

/**
 * Get the full auth context
 */
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}

/**
 * Get just the current user
 */
export function useUser() {
  const { session } = useAuth()
  return session?.user || null
}

/**
 * Get current workspace info
 */
export function useWorkspace() {
  const { currentWorkspace, session, setCurrentWorkspace } = useAuth()
  return {
    workspace: currentWorkspace,
    role: session?.currentRole || null,
    workspaces: session?.workspaces || [],
    setCurrentWorkspace,
  }
}

/**
 * Check if user is authenticated (with loading state)
 */
export function useRequireAuth() {
  const { session, isLoading, isAuthenticated } = useAuth()

  return {
    user: session?.user || null,
    isLoading,
    isAuthenticated,
  }
}

/**
 * Get user's role in current workspace
 */
export function useRole(): WorkspaceRole | null {
  const { session } = useAuth()
  return session?.currentRole || null
}

/**
 * Check if user has a specific role
 */
export function useHasRole(requiredRoles: WorkspaceRole | WorkspaceRole[]): boolean {
  const role = useRole()
  if (!role) return false

  const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles]
  return roles.includes(role)
}
