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
// DATABASE ADAPTER INTERFACE
// ============================================================================

/**
 * Abstract database adapter interface.
 * Implement this interface to support different databases.
 */
export interface DatabaseAdapter {
  // -------------------------------------------------------------------------
  // USER OPERATIONS
  // -------------------------------------------------------------------------

  /**
   * Create a new user
   */
  createUser(data: {
    email: string
    passwordHash: string
    name?: string
    emailVerified?: boolean
  }): Promise<User>

  /**
   * Get user by ID
   */
  getUserById(id: string): Promise<User | null>

  /**
   * Get user by email
   */
  getUserByEmail(email: string): Promise<User | null>

  /**
   * Update user
   */
  updateUser(id: string, data: Partial<{
    email: string
    passwordHash: string
    name: string | null
    avatarUrl: string | null
    emailVerified: boolean
  }>): Promise<User>

  /**
   * Delete user
   */
  deleteUser(id: string): Promise<void>

  /**
   * Get user's password hash (for verification)
   */
  getUserPasswordHash(userId: string): Promise<string | null>

  // -------------------------------------------------------------------------
  // SESSION OPERATIONS
  // -------------------------------------------------------------------------

  /**
   * Create a new session
   */
  createSession(data: {
    userId: string
    token: string
    expiresAt: Date
    userAgent?: string
    ipAddress?: string
  }): Promise<Session>

  /**
   * Get session by ID
   */
  getSessionById(id: string): Promise<Session | null>

  /**
   * Get session by token
   */
  getSessionByToken(token: string): Promise<Session | null>

  /**
   * Get all sessions for a user
   */
  getUserSessions(userId: string): Promise<Session[]>

  /**
   * Delete session
   */
  deleteSession(id: string): Promise<void>

  /**
   * Delete session by token
   */
  deleteSessionByToken(token: string): Promise<void>

  /**
   * Delete all sessions for a user
   */
  deleteUserSessions(userId: string): Promise<void>

  /**
   * Delete expired sessions
   */
  deleteExpiredSessions(): Promise<number>

  // -------------------------------------------------------------------------
  // OTP OPERATIONS
  // -------------------------------------------------------------------------

  /**
   * Create OTP record
   */
  createOTP(data: {
    userId: string
    code: string
    type: OTPType
    expiresAt: Date
  }): Promise<OTP>

  /**
   * Get OTP by user and type
   */
  getOTP(userId: string, type: OTPType): Promise<OTP | null>

  /**
   * Get OTP by code and type (for verification without user context)
   */
  getOTPByCode(code: string, type: OTPType): Promise<OTP | null>

  /**
   * Increment OTP attempts
   */
  incrementOTPAttempts(id: string): Promise<void>

  /**
   * Mark OTP as verified
   */
  markOTPVerified(id: string): Promise<void>

  /**
   * Delete OTP
   */
  deleteOTP(id: string): Promise<void>

  /**
   * Delete all OTPs for a user
   */
  deleteUserOTPs(userId: string, type?: OTPType): Promise<void>

  /**
   * Delete expired OTPs
   */
  deleteExpiredOTPs(): Promise<number>

  // -------------------------------------------------------------------------
  // OAUTH OPERATIONS
  // -------------------------------------------------------------------------

  /**
   * Create OAuth account link
   */
  createOAuthAccount(data: {
    userId: string
    provider: OAuthProvider
    providerId: string
    accessToken?: string
    refreshToken?: string
    expiresAt?: Date
  }): Promise<OAuthAccount>

  /**
   * Get OAuth account by provider and provider ID
   */
  getOAuthAccount(
    provider: OAuthProvider,
    providerId: string
  ): Promise<OAuthAccount | null>

  /**
   * Get all OAuth accounts for a user
   */
  getUserOAuthAccounts(userId: string): Promise<OAuthAccount[]>

  /**
   * Update OAuth account tokens
   */
  updateOAuthAccount(
    id: string,
    data: {
      accessToken?: string
      refreshToken?: string
      expiresAt?: Date
    }
  ): Promise<OAuthAccount>

  /**
   * Delete OAuth account
   */
  deleteOAuthAccount(id: string): Promise<void>

  // -------------------------------------------------------------------------
  // WORKSPACE OPERATIONS (Optional - throw if not supported)
  // -------------------------------------------------------------------------

