import { z } from "zod"

// ============================================================================
// CONFIGURATION SCHEMA
// ============================================================================

const SmtpConfigSchema = z.object({
  host: z.string(),
  port: z.number().default(587),
  secure: z.boolean().default(false),
  user: z.string(),
  password: z.string(),
})

const EmailConfigSchema = z.object({
  provider: z.enum(["smtp", "sendgrid", "ses"]).default("smtp"),
  from: z.string().email(),
  fromName: z.string().optional(),
  smtp: SmtpConfigSchema.optional(),
  sendgridApiKey: z.string().optional(),
  sesRegion: z.string().optional(),
  sesAccessKeyId: z.string().optional(),
  sesSecretAccessKey: z.string().optional(),
  templates: z.object({
    verifyEmail: z.object({
      subject: z.string().default("Verify your email"),
      bodyTemplate: z.string().optional(),
    }).optional(),
    resetPassword: z.object({
      subject: z.string().default("Reset your password"),
      bodyTemplate: z.string().optional(),
    }).optional(),
    loginOtp: z.object({
      subject: z.string().default("Your login code"),
      bodyTemplate: z.string().optional(),
    }).optional(),
  }).optional(),
})

const SessionConfigSchema = z.object({
  jwtSecret: z.string().min(32),
  accessTokenExpiry: z.string().default("15m"),
  refreshTokenExpiry: z.string().default("7d"),
  trackSessions: z.boolean().default(true),
  maxSessionsPerUser: z.number().default(5),
  cookieName: z.string().default("auth-token"),
  cookieSecure: z.boolean().default(true),
  cookieSameSite: z.enum(["strict", "lax", "none"]).default("lax"),
})

const OTPConfigSchema = z.object({
  length: z.number().min(4).max(8).default(6),
  expiryMinutes: z.number().default(10),
  maxAttempts: z.number().default(3),
  resendCooldownSeconds: z.number().default(60),
})

const GoogleOAuthConfigSchema = z.object({
  clientId: z.string(),
  clientSecret: z.string(),
  callbackUrl: z.string().default("/api/auth/oauth/callback"),
  scopes: z.array(z.string()).optional(),
})

const OAuthConfigSchema = z.object({
  google: GoogleOAuthConfigSchema.optional(),
  github: z.object({
    clientId: z.string(),
    clientSecret: z.string(),
    callbackUrl: z.string().default("/api/auth/oauth/callback"),
  }).optional(),
})

const WorkspaceConfigSchema = z.object({
  enabled: z.boolean().default(false),
  defaultRole: z.enum(["owner", "admin", "member", "viewer"]).default("member"),
  roles: z.array(z.enum(["owner", "admin", "member", "viewer"])).default(["owner", "admin", "member", "viewer"]),
  autoCreateOnSignup: z.boolean().default(true),
  defaultWorkspaceName: z.string().default("My Workspace"),
})

const RoutesConfigSchema = z.object({
  login: z.string().default("/login"),
  signup: z.string().default("/signup"),
  verifyEmail: z.string().default("/verify-email"),
  forgotPassword: z.string().default("/forgot-password"),
  resetPassword: z.string().default("/reset-password"),
  afterLogin: z.string().default("/dashboard"),
  afterLogout: z.string().default("/"),
  afterSignup: z.string().default("/verify-email"),
})

const AdapterConfigSchema = z.object({
  type: z.enum(["supabase", "postgres", "memory"]),
  // Supabase config
  supabaseUrl: z.string().optional(),
  supabaseAnonKey: z.string().optional(),
  supabaseServiceRoleKey: z.string().optional(),
  // Postgres config
  postgresConnectionString: z.string().optional(),
})

export const AuthConfigSchema = z.object({
  adapter: AdapterConfigSchema,
  session: SessionConfigSchema,
  otp: OTPConfigSchema.optional(),
  email: EmailConfigSchema,
  oauth: OAuthConfigSchema.optional(),
  workspace: WorkspaceConfigSchema.optional(),
  routes: RoutesConfigSchema.optional(),
  debug: z.boolean().default(false),
})

