// Client-side exports
export {
  AuthProvider,
  useAuth,
  useUser,
  useWorkspace,
  useRequireAuth,
  useRole,
  useHasRole,
} from "./auth-provider"

export {
  authenticatedFetch,
  getCurrentWorkspaceId,
  setCurrentWorkspaceId,
  clearCurrentWorkspace,
  AuthApiClient,
  authApi,
} from "./api-client"

export {
  AuthGuard,
  RequireAuth,
  RequireRole,
  RequireVerified,
  RequireWorkspace,
  GuestOnly,
} from "./guards"
