"use client"

import { useState, useCallback } from "react"
import { useAuth, useWorkspace } from "../client/auth-provider"
import { authenticatedFetch } from "../client/api-client"
import type {
  Workspace,
  WorkspaceRole,
  WorkspaceMember,
  WorkspaceInvitation,
  User,
  CreateWorkspaceInput,
  InviteMemberInput,
} from "../types"

// ============================================================================
// WORKSPACE ACTIONS HOOK
// ============================================================================

type UseWorkspaceActionsReturn = {
  // State
  isLoading: boolean
  error: string | null

  // Workspace CRUD
  createWorkspace: (
    input: CreateWorkspaceInput
  ) => Promise<{ workspace?: Workspace; error?: string }>
  updateWorkspace: (
    data: Partial<{ name: string; settings: Record<string, unknown> }>
  ) => Promise<{ workspace?: Workspace; error?: string }>
  deleteWorkspace: () => Promise<{ error?: string }>

  // Members
  getMembers: () => Promise<Array<WorkspaceMember & { user: User }>>
  updateMemberRole: (
    userId: string,
    role: WorkspaceRole
  ) => Promise<{ error?: string }>
  removeMember: (userId: string) => Promise<{ error?: string }>
  leaveWorkspace: () => Promise<{ error?: string }>

  // Invitations
  getInvitations: () => Promise<WorkspaceInvitation[]>
  inviteMember: (input: InviteMemberInput) => Promise<{ error?: string }>
  cancelInvitation: (invitationId: string) => Promise<{ error?: string }>
}

/**
 * Hook for workspace management actions
 */
