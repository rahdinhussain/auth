"use client"

import { type ReactNode } from "react"
import { useAuth, useHasRole } from "./auth-provider"
import type { WorkspaceRole } from "../types"

// ============================================================================
// AUTH GUARD
// ============================================================================

type AuthGuardProps = {
  children: ReactNode
  /**
   * Component to show while checking auth
   */
  loading?: ReactNode
  /**
   * Component to show when not authenticated
   */
  fallback?: ReactNode
  /**
   * Callback when not authenticated (e.g., redirect)
   */
  onUnauthenticated?: () => void
}

/**
 * Guard component that only renders children when authenticated
 */
export function AuthGuard({
  children,
  loading,
  fallback,
  onUnauthenticated,
}: AuthGuardProps) {
  const { isLoading, isAuthenticated } = useAuth()

  if (isLoading) {
    return <>{loading || null}</>
  }

  if (!isAuthenticated) {
    onUnauthenticated?.()
    return <>{fallback || null}</>
  }

  return <>{children}</>
}

// ============================================================================
// REQUIRE AUTH
// ============================================================================

type RequireAuthProps = {
  children: ReactNode
  /**
   * Component to show while checking auth
   */
  loading?: ReactNode
  /**
   * URL to redirect to when not authenticated
   * @default "/login"
   */
  redirectTo?: string
}

/**
 * Guard that redirects to login when not authenticated
 */
export function RequireAuth({
  children,
  loading,
  redirectTo = "/login",
}: RequireAuthProps) {
  const { isLoading, isAuthenticated } = useAuth()

  if (isLoading) {
    return (
      <>
        {loading || (
          <div className="flex items-center justify-center min-h-screen">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        )}
      </>
    )
  }

  if (!isAuthenticated) {
    // Client-side redirect
    if (typeof window !== "undefined") {
      const currentPath = window.location.pathname
      const redirectUrl = currentPath !== "/" ? `${redirectTo}?redirect=${encodeURIComponent(currentPath)}` : redirectTo
      window.location.href = redirectUrl
    }
    return null
  }

  return <>{children}</>
}

// ============================================================================
// REQUIRE ROLE
// ============================================================================

type RequireRoleProps = {
  children: ReactNode
  /**
   * Required role(s) to access
   */
  roles: WorkspaceRole | WorkspaceRole[]
  /**
   * Component to show when user doesn't have required role
   */
  fallback?: ReactNode
  /**
   * Callback when access is denied
   */
  onAccessDenied?: () => void
}

/**
 * Guard that only renders children when user has required role
 */
export function RequireRole({
  children,
  roles,
  fallback,
  onAccessDenied,
}: RequireRoleProps) {
  const { isLoading, isAuthenticated } = useAuth()
  const hasRole = useHasRole(roles)

  if (isLoading) {
    return null
  }

  if (!isAuthenticated || !hasRole) {
    onAccessDenied?.()
    return (
      <>
        {fallback || (
          <div className="flex items-center justify-center min-h-[200px]">
            <p className="text-muted-foreground">
              You don&apos;t have permission to access this content.
            </p>
          </div>
        )}
      </>
    )
  }

  return <>{children}</>
}

// ============================================================================
// REQUIRE VERIFIED EMAIL
// ============================================================================

type RequireVerifiedProps = {
  children: ReactNode
  /**
   * Component to show when email is not verified
   */
  fallback?: ReactNode
  /**
   * URL to redirect to for verification
   */
  verifyUrl?: string
}

/**
 * Guard that only renders children when email is verified
 */
export function RequireVerified({
  children,
  fallback,
  verifyUrl = "/verify-email",
}: RequireVerifiedProps) {
  const { session, isLoading } = useAuth()

  if (isLoading) {
    return null
  }

  if (!session?.user.emailVerified) {
    if (fallback) {
      return <>{fallback}</>
    }

    // Client-side redirect
    if (typeof window !== "undefined" && verifyUrl) {
      window.location.href = verifyUrl
    }

    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <p className="text-muted-foreground">
          Please verify your email to continue.
        </p>
      </div>
    )
  }

  return <>{children}</>
}

// ============================================================================
// REQUIRE WORKSPACE
// ============================================================================

type RequireWorkspaceProps = {
  children: ReactNode
  /**
   * Component to show when no workspace is selected
   */
  fallback?: ReactNode
  /**
   * URL to redirect to for workspace selection
   */
  selectUrl?: string
}

/**
 * Guard that only renders children when a workspace is selected
 */
export function RequireWorkspace({
  children,
  fallback,
  selectUrl = "/workspaces",
}: RequireWorkspaceProps) {
  const { currentWorkspace, isLoading } = useAuth()

  if (isLoading) {
    return null
  }

  if (!currentWorkspace) {
    if (fallback) {
      return <>{fallback}</>
    }

    // Client-side redirect
    if (typeof window !== "undefined" && selectUrl) {
      window.location.href = selectUrl
    }

    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <p className="text-muted-foreground">Please select a workspace.</p>
      </div>
    )
  }

  return <>{children}</>
}

// ============================================================================
// GUEST ONLY
// ============================================================================

type GuestOnlyProps = {
  children: ReactNode
  /**
   * URL to redirect to when authenticated
   * @default "/dashboard"
   */
  redirectTo?: string
}

/**
 * Guard that only renders for unauthenticated users
 * (e.g., login/signup pages)
 */
export function GuestOnly({ children, redirectTo = "/dashboard" }: GuestOnlyProps) {
  const { isLoading, isAuthenticated } = useAuth()

  if (isLoading) {
    return null
  }

  if (isAuthenticated) {
    // Client-side redirect
    if (typeof window !== "undefined") {
      window.location.href = redirectTo
    }
    return null
  }

  return <>{children}</>
}