export type AuthConfig = z.infer<typeof AuthConfigSchema>
export type SessionConfig = z.infer<typeof SessionConfigSchema>
export type OTPConfig = z.infer<typeof OTPConfigSchema>
export type EmailConfig = z.infer<typeof EmailConfigSchema>
export type OAuthConfig = z.infer<typeof OAuthConfigSchema>
export type WorkspaceConfig = z.infer<typeof WorkspaceConfigSchema>
export type RoutesConfig = z.infer<typeof RoutesConfigSchema>
export type AdapterConfig = z.infer<typeof AdapterConfigSchema>

// ============================================================================
// CONFIGURATION FACTORY
// ============================================================================

let globalConfig: AuthConfig | null = null

/**
 * Create and validate auth configuration
 */
export function createAuthConfig(config: Partial<AuthConfig> & {
  adapter: AdapterConfig
  session: { jwtSecret: string } & Partial<SessionConfig>
  email: EmailConfig
}): AuthConfig {
  // Build session config with defaults
  const sessionConfig = {
    jwtSecret: config.session.jwtSecret,
    accessTokenExpiry: config.session.accessTokenExpiry ?? "15m",
    refreshTokenExpiry: config.session.refreshTokenExpiry ?? "7d",
    trackSessions: config.session.trackSessions ?? true,
    maxSessionsPerUser: config.session.maxSessionsPerUser ?? 5,
    cookieName: config.session.cookieName ?? "auth-token",
    cookieSecure: config.session.cookieSecure ?? process.env.NODE_ENV === "production",
    cookieSameSite: config.session.cookieSameSite ?? "lax" as const,
  }

  // Build OTP config with defaults
  const otpConfig = {
    length: config.otp?.length ?? 6,
    expiryMinutes: config.otp?.expiryMinutes ?? 10,
    maxAttempts: config.otp?.maxAttempts ?? 3,
    resendCooldownSeconds: config.otp?.resendCooldownSeconds ?? 60,
  }

  // Build routes config with defaults
  const routesConfig = {
    login: config.routes?.login ?? "/login",
    signup: config.routes?.signup ?? "/signup",
    verifyEmail: config.routes?.verifyEmail ?? "/verify-email",
    forgotPassword: config.routes?.forgotPassword ?? "/forgot-password",
    resetPassword: config.routes?.resetPassword ?? "/reset-password",
    afterLogin: config.routes?.afterLogin ?? "/dashboard",
    afterLogout: config.routes?.afterLogout ?? "/",
    afterSignup: config.routes?.afterSignup ?? "/verify-email",
  }

  // Build workspace config with defaults
  const workspaceConfig = {
    enabled: config.workspace?.enabled ?? false,
    defaultRole: config.workspace?.defaultRole ?? "member" as const,
    roles: config.workspace?.roles ?? ["owner", "admin", "member", "viewer"] as const,
    autoCreateOnSignup: config.workspace?.autoCreateOnSignup ?? true,
    defaultWorkspaceName: config.workspace?.defaultWorkspaceName ?? "My Workspace",
  }

  const validated = AuthConfigSchema.parse({
    adapter: config.adapter,
    session: sessionConfig,
    otp: otpConfig,
    email: config.email,
    oauth: config.oauth,
    routes: routesConfig,
    workspace: workspaceConfig,
    debug: config.debug ?? false,
  })

  globalConfig = validated
  return validated
}

/**
 * Get the current auth configuration
 */
export function getAuthConfig(): AuthConfig {
  if (!globalConfig) {
    throw new Error(
      "Auth configuration not initialized. Call createAuthConfig() first."
    )
  }
  return globalConfig
}

/**
 * Check if auth is configured
 */
export function isAuthConfigured(): boolean {
  return globalConfig !== null
}

// ============================================================================
// DEFAULT CONFIGURATION (for development)
// ============================================================================

