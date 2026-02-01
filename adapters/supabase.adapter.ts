import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type {
  DatabaseAdapter,
} from "./types"
import {
  AdapterError,
  DuplicateEmailError,
  UserNotFoundError,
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
// SUPABASE DATABASE ADAPTER
// ============================================================================

export interface SupabaseAdapterConfig {
  supabaseUrl: string
  supabaseServiceRoleKey: string
  supabaseAnonKey?: string
}

export class SupabaseAdapter implements DatabaseAdapter {
  private client: SupabaseClient
  private config: SupabaseAdapterConfig

  constructor(config: SupabaseAdapterConfig) {
    this.config = config
    this.client = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  }

  // -------------------------------------------------------------------------
  // USER OPERATIONS
  // -------------------------------------------------------------------------

  async createUser(data: {
    email: string
    passwordHash: string
    name?: string
    emailVerified?: boolean
  }): Promise<User> {
    // First create user in Supabase Auth
    const { data: authData, error: authError } = await this.client.auth.admin.createUser({
      email: data.email,
      password: data.passwordHash, // Note: Supabase will hash this again
      email_confirm: data.emailVerified ?? false,
      user_metadata: {
        name: data.name,
      },
    })

    if (authError) {
      if (authError.message.includes("already been registered")) {
        throw new DuplicateEmailError(data.email)
      }
      throw new AdapterError(`Failed to create user: ${authError.message}`, "CREATE_USER_FAILED", authError)
    }

    if (!authData.user) {
      throw new AdapterError("Failed to create user: no user returned", "CREATE_USER_FAILED")
    }

    // The trigger should auto-create the user profile, but let's ensure it exists
    const { data: profile, error: profileError } = await this.client
      .from("auth_users")
      .select("*")
      .eq("id", authData.user.id)
      .single()

    // If profile doesn't exist (trigger might not be set up), create it
    if (profileError || !profile) {
      const { data: newProfile, error: insertError } = await this.client
        .from("auth_users")
        .insert({
          id: authData.user.id,
          email: data.email,
          name: data.name || null,
          email_verified: data.emailVerified ?? false,
          password_hash: data.passwordHash,
        })
        .select()
        .single()

      if (insertError) {
        throw new AdapterError(`Failed to create user profile: ${insertError.message}`, "CREATE_USER_FAILED", insertError)
      }

      return this.mapUser(newProfile)
    }

    return this.mapUser(profile)
  }

  async getUserById(id: string): Promise<User | null> {
    const { data, error } = await this.client
      .from("auth_users")
      .select("*")
      .eq("id", id)
      .single()

    if (error || !data) {
      return null
    }

    return this.mapUser(data)
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const { data, error } = await this.client
      .from("auth_users")
      .select("*")
      .eq("email", email.toLowerCase())
      .single()

    if (error || !data) {
      return null
    }

    return this.mapUser(data)
  }

  async updateUser(id: string, data: Partial<{
    email: string
    passwordHash: string
    name: string | null
    avatarUrl: string | null
    emailVerified: boolean
  }>): Promise<User> {
    const updateData: Record<string, unknown> = {}
    
    if (data.email !== undefined) updateData.email = data.email.toLowerCase()
    if (data.name !== undefined) updateData.name = data.name
    if (data.avatarUrl !== undefined) updateData.avatar_url = data.avatarUrl
    if (data.emailVerified !== undefined) updateData.email_verified = data.emailVerified
    if (data.passwordHash !== undefined) updateData.password_hash = data.passwordHash

    const { data: updated, error } = await this.client
      .from("auth_users")
      .update(updateData)
      .eq("id", id)
      .select()
      .single()

    if (error || !updated) {
      throw new UserNotFoundError(id)
    }

    // If password changed, update Supabase Auth too
    if (data.passwordHash) {
      await this.client.auth.admin.updateUserById(id, {
        password: data.passwordHash,
      })
    }

    return this.mapUser(updated)
  }

  async deleteUser(id: string): Promise<void> {
    // Delete from auth_users first
    await this.client.from("auth_users").delete().eq("id", id)
    
    // Then delete from Supabase Auth
    await this.client.auth.admin.deleteUser(id)
  }

  async getUserPasswordHash(userId: string): Promise<string | null> {
    const { data, error } = await this.client
      .from("auth_users")
      .select("password_hash")
      .eq("id", userId)
      .single()

    if (error || !data) {
      return null
    }

    return data.password_hash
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
    const { data: session, error } = await this.client
      .from("auth_sessions")
      .insert({
        user_id: data.userId,
        token: data.token,
        expires_at: data.expiresAt.toISOString(),
        user_agent: data.userAgent || null,
        ip_address: data.ipAddress || null,
      })
      .select()
      .single()

    if (error || !session) {
      throw new AdapterError(`Failed to create session: ${error?.message}`, "CREATE_SESSION_FAILED", error)
    }

    return this.mapSession(session)
  }

  async getSessionById(id: string): Promise<Session | null> {
    const { data, error } = await this.client
      .from("auth_sessions")
      .select("*")
      .eq("id", id)
      .single()

    if (error || !data) {
      return null
    }

    return this.mapSession(data)
  }

  async getSessionByToken(token: string): Promise<Session | null> {
    const { data, error } = await this.client
      .from("auth_sessions")
      .select("*")
      .eq("token", token)
      .single()

    if (error || !data) {
      return null
    }

    return this.mapSession(data)
  }

  async getUserSessions(userId: string): Promise<Session[]> {
    const { data, error } = await this.client
      .from("auth_sessions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })

    if (error || !data) {
      return []
    }

    return data.map(this.mapSession)
  }

  async deleteSession(id: string): Promise<void> {
    await this.client.from("auth_sessions").delete().eq("id", id)
  }

  async deleteSessionByToken(token: string): Promise<void> {
    await this.client.from("auth_sessions").delete().eq("token", token)
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.client.from("auth_sessions").delete().eq("user_id", userId)
  }

  async deleteExpiredSessions(): Promise<number> {
    const { count, error } = await this.client
      .from("auth_sessions")
      .delete({ count: "exact" })
      .lt("expires_at", new Date().toISOString())

    if (error) {
      throw new AdapterError(`Failed to delete expired sessions: ${error.message}`, "DELETE_SESSIONS_FAILED", error)
    }

    return count || 0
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
    // Delete any existing OTPs of this type for the user
    await this.deleteUserOTPs(data.userId, data.type)

    const { data: otp, error } = await this.client
      .from("auth_otps")
      .insert({
        user_id: data.userId,
        code: data.code,
        type: data.type,
        expires_at: data.expiresAt.toISOString(),
        attempts: 0,
        verified: false,
      })
      .select()
      .single()

    if (error || !otp) {
      throw new AdapterError(`Failed to create OTP: ${error?.message}`, "CREATE_OTP_FAILED", error)
    }

    return this.mapOTP(otp)
  }

  async getOTP(userId: string, type: OTPType): Promise<OTP | null> {
    const { data, error } = await this.client
      .from("auth_otps")
      .select("*")
      .eq("user_id", userId)
      .eq("type", type)
      .eq("verified", false)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .single()

    if (error || !data) {
      return null
    }

    return this.mapOTP(data)
  }

  async getOTPByCode(code: string, type: OTPType): Promise<OTP | null> {
    const { data, error } = await this.client
      .from("auth_otps")
      .select("*")
      .eq("code", code)
      .eq("type", type)
      .eq("verified", false)
      .gt("expires_at", new Date().toISOString())
      .single()

    if (error || !data) {
      return null
    }

    return this.mapOTP(data)
  }

  async incrementOTPAttempts(id: string): Promise<void> {
    await this.client.rpc("increment_otp_attempts", { otp_id: id })
  }

  async markOTPVerified(id: string): Promise<void> {
    await this.client
      .from("auth_otps")
      .update({ verified: true })
      .eq("id", id)
  }

  async deleteOTP(id: string): Promise<void> {
    await this.client.from("auth_otps").delete().eq("id", id)
  }

  async deleteUserOTPs(userId: string, type?: OTPType): Promise<void> {
    let query = this.client.from("auth_otps").delete().eq("user_id", userId)
    if (type) {
      query = query.eq("type", type)
    }
    await query
  }

  async deleteExpiredOTPs(): Promise<number> {
    const { count, error } = await this.client
      .from("auth_otps")
      .delete({ count: "exact" })
      .lt("expires_at", new Date().toISOString())

    if (error) {
      throw new AdapterError(`Failed to delete expired OTPs: ${error.message}`, "DELETE_OTPS_FAILED", error)
    }

    return count || 0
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
    const { data: account, error } = await this.client
      .from("auth_oauth_accounts")
      .insert({
        user_id: data.userId,
        provider: data.provider,
        provider_id: data.providerId,
        access_token: data.accessToken || null,
        refresh_token: data.refreshToken || null,
        expires_at: data.expiresAt?.toISOString() || null,
      })
      .select()
      .single()

    if (error || !account) {
      throw new AdapterError(`Failed to create OAuth account: ${error?.message}`, "CREATE_OAUTH_FAILED", error)
    }

    return this.mapOAuthAccount(account)
  }

  async getOAuthAccount(
    provider: OAuthProvider,
    providerId: string
  ): Promise<OAuthAccount | null> {
    const { data, error } = await this.client
      .from("auth_oauth_accounts")
      .select("*")
      .eq("provider", provider)
      .eq("provider_id", providerId)
      .single()

    if (error || !data) {
      return null
    }

    return this.mapOAuthAccount(data)
  }

  async getUserOAuthAccounts(userId: string): Promise<OAuthAccount[]> {
    const { data, error } = await this.client
      .from("auth_oauth_accounts")
      .select("*")
      .eq("user_id", userId)

    if (error || !data) {
      return []
    }

    return data.map(this.mapOAuthAccount)
  }

  async updateOAuthAccount(
    id: string,
    data: {
      accessToken?: string
      refreshToken?: string
      expiresAt?: Date
    }
  ): Promise<OAuthAccount> {
    const updateData: Record<string, unknown> = {}
    if (data.accessToken !== undefined) updateData.access_token = data.accessToken
    if (data.refreshToken !== undefined) updateData.refresh_token = data.refreshToken
    if (data.expiresAt !== undefined) updateData.expires_at = data.expiresAt.toISOString()

    const { data: updated, error } = await this.client
      .from("auth_oauth_accounts")
      .update(updateData)
      .eq("id", id)
      .select()
      .single()

    if (error || !updated) {
      throw new AdapterError(`Failed to update OAuth account: ${error?.message}`, "UPDATE_OAUTH_FAILED", error)
    }

    return this.mapOAuthAccount(updated)
  }

  async deleteOAuthAccount(id: string): Promise<void> {
    await this.client.from("auth_oauth_accounts").delete().eq("id", id)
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
    const { data: workspace, error } = await this.client
      .from("workspaces")
      .insert({
        name: data.name,
        slug: data.slug,
        plan: data.plan || "free",
        settings: data.settings || {},
      })
      .select()
      .single()

    if (error || !workspace) {
      throw new AdapterError(`Failed to create workspace: ${error?.message}`, "CREATE_WORKSPACE_FAILED", error)
    }

    // Add owner as member
    await this.addWorkspaceMember({
      workspaceId: workspace.id,
      userId: data.ownerId,
      role: "owner",
    })

    return this.mapWorkspace(workspace)
  }

  async getWorkspaceById(id: string): Promise<Workspace | null> {
    const { data, error } = await this.client
      .from("workspaces")
      .select("*")
      .eq("id", id)
      .single()

    if (error || !data) {
      return null
    }

    return this.mapWorkspace(data)
  }

  async getWorkspaceBySlug(slug: string): Promise<Workspace | null> {
    const { data, error } = await this.client
      .from("workspaces")
      .select("*")
      .eq("slug", slug)
      .single()

    if (error || !data) {
      return null
    }

    return this.mapWorkspace(data)
  }

  async updateWorkspace(id: string, data: Partial<{
    name: string
    slug: string
    plan: string
    settings: Record<string, unknown>
  }>): Promise<Workspace> {
    const { data: updated, error } = await this.client
      .from("workspaces")
      .update(data)
      .eq("id", id)
      .select()
      .single()

    if (error || !updated) {
      throw new AdapterError(`Failed to update workspace: ${error?.message}`, "UPDATE_WORKSPACE_FAILED", error)
    }

    return this.mapWorkspace(updated)
  }

  async deleteWorkspace(id: string): Promise<void> {
    await this.client.from("workspaces").delete().eq("id", id)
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
    const { data: member, error } = await this.client
      .from("workspace_members")
      .insert({
        workspace_id: data.workspaceId,
        user_id: data.userId,
        role: data.role,
        invited_by: data.invitedBy || null,
      })
      .select()
      .single()

    if (error || !member) {
      throw new AdapterError(`Failed to add workspace member: ${error?.message}`, "ADD_MEMBER_FAILED", error)
    }

    return this.mapWorkspaceMember(member)
  }

  async getWorkspaceMember(
    workspaceId: string,
    userId: string
  ): Promise<WorkspaceMember | null> {
    const { data, error } = await this.client
      .from("workspace_members")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .single()

    if (error || !data) {
      return null
    }

    return this.mapWorkspaceMember(data)
  }

  async getWorkspaceMembers(workspaceId: string): Promise<Array<WorkspaceMember & { user: User }>> {
    const { data, error } = await this.client
      .from("workspace_members")
      .select(`
        *,
        auth_users:user_id (*)
      `)
      .eq("workspace_id", workspaceId)

    if (error || !data) {
      return []
    }

    return data.map((m) => ({
      ...this.mapWorkspaceMember(m),
      user: this.mapUser(m.auth_users),
    }))
  }

  async getUserWorkspaces(userId: string): Promise<Array<{
    workspace: Workspace
    role: WorkspaceRole
  }>> {
    const { data, error } = await this.client
      .from("workspace_members")
      .select(`
        role,
        workspaces:workspace_id (*)
      `)
      .eq("user_id", userId)

    if (error || !data) {
      return []
    }

    return data
      .filter((m) => m.workspaces)
      .map((m) => ({
        workspace: this.mapWorkspace(m.workspaces as unknown as Record<string, unknown>),
        role: m.role as WorkspaceRole,
      }))
  }

  async updateWorkspaceMemberRole(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole
  ): Promise<WorkspaceMember> {
    const { data, error } = await this.client
      .from("workspace_members")
      .update({ role })
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .select()
      .single()

    if (error || !data) {
      throw new AdapterError(`Failed to update member role: ${error?.message}`, "UPDATE_MEMBER_FAILED", error)
    }

    return this.mapWorkspaceMember(data)
  }

  async removeWorkspaceMember(workspaceId: string, userId: string): Promise<void> {
    await this.client
      .from("workspace_members")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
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
    const { data: invitation, error } = await this.client
      .from("workspace_invitations")
      .insert({
        workspace_id: data.workspaceId,
        email: data.email.toLowerCase(),
        role: data.role,
        token: data.token,
        invited_by: data.invitedBy,
        expires_at: data.expiresAt.toISOString(),
      })
      .select()
      .single()

    if (error || !invitation) {
      throw new AdapterError(`Failed to create invitation: ${error?.message}`, "CREATE_INVITATION_FAILED", error)
    }

    return this.mapWorkspaceInvitation(invitation)
  }

  async getWorkspaceInvitationByToken(token: string): Promise<WorkspaceInvitation | null> {
    const { data, error } = await this.client
      .from("workspace_invitations")
      .select("*")
      .eq("token", token)
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString())
      .single()

    if (error || !data) {
      return null
    }

    return this.mapWorkspaceInvitation(data)
  }

  async getWorkspaceInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
    const { data, error } = await this.client
      .from("workspace_invitations")
      .select("*")
      .eq("workspace_id", workspaceId)
      .is("accepted_at", null)
      .order("created_at", { ascending: false })

    if (error || !data) {
      return []
    }

    return data.map(this.mapWorkspaceInvitation)
  }

  async acceptWorkspaceInvitation(token: string): Promise<WorkspaceInvitation> {
    const { data, error } = await this.client
      .from("workspace_invitations")
      .update({ accepted_at: new Date().toISOString() })
      .eq("token", token)
      .select()
      .single()

    if (error || !data) {
      throw new AdapterError(`Failed to accept invitation: ${error?.message}`, "ACCEPT_INVITATION_FAILED", error)
    }

    return this.mapWorkspaceInvitation(data)
  }

  async deleteWorkspaceInvitation(id: string): Promise<void> {
    await this.client.from("workspace_invitations").delete().eq("id", id)
  }

  async deleteExpiredInvitations(): Promise<number> {
    const { count, error } = await this.client
      .from("workspace_invitations")
      .delete({ count: "exact" })
      .lt("expires_at", new Date().toISOString())
      .is("accepted_at", null)

    if (error) {
      throw new AdapterError(`Failed to delete expired invitations: ${error.message}`, "DELETE_INVITATIONS_FAILED", error)
    }

    return count || 0
  }

  // -------------------------------------------------------------------------
  // UTILITY
  // -------------------------------------------------------------------------

  async isReady(): Promise<boolean> {
    try {
      const { error } = await this.client.from("auth_users").select("id").limit(1)
      return !error
    } catch {
      return false
    }
  }

  async close(): Promise<void> {
    // Supabase client doesn't need explicit cleanup
  }

  // -------------------------------------------------------------------------
  // MAPPERS
  // -------------------------------------------------------------------------

  private mapUser(data: Record<string, unknown>): User {
    return {
      id: data.id as string,
      email: data.email as string,
      name: (data.name as string) || null,
      avatarUrl: (data.avatar_url as string) || null,
      emailVerified: (data.email_verified as boolean) || false,
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string,
    }
  }

  private mapSession(data: Record<string, unknown>): Session {
    return {
      id: data.id as string,
      userId: data.user_id as string,
      token: data.token as string,
      expiresAt: data.expires_at as string,
      createdAt: data.created_at as string,
      userAgent: (data.user_agent as string) || null,
      ipAddress: (data.ip_address as string) || null,
    }
  }

  private mapOTP(data: Record<string, unknown>): OTP {
    return {
      id: data.id as string,
      userId: data.user_id as string,
      code: data.code as string,
      type: data.type as OTPType,
      expiresAt: data.expires_at as string,
      attempts: data.attempts as number,
      verified: data.verified as boolean,
      createdAt: data.created_at as string,
    }
  }

  private mapOAuthAccount(data: Record<string, unknown>): OAuthAccount {
    return {
      id: data.id as string,
      userId: data.user_id as string,
      provider: data.provider as OAuthProvider,
      providerId: data.provider_id as string,
      accessToken: (data.access_token as string) || null,
      refreshToken: (data.refresh_token as string) || null,
      expiresAt: (data.expires_at as string) || null,
      createdAt: data.created_at as string,
    }
  }

  private mapWorkspace(data: Record<string, unknown>): Workspace {
    return {
      id: data.id as string,
      name: data.name as string,
      slug: data.slug as string,
      plan: (data.plan as Workspace["plan"]) || "free",
      settings: data.settings as Record<string, unknown> | undefined,
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string,
    }
  }

  private mapWorkspaceMember(data: Record<string, unknown>): WorkspaceMember {
    return {
      id: data.id as string,
      workspaceId: data.workspace_id as string,
      userId: data.user_id as string,
      role: data.role as WorkspaceRole,
      joinedAt: data.joined_at as string,
      createdAt: data.created_at as string,
    }
  }

  private mapWorkspaceInvitation(data: Record<string, unknown>): WorkspaceInvitation {
    return {
      id: data.id as string,
      workspaceId: data.workspace_id as string,
      email: data.email as string,
      role: data.role as WorkspaceRole,
      token: data.token as string,
      invitedBy: data.invited_by as string,
      expiresAt: data.expires_at as string,
      acceptedAt: (data.accepted_at as string) || null,
      createdAt: data.created_at as string,
    }
  }
}

/**
 * Create a Supabase adapter instance
 */
export function createSupabaseAdapter(config: SupabaseAdapterConfig): SupabaseAdapter {
  return new SupabaseAdapter(config)
}
