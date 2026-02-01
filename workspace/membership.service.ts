import type { DatabaseAdapter } from "../adapters/types"
import { getAdapter, WorkspaceNotSupportedError } from "../adapters"
import { getAuthConfig, type AuthConfig } from "../config"
import type {
  User,
  WorkspaceMember,
  WorkspaceInvitation,
  WorkspaceRole,
} from "../types"
import { createEmailService, type EmailService } from "../services/email.service"

// ============================================================================
// MEMBERSHIP SERVICE
// ============================================================================

export class MembershipService {
  private adapter: DatabaseAdapter
  private config: AuthConfig
  private emailService: EmailService
  private appUrl: string

  constructor(
    adapter: DatabaseAdapter,
    config: AuthConfig,
    emailService: EmailService,
    appUrl: string
  ) {
    this.adapter = adapter
    this.config = config
    this.emailService = emailService
    this.appUrl = appUrl
  }

  // -------------------------------------------------------------------------
  // MEMBER MANAGEMENT
  // -------------------------------------------------------------------------

  /**
   * Get all members of a workspace
   */
  async getMembers(workspaceId: string): Promise<
    Array<WorkspaceMember & { user: User }>
  > {
    this.ensureWorkspaceSupport()
    return this.adapter.getWorkspaceMembers!(workspaceId)
  }

  /**
   * Add a member to a workspace
   */
  async addMember(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
    addedBy: string
  ): Promise<WorkspaceMember> {
    this.ensureWorkspaceSupport()

    // Check if user is already a member
    const existing = await this.adapter.getWorkspaceMember!(workspaceId, userId)
    if (existing) {
      throw new Error("User is already a member of this workspace")
    }

    // Check permissions of the person adding
    const adderRole = await this.adapter.getWorkspaceMember!(workspaceId, addedBy)
    if (!adderRole || !["owner", "admin"].includes(adderRole.role)) {
      throw new Error("You don't have permission to add members")
    }

    // Can't add owner role
    if (role === "owner") {
      throw new Error("Cannot add a member with owner role")
    }

    return this.adapter.addWorkspaceMember!({
      workspaceId,
      userId,
      role,
      invitedBy: addedBy,
    })
  }

  /**
   * Update a member's role
   */
  async updateMemberRole(
    workspaceId: string,
    userId: string,
    newRole: WorkspaceRole,
    updatedBy: string
  ): Promise<WorkspaceMember> {
    this.ensureWorkspaceSupport()

    // Check permissions
    const updaterMember = await this.adapter.getWorkspaceMember!(workspaceId, updatedBy)
    if (!updaterMember || !["owner", "admin"].includes(updaterMember.role)) {
      throw new Error("You don't have permission to update member roles")
    }

    // Get target member
    const targetMember = await this.adapter.getWorkspaceMember!(workspaceId, userId)
    if (!targetMember) {
      throw new Error("Member not found")
    }

    // Can't change owner role unless you're the owner
    if (targetMember.role === "owner" && updaterMember.role !== "owner") {
      throw new Error("Only the owner can change the owner role")
    }

    // Can't promote to owner
    if (newRole === "owner") {
      throw new Error("Cannot promote to owner role")
    }

    // Admins can't change other admins
    if (
      updaterMember.role === "admin" &&
      targetMember.role === "admin" &&
      updatedBy !== userId
    ) {
      throw new Error("Admins cannot change other admin roles")
    }

    return this.adapter.updateWorkspaceMemberRole!(workspaceId, userId, newRole)
  }

  /**
   * Remove a member from a workspace
   */
  async removeMember(
    workspaceId: string,
    userId: string,
    removedBy: string
  ): Promise<void> {
    this.ensureWorkspaceSupport()

    // Get target member
    const targetMember = await this.adapter.getWorkspaceMember!(workspaceId, userId)
    if (!targetMember) {
      throw new Error("Member not found")
    }

    // Can't remove owner
    if (targetMember.role === "owner") {
      throw new Error("Cannot remove the workspace owner")
    }

    // Check permissions (or allow self-removal)
    if (userId !== removedBy) {
      const removerMember = await this.adapter.getWorkspaceMember!(
        workspaceId,
        removedBy
      )
      if (!removerMember || !["owner", "admin"].includes(removerMember.role)) {
        throw new Error("You don't have permission to remove members")
      }

      // Admins can't remove other admins
      if (removerMember.role === "admin" && targetMember.role === "admin") {
        throw new Error("Admins cannot remove other admins")
      }
    }

    await this.adapter.removeWorkspaceMember!(workspaceId, userId)
  }

  /**
   * Leave a workspace
   */
  async leaveWorkspace(workspaceId: string, userId: string): Promise<void> {
    this.ensureWorkspaceSupport()

    const member = await this.adapter.getWorkspaceMember!(workspaceId, userId)
    if (!member) {
      throw new Error("You are not a member of this workspace")
    }

    // Owner can't leave
    if (member.role === "owner") {
      throw new Error(
        "The owner cannot leave the workspace. Transfer ownership first or delete the workspace."
      )
    }

    await this.adapter.removeWorkspaceMember!(workspaceId, userId)
  }

