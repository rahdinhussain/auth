import { getAuthConfig, type AdapterConfig } from "../config"
import type { DatabaseAdapter } from "./types"
import { SupabaseAdapter, createSupabaseAdapter } from "./supabase.adapter"
import { MemoryAdapter, createMemoryAdapter } from "./memory.adapter"

// Re-export types
export type { DatabaseAdapter } from "./types"
export {
  AdapterError,
  UserNotFoundError,
  DuplicateEmailError,
  SessionNotFoundError,
  WorkspaceNotFoundError,
  WorkspaceNotSupportedError,
} from "./types"

// Re-export adapters
export { SupabaseAdapter, createSupabaseAdapter } from "./supabase.adapter"
export { MemoryAdapter, createMemoryAdapter } from "./memory.adapter"

// ============================================================================
// ADAPTER FACTORY
// ============================================================================

let adapterInstance: DatabaseAdapter | null = null

/**
 * Create an adapter based on configuration
 */
export function createAdapter(config: AdapterConfig): DatabaseAdapter {
  switch (config.type) {
    case "supabase":
      if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
        throw new Error(
          "Supabase adapter requires supabaseUrl and supabaseServiceRoleKey"
        )
      }
      return createSupabaseAdapter({
        supabaseUrl: config.supabaseUrl,
        supabaseServiceRoleKey: config.supabaseServiceRoleKey,
        supabaseAnonKey: config.supabaseAnonKey,
      })

    case "postgres":
      // TODO: Implement raw Postgres adapter
      throw new Error("PostgreSQL adapter not yet implemented. Use 'supabase' adapter.")

    case "memory":
      return createMemoryAdapter()

    default:
      throw new Error(`Unknown adapter type: ${config.type}`)
  }
}

/**
 * Get the configured adapter instance (singleton)
 */
export function getAdapter(): DatabaseAdapter {
  if (!adapterInstance) {
    const config = getAuthConfig()
    adapterInstance = createAdapter(config.adapter)
  }
  return adapterInstance
}

/**
 * Set a custom adapter instance (useful for testing)
 */
export function setAdapter(adapter: DatabaseAdapter): void {
  adapterInstance = adapter
}

/**
 * Reset the adapter instance (for testing)
 */
export function resetAdapter(): void {
  adapterInstance = null
}
