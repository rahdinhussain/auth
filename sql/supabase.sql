-- ============================================================================
-- MODULAR AUTH SYSTEM - SUPABASE SCHEMA
-- ============================================================================
-- 
-- This schema creates all tables required for the modular auth system.
-- Run this in the Supabase SQL Editor.
--
-- Features:
-- - User profiles (extends Supabase auth.users)
-- - Session tracking (for hybrid JWT + DB sessions)
-- - OTP codes (email verification, password reset)
-- - OAuth accounts (Google, etc.)
-- - Workspaces & multi-tenancy (optional)
--
-- ============================================================================

-- ============================================================================
-- 1. AUTH USERS TABLE (extends Supabase auth.users)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "auth_users" (
  "id" UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT,
  "avatar_url" TEXT,
  "email_verified" BOOLEAN NOT NULL DEFAULT false,
  "password_hash" TEXT, -- For custom password auth (optional with Supabase Auth)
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

-- RLS
ALTER TABLE "auth_users" ENABLE ROW LEVEL SECURITY;

-- Users can read their own record
DROP POLICY IF EXISTS "auth_users_read_own" ON "auth_users";
CREATE POLICY "auth_users_read_own" ON "auth_users"
  FOR SELECT
  USING (id = auth.uid());

-- Users can update their own record
DROP POLICY IF EXISTS "auth_users_update_own" ON "auth_users";
CREATE POLICY "auth_users_update_own" ON "auth_users"
  FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ============================================================================
-- 2. AUTH SESSIONS TABLE (for hybrid session tracking)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "auth_sessions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

-- RLS
ALTER TABLE "auth_sessions" ENABLE ROW LEVEL SECURITY;

-- Users can view their own sessions
DROP POLICY IF EXISTS "auth_sessions_read_own" ON "auth_sessions";
CREATE POLICY "auth_sessions_read_own" ON "auth_sessions"
  FOR SELECT
  USING (user_id = auth.uid());

-- Users can delete their own sessions
DROP POLICY IF EXISTS "auth_sessions_delete_own" ON "auth_sessions";
CREATE POLICY "auth_sessions_delete_own" ON "auth_sessions"
  FOR DELETE
  USING (user_id = auth.uid());

-- ============================================================================
-- 3. AUTH OTP TABLE (verification codes)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "auth_otps" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

-- RLS
ALTER TABLE "auth_otps" ENABLE ROW LEVEL SECURITY;

-- Function to increment OTP attempts
CREATE OR REPLACE FUNCTION increment_otp_attempts(otp_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE "auth_otps" 
  SET attempts = attempts + 1 
  WHERE id = otp_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 4. AUTH OAUTH ACCOUNTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "auth_oauth_accounts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

-- RLS
ALTER TABLE "auth_oauth_accounts" ENABLE ROW LEVEL SECURITY;

-- Users can view their own OAuth accounts
DROP POLICY IF EXISTS "auth_oauth_read_own" ON "auth_oauth_accounts";
CREATE POLICY "auth_oauth_read_own" ON "auth_oauth_accounts"
  FOR SELECT
  USING (user_id = auth.uid());

-- Users can delete their own OAuth accounts
DROP POLICY IF EXISTS "auth_oauth_delete_own" ON "auth_oauth_accounts";
CREATE POLICY "auth_oauth_delete_own" ON "auth_oauth_accounts"
  FOR DELETE
  USING (user_id = auth.uid());

-- ============================================================================
-- 5. WORKSPACES TABLE (optional - multi-tenancy)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "workspaces" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "slug" TEXT UNIQUE NOT NULL,
  "plan" TEXT NOT NULL DEFAULT 'free' CHECK ("plan" IN ('free', 'starter', 'pro', 'enterprise')),
  "settings" JSONB DEFAULT '{}',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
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

-- RLS
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 6. WORKSPACE MEMBERS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "workspace_members" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

-- RLS
ALTER TABLE "workspace_members" ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 7. WORKSPACE INVITATIONS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS "workspace_invitations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

-- RLS
ALTER TABLE "workspace_invitations" ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 8. RLS POLICIES FOR WORKSPACES
-- ============================================================================

-- Users can view workspaces they are members of
DROP POLICY IF EXISTS "workspaces_select_members" ON "workspaces";
CREATE POLICY "workspaces_select_members" ON "workspaces"
  FOR SELECT
  USING (
    id IN (
      SELECT workspace_id FROM "workspace_members"
      WHERE user_id = auth.uid()
    )
  );

-- Only owners can update workspaces
DROP POLICY IF EXISTS "workspaces_update_owners" ON "workspaces";
CREATE POLICY "workspaces_update_owners" ON "workspaces"
  FOR UPDATE
  USING (
    id IN (
      SELECT workspace_id FROM "workspace_members"
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Authenticated users can create workspaces
DROP POLICY IF EXISTS "workspaces_insert_authenticated" ON "workspaces";
CREATE POLICY "workspaces_insert_authenticated" ON "workspaces"
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Only owners can delete workspaces
DROP POLICY IF EXISTS "workspaces_delete_owners" ON "workspaces";
CREATE POLICY "workspaces_delete_owners" ON "workspaces"
  FOR DELETE
  USING (
    id IN (
      SELECT workspace_id FROM "workspace_members"
      WHERE user_id = auth.uid() AND role = 'owner'
    )
  );

-- ============================================================================
-- 9. RLS POLICIES FOR WORKSPACE MEMBERS
-- ============================================================================

-- Members can view other members
DROP POLICY IF EXISTS "workspace_members_select" ON "workspace_members";
CREATE POLICY "workspace_members_select" ON "workspace_members"
  FOR SELECT
  USING (
    workspace_id IN (
      SELECT wm.workspace_id FROM "workspace_members" wm
      WHERE wm.user_id = auth.uid()
    )
  );

-- Admins and owners can add members
DROP POLICY IF EXISTS "workspace_members_insert" ON "workspace_members";
CREATE POLICY "workspace_members_insert" ON "workspace_members"
  FOR INSERT
  WITH CHECK (
    workspace_id IN (
      SELECT wm.workspace_id FROM "workspace_members" wm
      WHERE wm.user_id = auth.uid() AND wm.role IN ('owner', 'admin')
    )
    OR NOT EXISTS (SELECT 1 FROM "workspace_members" wm WHERE wm.workspace_id = workspace_id)
  );

-- Admins and owners can update member roles
DROP POLICY IF EXISTS "workspace_members_update" ON "workspace_members";
CREATE POLICY "workspace_members_update" ON "workspace_members"
  FOR UPDATE
  USING (
    workspace_id IN (
      SELECT wm.workspace_id FROM "workspace_members" wm
      WHERE wm.user_id = auth.uid() AND wm.role IN ('owner', 'admin')
    )
  );

-- Admins and owners can remove members (except owners)
DROP POLICY IF EXISTS "workspace_members_delete" ON "workspace_members";
CREATE POLICY "workspace_members_delete" ON "workspace_members"
  FOR DELETE
  USING (
    (
      workspace_id IN (
        SELECT wm.workspace_id FROM "workspace_members" wm
        WHERE wm.user_id = auth.uid() AND wm.role IN ('owner', 'admin')
      )
      AND role != 'owner'
    )
    OR user_id = auth.uid() -- Users can remove themselves
  );

-- ============================================================================
-- 10. RLS POLICIES FOR WORKSPACE INVITATIONS
-- ============================================================================

-- Members can view invitations
DROP POLICY IF EXISTS "workspace_invitations_select" ON "workspace_invitations";
CREATE POLICY "workspace_invitations_select" ON "workspace_invitations"
  FOR SELECT
  USING (
    workspace_id IN (
      SELECT wm.workspace_id FROM "workspace_members" wm
      WHERE wm.user_id = auth.uid()
    )
  );

-- Admins and owners can create invitations
DROP POLICY IF EXISTS "workspace_invitations_insert" ON "workspace_invitations";
CREATE POLICY "workspace_invitations_insert" ON "workspace_invitations"
  FOR INSERT
  WITH CHECK (
    workspace_id IN (
      SELECT wm.workspace_id FROM "workspace_members" wm
      WHERE wm.user_id = auth.uid() AND wm.role IN ('owner', 'admin')
    )
  );

-- Admins and owners can delete invitations
DROP POLICY IF EXISTS "workspace_invitations_delete" ON "workspace_invitations";
CREATE POLICY "workspace_invitations_delete" ON "workspace_invitations"
  FOR DELETE
  USING (
    workspace_id IN (
      SELECT wm.workspace_id FROM "workspace_members" wm
      WHERE wm.user_id = auth.uid() AND wm.role IN ('owner', 'admin')
    )
  );

-- ============================================================================
-- 11. AUTO-CREATE USER PROFILE TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO "auth_users" (id, email, name, email_verified)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.email_confirmed_at IS NOT NULL, false)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_auth_user();

-- ============================================================================
-- VERIFICATION
-- ============================================================================

SELECT 'Auth schema created successfully!' as status;
