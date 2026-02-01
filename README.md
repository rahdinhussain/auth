# Modular Auth System

A fully modular, database-agnostic authentication system for Next.js applications with email/password, OTP verification, Google OAuth, and optional multi-tenant workspace support.

## Features

- **Email/Password Authentication** - Secure signup/login with password hashing
- **Email OTP Verification** - 6-digit codes for email verification and password reset
- **Google OAuth** - One-click Google sign-in (extensible for other providers)
- **Hybrid Session Management** - JWT access tokens + database session tracking
- **Rate Limiting** - Built-in protection against brute force attacks
- **Multi-Tenancy (Optional)** - Workspace/organization support with roles
- **Database Agnostic** - Works with Supabase, PostgreSQL, or custom adapters
- **Pre-built UI** - Ready-to-use login, signup, and verification pages
- **Fully Typed** - Complete TypeScript support with Zod validation

## Quick Start

### 1. Install Dependencies

```bash
npm install jose nodemailer zod
# Optional: for specific adapters
npm install @supabase/supabase-js @supabase/ssr
```

### 2. Create Configuration

```typescript
// lib/auth.config.ts
import { createAuthConfig } from '@/lib/auth'

export const authConfig = createAuthConfig({
  adapter: {
    type: 'supabase',
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
  },
  session: {
    jwtSecret: process.env.JWT_SECRET!,
    accessTokenExpiry: '15m',
    refreshTokenExpiry: '7d',
    trackSessions: true,
  },
  email: {
    provider: 'smtp',
    from: 'noreply@yourapp.com',
    smtp: {
      host: process.env.SMTP_HOST!,
      port: 587,
      user: process.env.SMTP_USER!,
      password: process.env.SMTP_PASSWORD!,
    },
  },
  oauth: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },
  workspace: {
    enabled: true, // Enable multi-tenancy
  },
})
```

### 3. Run Database Migration

```bash
# For Supabase, run in SQL Editor:
# Copy contents of lib/auth/sql/supabase.sql
```

### 4. Set Up Middleware

```typescript
// middleware.ts
import { createAuthMiddleware } from '@/lib/auth'

const authMiddleware = createAuthMiddleware({
  jwtSecret: process.env.JWT_SECRET!,
  publicRoutes: ['/', '/login', '/signup', '/forgot-password'],
  authRoutes: ['/login', '/signup'],
})

export default authMiddleware

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
```

### 5. Add Auth Provider

```tsx
// app/layout.tsx
import { AuthProvider } from '@/lib/auth'

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  )
}
```

### 6. Set Up API Routes

Copy the API route handlers from `lib/auth/api/` to your `app/api/auth/` directory.

## Configuration Options

### Adapter Configuration

| Option | Type | Description |
|--------|------|-------------|
| `type` | `'supabase' \| 'postgres' \| 'memory'` | Database adapter type |
| `supabaseUrl` | `string` | Supabase project URL |
| `supabaseAnonKey` | `string` | Supabase anonymous key |
| `supabaseServiceRoleKey` | `string` | Supabase service role key |

### Session Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `jwtSecret` | `string` | Required | Secret for JWT signing (min 32 chars) |
| `accessTokenExpiry` | `string` | `'15m'` | Access token expiration |
| `refreshTokenExpiry` | `string` | `'7d'` | Refresh token expiration |
| `trackSessions` | `boolean` | `true` | Enable database session tracking |
| `maxSessionsPerUser` | `number` | `5` | Maximum concurrent sessions |

### OTP Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `length` | `number` | `6` | OTP code length (4-8) |
| `expiryMinutes` | `number` | `10` | Code expiration time |
| `maxAttempts` | `number` | `3` | Maximum verification attempts |
| `resendCooldownSeconds` | `number` | `60` | Cooldown between resends |

### Email Configuration

| Option | Type | Description |
|--------|------|-------------|
| `provider` | `'smtp' \| 'sendgrid' \| 'ses'` | Email provider |
| `from` | `string` | Sender email address |
| `smtp.host` | `string` | SMTP server host |
| `smtp.port` | `number` | SMTP server port |
| `smtp.user` | `string` | SMTP username |
| `smtp.password` | `string` | SMTP password |

### Workspace Configuration (Optional)

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | `boolean` | `false` | Enable multi-tenancy |
| `defaultRole` | `string` | `'member'` | Default role for new members |
| `autoCreateOnSignup` | `boolean` | `true` | Create workspace on signup |

## Usage Examples

### Using Auth Hooks

```tsx
'use client'

import { useAuth, useUser, useWorkspace } from '@/lib/auth'

function Dashboard() {
  const { signOut, isAuthenticated } = useAuth()
  const user = useUser()
  const { workspace, role } = useWorkspace()

  if (!isAuthenticated) {
    return <div>Please log in</div>
  }

  return (
    <div>
      <p>Welcome, {user?.name}</p>
      <p>Workspace: {workspace?.name}</p>
      <p>Role: {role}</p>
      <button onClick={signOut}>Sign Out</button>
    </div>
  )
}
```

### Protected Routes

```tsx
import { RequireAuth, RequireRole } from '@/lib/auth'

function AdminPage() {
  return (
    <RequireAuth>
      <RequireRole roles={['owner', 'admin']}>
        <div>Admin content here</div>
      </RequireRole>
    </RequireAuth>
  )
}
```

### API Route Protection

```typescript
import { requireApiAuth, requireWorkspaceApiAuth, isApiError } from '@/lib/auth'

export async function GET(request: NextRequest) {
  const authResult = await requireApiAuth(request)
  
  if (isApiError(authResult)) {
    return authResult
  }

  const { user, workspaceId } = authResult
  
  // Your logic here
}
```

## API Reference

### Services

| Service | Description |
|---------|-------------|
| `AuthService` | Core authentication (signup, login, verify) |
| `SessionService` | JWT token management |
| `OTPService` | OTP generation and verification |
| `EmailService` | Email sending |
| `OAuthService` | OAuth provider handling |
| `WorkspaceService` | Workspace management |
| `MembershipService` | Workspace member management |

### Hooks

| Hook | Description |
|------|-------------|
| `useAuth()` | Full auth context with actions |
| `useUser()` | Current user object |
| `useWorkspace()` | Current workspace and role |
| `useRequireAuth()` | Auth status with loading state |
| `useHasRole(roles)` | Check if user has required role |

### Guards

| Component | Description |
|-----------|-------------|
| `<AuthGuard>` | Renders children only when authenticated |
| `<RequireAuth>` | Redirects to login if not authenticated |
| `<RequireRole>` | Renders only if user has required role |
| `<RequireVerified>` | Renders only if email is verified |
| `<GuestOnly>` | Renders only for unauthenticated users |

## Environment Variables

```env
# Required
JWT_SECRET=your-jwt-secret-min-32-characters
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Email (SMTP)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-smtp-user
SMTP_PASSWORD=your-smtp-password

# Google OAuth (optional)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# App URL
NEXT_PUBLIC_APP_URL=https://yourapp.com
```

## License

MIT
# auth