  /**
   * Create workspace
   */
  createWorkspace?(data: {
    name: string
    slug: string
    plan?: string
    settings?: Record<string, unknown>
    ownerId: string
  }): Promise<Workspace>

  /**
   * Get workspace by ID
   */
  getWorkspaceById?(id: string): Promise<Workspace | null>

  /**
   * Get workspace by slug
   */
  getWorkspaceBySlug?(slug: string): Promise<Workspace | null>

  /**
   * Update workspace
   */
  updateWorkspace?(id: string, data: Partial<{
    name: string
    slug: string
    plan: string
    settings: Record<string, unknown>
  }>): Promise<Workspace>

  /**
   * Delete workspace
   */
  deleteWorkspace?(id: string): Promise<void>

  // -------------------------------------------------------------------------
  // WORKSPACE MEMBER OPERATIONS
  // -------------------------------------------------------------------------

  /**
   * Add member to workspace
   */
  addWorkspaceMember?(data: {
    workspaceId: string
    userId: string
    role: WorkspaceRole
    invitedBy?: string
  }): Promise<WorkspaceMember>

  /**
   * Get workspace member
   */
  getWorkspaceMember?(
    workspaceId: string,
    userId: string
  ): Promise<WorkspaceMember | null>

  /**
   * Get all members of a workspace
   */
  getWorkspaceMembers?(workspaceId: string): Promise<Array<WorkspaceMember & { user: User }>>

  /**
   * Get all workspaces for a user
   */
  getUserWorkspaces?(userId: string): Promise<Array<{
    workspace: Workspace
    role: WorkspaceRole
  }>>

  /**
   * Update member role
   */
  updateWorkspaceMemberRole?(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole
  ): Promise<WorkspaceMember>

  /**
   * Remove member from workspace
   */
  removeWorkspaceMember?(workspaceId: string, userId: string): Promise<void>

  // -------------------------------------------------------------------------
  // WORKSPACE INVITATION OPERATIONS
  // -------------------------------------------------------------------------

  /**
   * Create invitation
   */
  createWorkspaceInvitation?(data: {
    workspaceId: string
    email: string
    role: WorkspaceRole
    token: string
    invitedBy: string
    expiresAt: Date
  }): Promise<WorkspaceInvitation>

  /**
   * Get invitation by token
   */
  getWorkspaceInvitationByToken?(token: string): Promise<WorkspaceInvitation | null>

  /**
   * Get workspace invitations
   */
  getWorkspaceInvitations?(workspaceId: string): Promise<WorkspaceInvitation[]>

  /**
   * Accept invitation
   */
  acceptWorkspaceInvitation?(token: string): Promise<WorkspaceInvitation>

  /**
   * Delete invitation
   */
  deleteWorkspaceInvitation?(id: string): Promise<void>

  /**
   * Delete expired invitations
   */
  deleteExpiredInvitations?(): Promise<number>

  // -------------------------------------------------------------------------
  // UTILITY
  // -------------------------------------------------------------------------

  /**
   * Check if the adapter is connected/ready
   */
  isReady(): Promise<boolean>

  /**
   * Close/cleanup adapter resources
   */
  close?(): Promise<void>
}

// ============================================================================
// ADAPTER FACTORY TYPE
// ============================================================================

export type AdapterFactory = (config: Record<string, unknown>) => DatabaseAdapter

// ============================================================================
// ADAPTER ERRORS
// ============================================================================

export class AdapterError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly cause?: unknown
  ) {
    super(message)
    this.name = "AdapterError"
  }
}

export class UserNotFoundError extends AdapterError {
  constructor(identifier: string) {
    super(`User not found: ${identifier}`, "USER_NOT_FOUND")
  }
}

export class DuplicateEmailError extends AdapterError {
  constructor(email: string) {
    super(`User with email already exists: ${email}`, "DUPLICATE_EMAIL")
  }
}

export class SessionNotFoundError extends AdapterError {
  constructor(identifier: string) {
    super(`Session not found: ${identifier}`, "SESSION_NOT_FOUND")
  }
}

export class WorkspaceNotFoundError extends AdapterError {
  constructor(identifier: string) {
    super(`Workspace not found: ${identifier}`, "WORKSPACE_NOT_FOUND")
  }
}

export class WorkspaceNotSupportedError extends AdapterError {
  constructor() {
    super("Workspace operations not supported by this adapter", "WORKSPACE_NOT_SUPPORTED")
  }
}