export function useWorkspaceActions(
  apiBaseUrl: string = "/api/workspaces"
): UseWorkspaceActionsReturn {
  const { refreshSession } = useAuth()
  const { workspace } = useWorkspace()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // -------------------------------------------------------------------------
  // WORKSPACE CRUD
  // -------------------------------------------------------------------------

  const createWorkspace = useCallback(
    async (input: CreateWorkspaceInput) => {
      setIsLoading(true)
      setError(null)

      try {
        const response = await authenticatedFetch(apiBaseUrl, {
          method: "POST",
          body: JSON.stringify(input),
        })

        const data = await response.json()

        if (!response.ok) {
          setError(data.error)
          return { error: data.error }
        }

        // Refresh session to include new workspace
        await refreshSession()

        return { workspace: data.workspace }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to create workspace"
        setError(message)
        return { error: message }
      } finally {
        setIsLoading(false)
      }
    },
    [apiBaseUrl, refreshSession]
  )

  const updateWorkspace = useCallback(
    async (data: Partial<{ name: string; settings: Record<string, unknown> }>) => {
      if (!workspace) {
        return { error: "No workspace selected" }
      }

      setIsLoading(true)
      setError(null)

      try {
        const response = await authenticatedFetch(
          `${apiBaseUrl}/${workspace.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(data),
          }
        )

        const result = await response.json()

        if (!response.ok) {
          setError(result.error)
          return { error: result.error }
        }

        await refreshSession()

        return { workspace: result.workspace }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to update workspace"
        setError(message)
        return { error: message }
      } finally {
        setIsLoading(false)
      }
    },
    [apiBaseUrl, workspace, refreshSession]
  )

  const deleteWorkspace = useCallback(async () => {
    if (!workspace) {
      return { error: "No workspace selected" }
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await authenticatedFetch(
        `${apiBaseUrl}/${workspace.id}`,
        {
          method: "DELETE",
        }
      )

      if (!response.ok) {
        const data = await response.json()
        setError(data.error)
        return { error: data.error }
      }

      await refreshSession()

      return {}
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete workspace"
      setError(message)
      return { error: message }
    } finally {
      setIsLoading(false)
    }
  }, [apiBaseUrl, workspace, refreshSession])

  // -------------------------------------------------------------------------
  // MEMBERS
  // -------------------------------------------------------------------------

  const getMembers = useCallback(async () => {
    if (!workspace) {
      return []
    }

    try {
      const response = await authenticatedFetch(
        `${apiBaseUrl}/${workspace.id}/members`
      )

      if (!response.ok) {
        return []
      }

      const data = await response.json()
      return data.members || []
    } catch {
      return []
    }
  }, [apiBaseUrl, workspace])

  const updateMemberRole = useCallback(
    async (userId: string, role: WorkspaceRole) => {
      if (!workspace) {
        return { error: "No workspace selected" }
      }

      setIsLoading(true)
      setError(null)

      try {
        const response = await authenticatedFetch(
          `${apiBaseUrl}/${workspace.id}/members/${userId}`,
          {
            method: "PATCH",
            body: JSON.stringify({ role }),
          }
        )

        if (!response.ok) {
          const data = await response.json()
          setError(data.error)
          return { error: data.error }
        }

        return {}
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to update member"
        setError(message)
        return { error: message }
      } finally {
        setIsLoading(false)
      }
    },
    [apiBaseUrl, workspace]
  )

  const removeMember = useCallback(
    async (userId: string) => {
      if (!workspace) {
        return { error: "No workspace selected" }
      }

      setIsLoading(true)
      setError(null)

      try {
        const response = await authenticatedFetch(
          `${apiBaseUrl}/${workspace.id}/members/${userId}`,
          {
            method: "DELETE",
          }
        )

        if (!response.ok) {
          const data = await response.json()
          setError(data.error)
          return { error: data.error }
        }

        return {}
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to remove member"
        setError(message)
        return { error: message }
      } finally {
        setIsLoading(false)
      }
    },
    [apiBaseUrl, workspace]
  )

  const leaveWorkspace = useCallback(async () => {
    if (!workspace) {
      return { error: "No workspace selected" }
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await authenticatedFetch(
        `${apiBaseUrl}/${workspace.id}/leave`,
        {
          method: "POST",
        }
      )

      if (!response.ok) {
        const data = await response.json()
        setError(data.error)
        return { error: data.error }
      }

      await refreshSession()

      return {}
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to leave workspace"
      setError(message)
      return { error: message }
    } finally {
      setIsLoading(false)
    }
  }, [apiBaseUrl, workspace, refreshSession])

  // -------------------------------------------------------------------------
  // INVITATIONS
  // -------------------------------------------------------------------------

  const getInvitations = useCallback(async () => {
    if (!workspace) {
      return []
    }

    try {
      const response = await authenticatedFetch(
        `${apiBaseUrl}/${workspace.id}/invitations`
      )

      if (!response.ok) {
        return []
      }

      const data = await response.json()
      return data.invitations || []
    } catch {
      return []
    }
  }, [apiBaseUrl, workspace])

  const inviteMember = useCallback(
    async (input: InviteMemberInput) => {
      if (!workspace) {
        return { error: "No workspace selected" }
      }

      setIsLoading(true)
      setError(null)

      try {
        const response = await authenticatedFetch(
          `${apiBaseUrl}/${workspace.id}/invitations`,
          {
            method: "POST",
            body: JSON.stringify(input),
          }
        )

        if (!response.ok) {
          const data = await response.json()
          setError(data.error)
          return { error: data.error }
        }

        return {}
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to send invitation"
        setError(message)
        return { error: message }
      } finally {
        setIsLoading(false)
      }
    },
    [apiBaseUrl, workspace]
  )

  const cancelInvitation = useCallback(
    async (invitationId: string) => {
      if (!workspace) {
        return { error: "No workspace selected" }
      }

      setIsLoading(true)
      setError(null)

      try {
        const response = await authenticatedFetch(
          `${apiBaseUrl}/${workspace.id}/invitations/${invitationId}`,
          {
            method: "DELETE",
          }
        )

        if (!response.ok) {
          const data = await response.json()
          setError(data.error)
          return { error: data.error }
        }

        return {}
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to cancel invitation"
        setError(message)
        return { error: message }
      } finally {
        setIsLoading(false)
      }
    },
    [apiBaseUrl, workspace]
  )

  return {
    isLoading,
    error,
    createWorkspace,
    updateWorkspace,
    deleteWorkspace,
    getMembers,
    updateMemberRole,
    removeMember,
    leaveWorkspace,
    getInvitations,
    inviteMember,
    cancelInvitation,
  }
}
