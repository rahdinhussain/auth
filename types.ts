import { z } from "zod"

// ============================================================================
// USER TYPES
// ============================================================================

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  emailVerified: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type User = z.infer<typeof UserSchema>

export const CreateUserInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().optional(),
})
export type CreateUserInput = z.infer<typeof CreateUserInputSchema>

// ============================================================================
// SESSION TYPES
// ============================================================================

export const SessionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  token: z.string(),
  expiresAt: z.string(),
  createdAt: z.string(),
  userAgent: z.string().nullable(),
  ipAddress: z.string().nullable(),
})
export type Session = z.infer<typeof SessionSchema>

export type TokenPayload = {
  userId: string
  email: string
  sessionId?: string
  type: "access" | "refresh"
  iat: number
  exp: number
}

export type TokenPair = {
  accessToken: string
  refreshToken: string
  expiresAt: Date
}

// ============================================================================
// OTP TYPES
// ============================================================================

export const OTPSchema = z.object({
  id: z.string(),
  userId: z.string(),
  code: z.string(),
  type: z.enum(["email_verification", "password_reset", "login"]),
  expiresAt: z.string(),
  attempts: z.number(),
  verified: z.boolean(),
  createdAt: z.string(),
})
export type OTP = z.infer<typeof OTPSchema>

export type OTPType = "email_verification" | "password_reset" | "login"

// ============================================================================
// OAUTH TYPES
// ============================================================================

export type OAuthProvider = "google" | "github" | "microsoft"

export type OAuthProfile = {
  provider: OAuthProvider
  providerId: string
  email: string
  name: string | null
  avatarUrl: string | null
}

export const OAuthAccountSchema = z.object({
  id: z.string(),
  userId: z.string(),
  provider: z.enum(["google", "github", "microsoft"]),
  providerId: z.string(),
  accessToken: z.string().nullable(),
  refreshToken: z.string().nullable(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
})
export type OAuthAccount = z.infer<typeof OAuthAccountSchema>

// ============================================================================
// WORKSPACE TYPES (Optional)
// ============================================================================

export const WorkspaceRoleSchema = z.enum(["owner", "admin", "member", "viewer"])
export type WorkspaceRole = z.infer<typeof WorkspaceRoleSchema>

export const WorkspacePlanSchema = z.enum(["free", "starter", "pro", "enterprise"])
export type WorkspacePlan = z.infer<typeof WorkspacePlanSchema>

export const WorkspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  plan: WorkspacePlanSchema,
  settings: z.record(z.string(), z.unknown()).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Workspace = z.infer<typeof WorkspaceSchema>

export const WorkspaceMemberSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  userId: z.string(),
  role: WorkspaceRoleSchema,
  joinedAt: z.string(),
  createdAt: z.string(),
})
export type WorkspaceMember = z.infer<typeof WorkspaceMemberSchema>

export const WorkspaceInvitationSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  email: z.string().email(),
  role: WorkspaceRoleSchema,
  token: z.string(),
  invitedBy: z.string(),
  expiresAt: z.string(),
  acceptedAt: z.string().nullable(),
  createdAt: z.string(),
})
export type WorkspaceInvitation = z.infer<typeof WorkspaceInvitationSchema>

// ============================================================================
// AUTH SESSION (Client-side)
// ============================================================================

export type AuthSession = {
  user: User
  currentWorkspace: Workspace | null
  currentRole: WorkspaceRole | null
  workspaces: Array<{
    workspace: Workspace
    role: WorkspaceRole
  }>
}

// ============================================================================
// AUTH CONTEXT TYPES
// ============================================================================

export type AuthState = {
  session: AuthSession | null
  isLoading: boolean
  isAuthenticated: boolean
}

export type SignInCredentials = {
  email: string
  password: string
}

export type SignUpCredentials = {
  email: string
  password: string
  name?: string
}

export type AuthResult = {
  success: boolean
  error?: string
  user?: User
  tokens?: TokenPair
  requiresVerification?: boolean
}

// ============================================================================
// API RESPONSE TYPES
// ============================================================================

export type ApiError = {
  error: string
  code?: string
  details?: unknown
}

export type ApiSuccess<T> = {
  data: T
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError

// ============================================================================
// INPUT SCHEMAS
// ============================================================================

export const SignInInputSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
})

export const SignUpInputSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().optional(),
})

export const VerifyOTPInputSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6, "OTP must be 6 digits"),
  type: z.enum(["email_verification", "password_reset", "login"]),
})

export const ResendOTPInputSchema = z.object({
  email: z.string().email(),
  type: z.enum(["email_verification", "password_reset", "login"]),
})

export const ResetPasswordInputSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
})

export const CreateWorkspaceInputSchema = z.object({
  name: z.string().min(1, "Workspace name is required"),
  slug: z.string().min(1).regex(
    /^[a-z0-9-]+$/,
    "Slug must be lowercase letters, numbers, and hyphens only"
  ),
})
export type CreateWorkspaceInput = z.infer<typeof CreateWorkspaceInputSchema>

export const InviteMemberInputSchema = z.object({
  email: z.string().email("Valid email is required"),
  role: WorkspaceRoleSchema.exclude(["owner"]),
})
export type InviteMemberInput = z.infer<typeof InviteMemberInputSchema>