export const defaultDevConfig: Partial<AuthConfig> = {
  session: {
    jwtSecret: "dev-secret-change-in-production-min-32-chars",
    accessTokenExpiry: "15m",
    refreshTokenExpiry: "7d",
    trackSessions: true,
    maxSessionsPerUser: 5,
    cookieName: "auth-token",
    cookieSecure: false,
    cookieSameSite: "lax",
  },
  otp: {
    length: 6,
    expiryMinutes: 10,
    maxAttempts: 3,
    resendCooldownSeconds: 60,
  },
  debug: true,
}

// ============================================================================
// ENVIRONMENT HELPERS
// ============================================================================

/**
 * Create config from environment variables
 */
export function createConfigFromEnv(): AuthConfig {
  const adapterType = (process.env.AUTH_ADAPTER_TYPE || "supabase") as "supabase" | "postgres" | "memory"
  
  return createAuthConfig({
    adapter: {
      type: adapterType,
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      postgresConnectionString: process.env.DATABASE_URL,
    },
    session: {
      jwtSecret: process.env.JWT_SECRET || process.env.AUTH_JWT_SECRET!,
      accessTokenExpiry: process.env.AUTH_ACCESS_TOKEN_EXPIRY || "15m",
      refreshTokenExpiry: process.env.AUTH_REFRESH_TOKEN_EXPIRY || "7d",
      trackSessions: process.env.AUTH_TRACK_SESSIONS !== "false",
      cookieSecure: process.env.NODE_ENV === "production",
      maxSessionsPerUser: 5,
      cookieName: "auth-token",
      cookieSameSite: "lax",
    },
    otp: {
      length: parseInt(process.env.AUTH_OTP_LENGTH || "6"),
      expiryMinutes: parseInt(process.env.AUTH_OTP_EXPIRY_MINUTES || "10"),
      maxAttempts: parseInt(process.env.AUTH_OTP_MAX_ATTEMPTS || "3"),
      resendCooldownSeconds: parseInt(process.env.AUTH_OTP_RESEND_COOLDOWN || "60"),
    },
    email: {
      provider: (process.env.AUTH_EMAIL_PROVIDER || "smtp") as "smtp" | "sendgrid" | "ses",
      from: process.env.AUTH_EMAIL_FROM || "noreply@example.com",
      fromName: process.env.AUTH_EMAIL_FROM_NAME,
      smtp: process.env.SMTP_HOST ? {
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || "587"),
        secure: process.env.SMTP_SECURE === "true",
        user: process.env.SMTP_USER!,
        password: process.env.SMTP_PASSWORD!,
      } : undefined,
      sendgridApiKey: process.env.SENDGRID_API_KEY,
      sesRegion: process.env.AWS_SES_REGION,
      sesAccessKeyId: process.env.AWS_ACCESS_KEY_ID,
      sesSecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
    oauth: {
      google: process.env.GOOGLE_CLIENT_ID ? {
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        callbackUrl: process.env.AUTH_GOOGLE_CALLBACK_URL || "/api/auth/oauth/callback",
      } : undefined,
    },
    workspace: {
      enabled: process.env.AUTH_WORKSPACE_ENABLED === "true",
      autoCreateOnSignup: process.env.AUTH_AUTO_CREATE_WORKSPACE !== "false",
      defaultRole: "member",
      roles: ["owner", "admin", "member", "viewer"],
      defaultWorkspaceName: "My Workspace",
    },
    routes: {
      login: "/login",
      signup: "/signup",
      verifyEmail: "/verify-email",
      forgotPassword: "/forgot-password",
      resetPassword: "/reset-password",
      afterLogin: process.env.AUTH_REDIRECT_AFTER_LOGIN || "/dashboard",
      afterLogout: process.env.AUTH_REDIRECT_AFTER_LOGOUT || "/",
      afterSignup: "/verify-email",
    },
    debug: process.env.NODE_ENV !== "production",
  })
}