  /**
   * Transfer ownership
   */
  async transferOwnership(
    workspaceId: string,
    currentOwnerId: string,
    newOwnerId: string
  ): Promise<void> {
    this.ensureWorkspaceSupport()

    // Verify current owner
    const currentOwner = await this.adapter.getWorkspaceMember!(
      workspaceId,
      currentOwnerId
    )
    if (!currentOwner || currentOwner.role !== "owner") {
      throw new Error("Only the owner can transfer ownership")
    }

    // Verify new owner is a member
    const newOwner = await this.adapter.getWorkspaceMember!(workspaceId, newOwnerId)
    if (!newOwner) {
      throw new Error("New owner must be a member of the workspace")
    }

    // Transfer ownership
    await this.adapter.updateWorkspaceMemberRole!(workspaceId, newOwnerId, "owner")
    await this.adapter.updateWorkspaceMemberRole!(workspaceId, currentOwnerId, "admin")
  }

  // -------------------------------------------------------------------------
  // INVITATIONS
  // -------------------------------------------------------------------------

  /**
   * Invite a user to a workspace
   */
  async invite(
    workspaceId: string,
    email: string,
    role: WorkspaceRole,
    invitedBy: string
  ): Promise<WorkspaceInvitation> {
    this.ensureWorkspaceSupport()

    // Check permissions
    const inviter = await this.adapter.getWorkspaceMember!(workspaceId, invitedBy)
    if (!inviter || !["owner", "admin"].includes(inviter.role)) {
      throw new Error("You don't have permission to invite members")
    }

    // Can't invite as owner
    if (role === "owner") {
      throw new Error("Cannot invite with owner role")
    }

    // Check if user is already a member
    const user = await this.adapter.getUserByEmail(email)
    if (user) {
      const existing = await this.adapter.getWorkspaceMember!(workspaceId, user.id)
      if (existing) {
        throw new Error("User is already a member of this workspace")
      }
    }

    // Generate invitation token
    const token = this.generateToken()
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days

    const invitation = await this.adapter.createWorkspaceInvitation!({
      workspaceId,
      email: email.toLowerCase(),
      role,
      token,
      invitedBy,
      expiresAt,
    })

    // Get workspace and inviter info for email
    const workspace = await this.adapter.getWorkspaceById!(workspaceId)
    const inviterUser = await this.adapter.getUserById(invitedBy)

    // Send invitation email
    if (workspace && inviterUser) {
      const inviteUrl = `${this.appUrl}/invite/${token}`
      await this.emailService.sendWorkspaceInvitationEmail(
        email,
        inviteUrl,
        workspace.name,
        inviterUser.name || inviterUser.email
      )
    }

    return invitation
  }

  /**
   * Get pending invitations for a workspace
   */
  async getInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
    this.ensureWorkspaceSupport()
    return this.adapter.getWorkspaceInvitations!(workspaceId)
  }

  /**
   * Accept an invitation
   */
  async acceptInvitation(
    token: string,
    userId: string
  ): Promise<{ workspaceId: string }> {
    this.ensureWorkspaceSupport()

    const invitation = await this.adapter.getWorkspaceInvitationByToken!(token)
    if (!invitation) {
      throw new Error("Invalid or expired invitation")
    }

    // Verify email matches
    const user = await this.adapter.getUserById(userId)
    if (!user || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new Error("This invitation was sent to a different email address")
    }

    // Check if already a member
    const existing = await this.adapter.getWorkspaceMember!(
      invitation.workspaceId,
      userId
    )
    if (existing) {
      throw new Error("You are already a member of this workspace")
    }

    // Add as member
    await this.adapter.addWorkspaceMember!({
      workspaceId: invitation.workspaceId,
      userId,
      role: invitation.role,
      invitedBy: invitation.invitedBy,
    })

    // Mark invitation as accepted
    await this.adapter.acceptWorkspaceInvitation!(token)

    return { workspaceId: invitation.workspaceId }
  }

  /**
   * Cancel an invitation
   */
  async cancelInvitation(
    invitationId: string,
    cancelledBy: string
  ): Promise<void> {
    this.ensureWorkspaceSupport()

    // Get invitation to check workspace
    const invitations = await this.adapter.getWorkspaceInvitations!(invitationId)
    const invitation = invitations.find((i) => i.id === invitationId)

    if (!invitation) {
      throw new Error("Invitation not found")
    }

    // Check permissions
    const member = await this.adapter.getWorkspaceMember!(
      invitation.workspaceId,
      cancelledBy
    )
    if (!member || !["owner", "admin"].includes(member.role)) {
      throw new Error("You don't have permission to cancel invitations")
    }

    await this.adapter.deleteWorkspaceInvitation!(invitationId)
  }

  // -------------------------------------------------------------------------
  // HELPERS
  // -------------------------------------------------------------------------

  private ensureWorkspaceSupport(): void {
    if (!this.adapter.createWorkspace) {
      throw new WorkspaceNotSupportedError()
    }
  }

  private generateToken(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  }
}

// ============================================================================
// FACTORY
// ============================================================================

let membershipServiceInstance: MembershipService | null = null

/**
 * Create a MembershipService instance
 */
export function createMembershipService(
  adapter?: DatabaseAdapter,
  config?: AuthConfig
): MembershipService {
  const resolvedAdapter = adapter || getAdapter()
  const resolvedConfig = config || getAuthConfig()
  const emailService = createEmailService(resolvedConfig)
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"

  return new MembershipService(
    resolvedAdapter,
    resolvedConfig,
    emailService,
    appUrl
  )
}

/**
 * Get the MembershipService singleton instance
 */
export function getMembershipService(): MembershipService {
  if (!membershipServiceInstance) {
    membershipServiceInstance = createMembershipService()
  }
  return membershipServiceInstance
}

/**
 * Reset the MembershipService instance (for testing)
 */
export function resetMembershipService(): void {
  membershipServiceInstance = null
}
