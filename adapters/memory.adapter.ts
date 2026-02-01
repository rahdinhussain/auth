import { randomUUID } from "crypto"
import type { DatabaseAdapter } from "./types"
import {
  UserNotFoundError,
  DuplicateEmailError,
} from "./types"
import type {
  User,
  Session,
  OTP,
  OTPType,
  OAuthAccount,
  OAuthProvider,
  Workspace,
  WorkspaceMember,
  WorkspaceInvitation,
  WorkspaceRole,
} from "../types"

// ============================================================================
// IN-MEMORY DATABASE ADAPTER (for testing)
// ============================================================================

interface MemoryUser extends User {
  passwordHash: string
}

export class MemoryAdapter implements DatabaseAdapter {
  private users = new Map<string, MemoryUser>()
  private sessions = new Map<string, Session>()
  private otps = new Map<string, OTP>()
  private oauthAccounts = new Map<string, OAuthAccount>()
  private workspaces = new Map<string, Workspace>()
  private workspaceMembers = new Map<string, WorkspaceMember>()
  private workspaceInvitations = new Map<string, WorkspaceInvitation>()

  // -------------------------------------------------------------------------
  // USER OPERATIONS
  // -------------------------------------------------------------------------

  async createUser(data: {
    email: string
    passwordHash: string
    name?: string
    emailVerified?: boolean
  }): Promise<User> {
    const existingUser = Array.from(this.users.values()).find(
      (u) => u.email === data.email.toLowerCase()
    )
    if (existingUser) {
      throw new DuplicateEmailError(data.email)
    }

    const now = new Date().toISOString()
    const user: MemoryUser = {
      id: randomUUID(),
      email: data.email.toLowerCase(),
      name: data.name || null,
      avatarUrl: null,
      emailVerified: data.emailVerified ?? false,
      passwordHash: data.passwordHash,
      createdAt: now,
      updatedAt: now,
    }

    this.users.set(user.id, user)
    return this.stripPasswordHash(user)
  }

  async getUserById(id: string): Promise<User | null> {
    const user = this.users.get(id)
    return user ? this.stripPasswordHash(user) : null
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const user = Array.from(this.users.values()).find(
      (u) => u.email === email.toLowerCase()
    )
    return user ? this.stripPasswordHash(user) : null
  }

  async updateUser(id: string, data: Partial<{
    email: string
    passwordHash: string
    name: string | null
    avatarUrl: string | null
    emailVerified: boolean
  }>): Promise<User> {
    const user = this.users.get(id)
    if (!user) {
      throw new UserNotFoundError(id)
    }

    const updated: MemoryUser = {
      ...user,
      ...data,
      email: data.email ? data.email.toLowerCase() : user.email,
      updatedAt: new Date().toISOString(),
    }
    this.users.set(id, updated)
    return this.stripPasswordHash(updated)
  }

  async deleteUser(id: string): Promise<void> {
    this.users.delete(id)
    // Cascade delete
    this.sessions.forEach((s, key) => {
      if (s.userId === id) this.sessions.delete(key)
    })
    this.otps.forEach((o, key) => {
      if (o.userId === id) this.otps.delete(key)
    })
    this.oauthAccounts.forEach((a, key) => {
      if (a.userId === id) this.oauthAccounts.delete(key)
    })
  }

  async getUserPasswordHash(userId: string): Promise<string | null> {
    const user = this.users.get(userId)
    return user?.passwordHash || null
  }

  // -------------------------------------------------------------------------
  // SESSION OPERATIONS
  // -------------------------------------------------------------------------

  async createSession(data: {
    userId: string
    token: string
    expiresAt: Date
    userAgent?: string
    ipAddress?: string
  }): Promise<Session> {
    const session: Session = {
      id: randomUUID(),
      userId: data.userId,
      token: data.token,
      expiresAt: data.expiresAt.toISOString(),
      createdAt: new Date().toISOString(),
      userAgent: data.userAgent || null,
      ipAddress: data.ipAddress || null,
    }
    this.sessions.set(session.id, session)
    return session
  }

  async getSessionById(id: string): Promise<Session | null> {
    return this.sessions.get(id) || null
  }

  async getSessionByToken(token: string): Promise<Session | null> {
    return Array.from(this.sessions.values()).find((s) => s.token === token) || null
  }

