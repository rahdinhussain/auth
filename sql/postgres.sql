-- ============================================================================
-- MODULAR AUTH SYSTEM - POSTGRESQL SCHEMA
-- ============================================================================
-- 
-- This schema creates all tables required for the modular auth system.
-- Use this for raw PostgreSQL (without Supabase).
--
-- Note: This version does NOT use Row Level Security (RLS).
-- Security is enforced at the application level.
--
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. AUTH USERS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "auth_users" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "email" TEXT NOT NULL UNIQUE,
  "password_hash" TEXT, -- bcrypt or argon2 hash
  "name" TEXT,
  "avatar_url" TEXT,
  "email_verified" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for email lookups
CREATE INDEX IF NOT EXISTS "idx_auth_users_email" ON "auth_users"("email");

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_auth_users_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updated_at" = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_auth_users_updated_at ON "auth_users";
CREATE TRIGGER update_auth_users_updated_at
  BEFORE UPDATE ON "auth_users"
  FOR EACH ROW
  EXECUTE FUNCTION update_auth_users_updated_at();

-- ============================================================================
-- 2. AUTH SESSIONS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "auth_sessions" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "user_id" UUID NOT NULL REFERENCES "auth_users"(id) ON DELETE CASCADE,
  "token" TEXT NOT NULL UNIQUE, -- Refresh token
  "expires_at" TIMESTAMPTZ NOT NULL,
  "user_agent" TEXT,
  "ip_address" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS "idx_auth_sessions_user_id" ON "auth_sessions"("user_id");
CREATE INDEX IF NOT EXISTS "idx_auth_sessions_token" ON "auth_sessions"("token");
CREATE INDEX IF NOT EXISTS "idx_auth_sessions_expires_at" ON "auth_sessions"("expires_at");

-- ============================================================================
-- 3. AUTH OTP TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "auth_otps" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "user_id" UUID NOT NULL REFERENCES "auth_users"(id) ON DELETE CASCADE,
  "code" TEXT NOT NULL,
  "type" TEXT NOT NULL CHECK ("type" IN ('email_verification', 'password_reset', 'login')),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS "idx_auth_otps_user_id" ON "auth_otps"("user_id");
CREATE INDEX IF NOT EXISTS "idx_auth_otps_code" ON "auth_otps"("code");
CREATE INDEX IF NOT EXISTS "idx_auth_otps_type" ON "auth_otps"("type");
CREATE INDEX IF NOT EXISTS "idx_auth_otps_expires_at" ON "auth_otps"("expires_at");

-- Function to increment OTP attempts
CREATE OR REPLACE FUNCTION increment_otp_attempts(otp_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE "auth_otps" 
  SET attempts = attempts + 1 
  WHERE id = otp_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 4. AUTH OAUTH ACCOUNTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "auth_oauth_accounts" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "user_id" UUID NOT NULL REFERENCES "auth_users"(id) ON DELETE CASCADE,
  "provider" TEXT NOT NULL CHECK ("provider" IN ('google', 'github', 'microsoft')),
  "provider_id" TEXT NOT NULL,
  "access_token" TEXT,
  "refresh_token" TEXT,
  "expires_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE("provider", "provider_id")
);

-- Indexes
CREATE INDEX IF NOT EXISTS "idx_auth_oauth_user_id" ON "auth_oauth_accounts"("user_id");
CREATE INDEX IF NOT EXISTS "idx_auth_oauth_provider" ON "auth_oauth_accounts"("provider", "provider_id");

-- ============================================================================
-- 5. WORKSPACES TABLE (optional)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "workspaces" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "name" TEXT NOT NULL,
  "slug" TEXT UNIQUE NOT NULL,
  "plan" TEXT NOT NULL DEFAULT 'free' CHECK ("plan" IN ('free', 'starter', 'pro', 'enterprise')),
  "settings" JSONB DEFAULT '{}',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index
CREATE INDEX IF NOT EXISTS "idx_workspaces_slug" ON "workspaces"("slug");

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_workspaces_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updated_at" = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_workspaces_updated_at ON "workspaces";
CREATE TRIGGER update_workspaces_updated_at
  BEFORE UPDATE ON "workspaces"
  FOR EACH ROW
  EXECUTE FUNCTION update_workspaces_updated_at();

-- ============================================================================
-- 6. WORKSPACE MEMBERS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "workspace_members" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "workspace_id" UUID NOT NULL REFERENCES "workspaces"(id) ON DELETE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "auth_users"(id) ON DELETE CASCADE,
  "role" TEXT NOT NULL DEFAULT 'member' CHECK ("role" IN ('owner', 'admin', 'member', 'viewer')),
  "invited_by" UUID REFERENCES "auth_users"(id),
  "joined_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE("workspace_id", "user_id")
);

-- Indexes
CREATE INDEX IF NOT EXISTS "idx_workspace_members_workspace" ON "workspace_members"("workspace_id");
CREATE INDEX IF NOT EXISTS "idx_workspace_members_user" ON "workspace_members"("user_id");

-- ============================================================================
-- 7. WORKSPACE INVITATIONS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "workspace_invitations" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "workspace_id" UUID NOT NULL REFERENCES "workspaces"(id) ON DELETE CASCADE,
  "email" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'member' CHECK ("role" IN ('admin', 'member', 'viewer')),
  "token" TEXT UNIQUE NOT NULL,
  "invited_by" UUID NOT NULL REFERENCES "auth_users"(id),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "accepted_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE("workspace_id", "email")
);

-- Indexes
CREATE INDEX IF NOT EXISTS "idx_workspace_invitations_token" ON "workspace_invitations"("token");
CREATE INDEX IF NOT EXISTS "idx_workspace_invitations_email" ON "workspace_invitations"("email");

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Get user's workspaces
CREATE OR REPLACE FUNCTION get_user_workspaces(user_uuid UUID)
RETURNS TABLE (
  workspace_id UUID,
  workspace_name TEXT,
  workspace_slug TEXT,
  workspace_plan TEXT,
  user_role TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    w.id,
    w.name,
    w.slug,
    w.plan,
    wm.role
  FROM "workspaces" w
  JOIN "workspace_members" wm ON w.id = wm.workspace_id
  WHERE wm.user_id = user_uuid;
END;
$$ LANGUAGE plpgsql;

-- Check workspace membership
CREATE OR REPLACE FUNCTION is_workspace_member(workspace_uuid UUID, user_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM "workspace_members"
    WHERE workspace_id = workspace_uuid AND user_id = user_uuid
  );
END;
$$ LANGUAGE plpgsql;

-- Get workspace role
CREATE OR REPLACE FUNCTION get_workspace_role(workspace_uuid UUID, user_uuid UUID)
RETURNS TEXT AS $$
DECLARE
  user_role TEXT;
BEGIN
  SELECT role INTO user_role
  FROM "workspace_members"
  WHERE workspace_id = workspace_uuid AND user_id = user_uuid;
  
  RETURN user_role;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- CLEANUP JOBS (run periodically via cron)
-- ============================================================================

-- Delete expired sessions
CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM "auth_sessions" WHERE expires_at < NOW();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Delete expired OTPs
CREATE OR REPLACE FUNCTION cleanup_expired_otps()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM "auth_otps" WHERE expires_at < NOW();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Delete expired invitations
CREATE OR REPLACE FUNCTION cleanup_expired_invitations()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM "workspace_invitations" 
  WHERE expires_at < NOW() AND accepted_at IS NULL;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- VERIFICATION
-- ============================================================================

SELECT 'PostgreSQL auth schema created successfully!' as status;
