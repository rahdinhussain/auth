import type { DatabaseAdapter } from "../adapters/types"
import { getAdapter, WorkspaceNotSupportedError } from "../adapters"
import { getAuthConfig, type AuthConfig } from "../config"
import type {
  Workspace,
  WorkspaceRole,
  CreateWorkspaceInput,
} from "../types"

// ============================================================================
// WORKSPACE SERVICE
// ============================================================================

export class WorkspaceService {
  private adapter: DatabaseAdapter
  private config: AuthConfig

  constructor(adapter: DatabaseAdapter, config: AuthConfig) {
    this.adapter = adapter
    this.config = config

    // Check if workspace features are enabled
    if (!config.workspace?.enabled) {
      console.warn("WorkspaceService initialized but workspace features are disabled")
    }
  }

  // -------------------------------------------------------------------------
  // WORKSPACE CRUD
  // -------------------------------------------------------------------------

  /**
   * Create a new workspace
   */
  async createWorkspace(
    ownerId: string,
    input: CreateWorkspaceInput
  ): Promise<Workspace> {
    this.ensureWorkspaceSupport()

    // Check if slug is available
    const existing = await this.adapter.getWorkspaceBySlug!(input.slug)
    if (existing) {
      throw new Error("Workspace slug is already taken")
    }

    const workspace = await this.adapter.createWorkspace!({
      name: input.name,
      slug: input.slug,
      plan: "free",
      ownerId,
    })

    return workspace
  }

  /**
   * Create a default workspace for a new user
   */
  async createDefaultWorkspace(userId: string, userName?: string): Promise<Workspace> {
    this.ensureWorkspaceSupport()

    const workspaceConfig = this.config.workspace!
    const name = workspaceConfig.defaultWorkspaceName || "My Workspace"
    
    // Generate unique slug
    const baseSlug = userName
      ? userName.toLowerCase().replace(/[^a-z0-9]/g, "-")
      : `workspace-${userId.slice(0, 8)}`
    
    let slug = baseSlug
    let counter = 1

    while (await this.adapter.getWorkspaceBySlug!(slug)) {
      slug = `${baseSlug}-${counter}`
      counter++
    }

    return this.createWorkspace(userId, { name, slug })
  }

  /**
   * Get workspace by ID
   */
  async getWorkspaceById(id: string): Promise<Workspace | null> {
    this.ensureWorkspaceSupport()
    return this.adapter.getWorkspaceById!(id)
  }

  /**
   * Get workspace by slug
   */
  async getWorkspaceBySlug(slug: string): Promise<Workspace | null> {
    this.ensureWorkspaceSupport()
    return this.adapter.getWorkspaceBySlug!(slug)
  }

  /**
   * Update workspace
   */
  async updateWorkspace(
    workspaceId: string,
    userId: string,
    data: Partial<{ name: string; settings: Record<string, unknown> }>
  ): Promise<Workspace> {
    this.ensureWorkspaceSupport()

    // Check permissions
    const member = await this.adapter.getWorkspaceMember!(workspaceId, userId)
    if (!member || !["owner", "admin"].includes(member.role)) {
      throw new Error("You don't have permission to update this workspace")
    }

    return this.adapter.updateWorkspace!(workspaceId, data)
  }

  /**
   * Delete workspace
   */
  async deleteWorkspace(workspaceId: string, userId: string): Promise<void> {
    this.ensureWorkspaceSupport()

    // Check permissions - only owner can delete
    const member = await this.adapter.getWorkspaceMember!(workspaceId, userId)
    if (!member || member.role !== "owner") {
      throw new Error("Only the workspace owner can delete this workspace")
    }

    await this.adapter.deleteWorkspace!(workspaceId)
  }

  // -------------------------------------------------------------------------
  // USER WORKSPACES
  // -------------------------------------------------------------------------

  /**
   * Get all workspaces for a user
   */
  async getUserWorkspaces(userId: string): Promise<
    Array<{
      workspace: Workspace
      role: WorkspaceRole
    }>
  > {
    this.ensureWorkspaceSupport()
    return this.adapter.getUserWorkspaces!(userId)
  }

  /**
   * Check if user is a member of a workspace
   */
  async isMember(workspaceId: string, userId: string): Promise<boolean> {
    this.ensureWorkspaceSupport()
    const member = await this.adapter.getWorkspaceMember!(workspaceId, userId)
    return !!member
  }

  /**
   * Get user's role in a workspace
   */
  async getUserRole(
    workspaceId: string,
    userId: string
  ): Promise<WorkspaceRole | null> {
    this.ensureWorkspaceSupport()
    const member = await this.adapter.getWorkspaceMember!(workspaceId, userId)
    return member?.role || null
  }

  /**
   * Check if user has required role
   */
  async hasRole(
    workspaceId: string,
    userId: string,
    requiredRoles: WorkspaceRole[]
  ): Promise<boolean> {
    const role = await this.getUserRole(workspaceId, userId)
    return role ? requiredRoles.includes(role) : false
  }

  // -------------------------------------------------------------------------
  // HELPERS
  // -------------------------------------------------------------------------

  private ensureWorkspaceSupport(): void {
    if (!this.adapter.createWorkspace) {
      throw new WorkspaceNotSupportedError()
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

let workspaceServiceInstance: WorkspaceService | null = null

/**
 * Create a WorkspaceService instance
 */
export function createWorkspaceService(
  adapter?: DatabaseAdapter,
  config?: AuthConfig
): WorkspaceService {
  const resolvedAdapter = adapter || getAdapter()
  const resolvedConfig = config || getAuthConfig()

  return new WorkspaceService(resolvedAdapter, resolvedConfig)
}

/**
 * Get the WorkspaceService singleton instance
 */
export function getWorkspaceService(): WorkspaceService {
  if (!workspaceServiceInstance) {
    workspaceServiceInstance = createWorkspaceService()
  }
  return workspaceServiceInstance
}

/**
 * Reset the WorkspaceService instance (for testing)
 */
export function resetWorkspaceService(): void {
  workspaceServiceInstance = null
}