  async getUserSessions(userId: string): Promise<Session[]> {
    return Array.from(this.sessions.values()).filter((s) => s.userId === userId)
  }

  async deleteSession(id: string): Promise<void> {
    this.sessions.delete(id)
  }

  async deleteSessionByToken(token: string): Promise<void> {
    const session = Array.from(this.sessions.entries()).find(([, s]) => s.token === token)
    if (session) {
      this.sessions.delete(session[0])
    }
  }

  async deleteUserSessions(userId: string): Promise<void> {
    this.sessions.forEach((s, key) => {
      if (s.userId === userId) this.sessions.delete(key)
    })
  }

  async deleteExpiredSessions(): Promise<number> {
    const now = new Date().toISOString()
    let count = 0
    this.sessions.forEach((s, key) => {
      if (s.expiresAt < now) {
        this.sessions.delete(key)
        count++
      }
    })
    return count
  }

  // -------------------------------------------------------------------------
  // OTP OPERATIONS
  // -------------------------------------------------------------------------

  async createOTP(data: {
    userId: string
    code: string
    type: OTPType
    expiresAt: Date
  }): Promise<OTP> {
    await this.deleteUserOTPs(data.userId, data.type)

    const otp: OTP = {
      id: randomUUID(),
      userId: data.userId,
      code: data.code,
      type: data.type,
      expiresAt: data.expiresAt.toISOString(),
      attempts: 0,
      verified: false,
      createdAt: new Date().toISOString(),
    }
    this.otps.set(otp.id, otp)
    return otp
  }

  async getOTP(userId: string, type: OTPType): Promise<OTP | null> {
    const now = new Date().toISOString()
    return (
      Array.from(this.otps.values()).find(
        (o) =>
          o.userId === userId &&
          o.type === type &&
          !o.verified &&
          o.expiresAt > now
      ) || null
    )
  }

  async getOTPByCode(code: string, type: OTPType): Promise<OTP | null> {
    const now = new Date().toISOString()
    return (
      Array.from(this.otps.values()).find(
        (o) =>
          o.code === code &&
          o.type === type &&
          !o.verified &&
          o.expiresAt > now
      ) || null
    )
  }

  async incrementOTPAttempts(id: string): Promise<void> {
    const otp = this.otps.get(id)
    if (otp) {
      this.otps.set(id, { ...otp, attempts: otp.attempts + 1 })
    }
  }

  async markOTPVerified(id: string): Promise<void> {
    const otp = this.otps.get(id)
    if (otp) {
      this.otps.set(id, { ...otp, verified: true })
    }
  }

  async deleteOTP(id: string): Promise<void> {
    this.otps.delete(id)
  }

  async deleteUserOTPs(userId: string, type?: OTPType): Promise<void> {
    this.otps.forEach((o, key) => {
      if (o.userId === userId && (!type || o.type === type)) {
        this.otps.delete(key)
      }
    })
  }

  async deleteExpiredOTPs(): Promise<number> {
    const now = new Date().toISOString()
    let count = 0
    this.otps.forEach((o, key) => {
      if (o.expiresAt < now) {
        this.otps.delete(key)
        count++
      }
    })
    return count
  }

  // -------------------------------------------------------------------------
  // OAUTH OPERATIONS
  // -------------------------------------------------------------------------

  async createOAuthAccount(data: {
    userId: string
    provider: OAuthProvider
    providerId: string
    accessToken?: string
    refreshToken?: string
    expiresAt?: Date
  }): Promise<OAuthAccount> {
    const account: OAuthAccount = {
      id: randomUUID(),
      userId: data.userId,
      provider: data.provider,
      providerId: data.providerId,
      accessToken: data.accessToken || null,
      refreshToken: data.refreshToken || null,
      expiresAt: data.expiresAt?.toISOString() || null,
      createdAt: new Date().toISOString(),
    }
    this.oauthAccounts.set(account.id, account)
    return account
  }

  async getOAuthAccount(
    provider: OAuthProvider,
    providerId: string
  ): Promise<OAuthAccount | null> {
    return (
      Array.from(this.oauthAccounts.values()).find(
        (a) => a.provider === provider && a.providerId === providerId
      ) || null
    )
  }

