// Middleware exports
export {
  createAuthMiddleware,
  getMiddlewareMatcher,
  withAuth,
  type MiddlewareConfig,
} from "./auth.middleware"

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
} from "./api-auth"

export {
  RateLimiter,
  standardRateLimiter,
  strictRateLimiter,
  authRateLimiter,
  otpRateLimiter,
  createRateLimitMiddleware,
  withRateLimit,
  type RateLimitConfig,
} from "./rate-limit"
