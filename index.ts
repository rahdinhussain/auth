// ============================================================================
// MODULAR AUTH SYSTEM - PUBLIC API
// ============================================================================

// Configuration
export {
  createAuthConfig,
  getAuthConfig,
  isAuthConfigured,
  createConfigFromEnv,
  type AuthConfig,
  type SessionConfig,
  type OTPConfig,
  type EmailConfig,
  type OAuthConfig,
  type WorkspaceConfig,
  type RoutesConfig,
  type AdapterConfig,
} from "./config"

// Types
export type {
  User,
  Session,
  TokenPayload,
  TokenPair,
  OTP,
  OTPType,
  OAuthProvider,
  OAuthProfile,
  OAuthAccount,
  Workspace,
  WorkspaceRole,
  WorkspacePlan,
  WorkspaceMember,
  WorkspaceInvitation,
  AuthSession,
  AuthState,
  SignInCredentials,
  SignUpCredentials,
  AuthResult,
  ApiError,
  ApiSuccess,
  ApiResponse,
  CreateUserInput,
  CreateWorkspaceInput,
  InviteMemberInput,
} from "./types"

// Schemas (for validation)
export {
  UserSchema,
  SessionSchema,
  OTPSchema,
  OAuthAccountSchema,
  WorkspaceSchema,
  WorkspaceRoleSchema,
  WorkspacePlanSchema,
  WorkspaceMemberSchema,
  WorkspaceInvitationSchema,
  SignInInputSchema,
  SignUpInputSchema,
  VerifyOTPInputSchema,
  ResendOTPInputSchema,
  ResetPasswordInputSchema,
  CreateWorkspaceInputSchema,
  InviteMemberInputSchema,
  CreateUserInputSchema,
} from "./types"

// Adapters
export { getAdapter, createAdapter, setAdapter, resetAdapter } from "./adapters"
export type { DatabaseAdapter } from "./adapters/types"
export { AdapterError, UserNotFoundError, DuplicateEmailError, SessionNotFoundError, WorkspaceNotFoundError, WorkspaceNotSupportedError } from "./adapters"
export { SupabaseAdapter, createSupabaseAdapter } from "./adapters/supabase.adapter"
export { MemoryAdapter, createMemoryAdapter } from "./adapters/memory.adapter"

// Services
export { AuthService, createAuthService, getAuthService, resetAuthService } from "./services/auth.service"
export { SessionService, createSessionService, getSessionService, resetSessionService } from "./services/session.service"
export { OTPService, createOTPService, getOTPService, resetOTPService } from "./services/otp.service"
export { OAuthService, createOAuthService, getOAuthService, resetOAuthService } from "./services/oauth.service"
export { EmailService, createEmailService, getEmailService, resetEmailService } from "./services/email.service"

// Client-side
export { AuthProvider, useAuth, useUser, useWorkspace, useRequireAuth, useRole, useHasRole } from "./client/auth-provider"
export { authenticatedFetch, getCurrentWorkspaceId, setCurrentWorkspaceId, clearCurrentWorkspace, AuthApiClient, authApi } from "./client/api-client"
export { AuthGuard, RequireAuth, RequireRole, RequireVerified, RequireWorkspace, GuestOnly } from "./client/guards"

// Middleware
export { createAuthMiddleware, withAuth, getMiddlewareMatcher, type MiddlewareConfig } from "./middleware/auth.middleware"
export {
  requireApiAuth,
  requireWorkspaceApiAuth,
  getAuthenticatedUser,
  isApiError,
  apiError,
  apiSuccess,
  withApiHandler,
  applyRateLimit,
  checkRateLimit,
  getRateLimitKey,
  type AuthenticatedContext,
  type WorkspaceContext,
} from "./middleware/api-auth"
export { RateLimiter, standardRateLimiter, strictRateLimiter, authRateLimiter, otpRateLimiter, createRateLimitMiddleware, withRateLimit, type RateLimitConfig } from "./middleware/rate-limit"

// Workspace (optional)
export { WorkspaceService, createWorkspaceService, getWorkspaceService, resetWorkspaceService } from "./workspace/workspace.service"
export { MembershipService, createMembershipService, getMembershipService, resetMembershipService } from "./workspace/membership.service"
export { useWorkspaceActions } from "./workspace/workspace.hooks"

// Pre-built pages
export { LoginPage, type LoginPageProps } from "./pages/login"
export { SignupPage, type SignupPageProps } from "./pages/signup"
export { VerifyOTPPage, type VerifyOTPPageProps } from "./pages/verify-otp"
export { ForgotPasswordPage, type ForgotPasswordPageProps } from "./pages/forgot-password"
export { ResetPasswordPage, type ResetPasswordPageProps } from "./pages/reset-password"