  async getUserOAuthAccounts(userId: string): Promise<OAuthAccount[]> {
    return Array.from(this.oauthAccounts.values()).filter(
      (a) => a.userId === userId
    )
  }

  async updateOAuthAccount(
    id: string,
    data: {
      accessToken?: string
      refreshToken?: string
      expiresAt?: Date
    }
  ): Promise<OAuthAccount> {
    const account = this.oauthAccounts.get(id)
    if (!account) {
      throw new Error("OAuth account not found")
    }
    const updated: OAuthAccount = {
      ...account,
      accessToken: data.accessToken ?? account.accessToken,
      refreshToken: data.refreshToken ?? account.refreshToken,
      expiresAt: data.expiresAt?.toISOString() ?? account.expiresAt,
    }
    this.oauthAccounts.set(id, updated)
    return updated
  }

  async deleteOAuthAccount(id: string): Promise<void> {
    this.oauthAccounts.delete(id)
  }

  // -------------------------------------------------------------------------
  // WORKSPACE OPERATIONS
  // -------------------------------------------------------------------------

  async createWorkspace(data: {
    name: string
    slug: string
    plan?: string
    settings?: Record<string, unknown>
    ownerId: string
  }): Promise<Workspace> {
    const now = new Date().toISOString()
    const workspace: Workspace = {
      id: randomUUID(),
      name: data.name,
      slug: data.slug,
      plan: (data.plan as Workspace["plan"]) || "free",
      settings: data.settings,
      createdAt: now,
      updatedAt: now,
    }
    this.workspaces.set(workspace.id, workspace)

    // Add owner as member
    await this.addWorkspaceMember({
      workspaceId: workspace.id,
      userId: data.ownerId,
      role: "owner",
    })

    return workspace
  }

  async getWorkspaceById(id: string): Promise<Workspace | null> {
    return this.workspaces.get(id) || null
  }

  async getWorkspaceBySlug(slug: string): Promise<Workspace | null> {
    return (
      Array.from(this.workspaces.values()).find((w) => w.slug === slug) || null
    )
  }

  async updateWorkspace(id: string, data: Partial<{
    name: string
    slug: string
    plan: string
    settings: Record<string, unknown>
  }>): Promise<Workspace> {
    const workspace = this.workspaces.get(id)
    if (!workspace) {
      throw new Error("Workspace not found")
    }
    const updated: Workspace = {
      ...workspace,
      ...data,
      plan: (data.plan as Workspace["plan"]) ?? workspace.plan,
      updatedAt: new Date().toISOString(),
    }
    this.workspaces.set(id, updated)
    return updated
  }

  async deleteWorkspace(id: string): Promise<void> {
    this.workspaces.delete(id)
    this.workspaceMembers.forEach((m, key) => {
      if (m.workspaceId === id) this.workspaceMembers.delete(key)
    })
    this.workspaceInvitations.forEach((i, key) => {
      if (i.workspaceId === id) this.workspaceInvitations.delete(key)
    })
  }

  // -------------------------------------------------------------------------
  // WORKSPACE MEMBER OPERATIONS
  // -------------------------------------------------------------------------

  async addWorkspaceMember(data: {
    workspaceId: string
    userId: string
    role: WorkspaceRole
    invitedBy?: string
  }): Promise<WorkspaceMember> {
    const now = new Date().toISOString()
    const member: WorkspaceMember = {
      id: randomUUID(),
      workspaceId: data.workspaceId,
      userId: data.userId,
      role: data.role,
      joinedAt: now,
      createdAt: now,
    }
    this.workspaceMembers.set(member.id, member)
    return member
  }

  async getWorkspaceMember(
    workspaceId: string,
    userId: string
  ): Promise<WorkspaceMember | null> {
    return (
      Array.from(this.workspaceMembers.values()).find(
        (m) => m.workspaceId === workspaceId && m.userId === userId
      ) || null
    )
  }

  async getWorkspaceMembers(workspaceId: string): Promise<Array<WorkspaceMember & { user: User }>> {
    const members = Array.from(this.workspaceMembers.values()).filter(
      (m) => m.workspaceId === workspaceId
    )
    return members.map((m) => ({
      ...m,
      user: this.stripPasswordHash(this.users.get(m.userId)!),
    }))
  }

  async getUserWorkspaces(userId: string): Promise<Array<{
    workspace: Workspace
    role: WorkspaceRole
  }>> {
    const memberships = Array.from(this.workspaceMembers.values()).filter(
      (m) => m.userId === userId
    )
    return memberships
      .map((m) => {
        const workspace = this.workspaces.get(m.workspaceId)
        return workspace ? { workspace, role: m.role } : null
      })
      .filter(Boolean) as Array<{ workspace: Workspace; role: WorkspaceRole }>
  }

  async updateWorkspaceMemberRole(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole
  ): Promise<WorkspaceMember> {
    const member = Array.from(this.workspaceMembers.entries()).find(
      ([, m]) => m.workspaceId === workspaceId && m.userId === userId
    )
    if (!member) {
      throw new Error("Member not found")
    }
    const updated = { ...member[1], role }
    this.workspaceMembers.set(member[0], updated)
    return updated
  }

  async removeWorkspaceMember(workspaceId: string, userId: string): Promise<void> {
    this.workspaceMembers.forEach((m, key) => {
      if (m.workspaceId === workspaceId && m.userId === userId) {
        this.workspaceMembers.delete(key)
      }
    })
  }

  // -------------------------------------------------------------------------
  // WORKSPACE INVITATION OPERATIONS
  // -------------------------------------------------------------------------

  async createWorkspaceInvitation(data: {
    workspaceId: string
    email: string
    role: WorkspaceRole
    token: string
    invitedBy: string
    expiresAt: Date
  }): Promise<WorkspaceInvitation> {
    const invitation: WorkspaceInvitation = {
      id: randomUUID(),
      workspaceId: data.workspaceId,
      email: data.email.toLowerCase(),
      role: data.role,
      token: data.token,
      invitedBy: data.invitedBy,
      expiresAt: data.expiresAt.toISOString(),
      acceptedAt: null,
      createdAt: new Date().toISOString(),
    }
    this.workspaceInvitations.set(invitation.id, invitation)
    return invitation
  }

  async getWorkspaceInvitationByToken(token: string): Promise<WorkspaceInvitation | null> {
    const now = new Date().toISOString()
    return (
      Array.from(this.workspaceInvitations.values()).find(
        (i) => i.token === token && !i.acceptedAt && i.expiresAt > now
      ) || null
    )
  }

  async getWorkspaceInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
    return Array.from(this.workspaceInvitations.values()).filter(
      (i) => i.workspaceId === workspaceId && !i.acceptedAt
    )
  }

  async acceptWorkspaceInvitation(token: string): Promise<WorkspaceInvitation> {
    const invitation = Array.from(this.workspaceInvitations.entries()).find(
      ([, i]) => i.token === token
    )
    if (!invitation) {
      throw new Error("Invitation not found")
    }
    const updated = { ...invitation[1], acceptedAt: new Date().toISOString() }
    this.workspaceInvitations.set(invitation[0], updated)
    return updated
  }

  async deleteWorkspaceInvitation(id: string): Promise<void> {
    this.workspaceInvitations.delete(id)
  }

  async deleteExpiredInvitations(): Promise<number> {
    const now = new Date().toISOString()
    let count = 0
    this.workspaceInvitations.forEach((i, key) => {
      if (i.expiresAt < now && !i.acceptedAt) {
        this.workspaceInvitations.delete(key)
        count++
      }
    })
    return count
  }

  // -------------------------------------------------------------------------
  // UTILITY
  // -------------------------------------------------------------------------

  async isReady(): Promise<boolean> {
    return true
  }

  async close(): Promise<void> {
    // Nothing to close
  }

  /**
   * Clear all data (for testing)
   */
  clear(): void {
    this.users.clear()
    this.sessions.clear()
    this.otps.clear()
    this.oauthAccounts.clear()
    this.workspaces.clear()
    this.workspaceMembers.clear()
    this.workspaceInvitations.clear()
  }

  private stripPasswordHash(user: MemoryUser): User {
    const { passwordHash: _, ...rest } = user
    return rest
  }
}

/**
 * Create a memory adapter instance
 */
export function createMemoryAdapter(): MemoryAdapter {
  return new MemoryAdapter()
}
