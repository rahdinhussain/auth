# Integration Guide

This document provides step-by-step instructions for integrating the modular auth system into a new Next.js project.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Installation](#installation)
3. [Database Setup](#database-setup)
4. [Configuration](#configuration)
5. [API Routes Setup](#api-routes-setup)
6. [Middleware Setup](#middleware-setup)
7. [Provider Setup](#provider-setup)
8. [Using Auth Pages](#using-auth-pages)
9. [Customization](#customization)
10. [Troubleshooting](#troubleshooting)

---

## Prerequisites

- Node.js 18+
- Next.js 14+ (App Router)
- A database (Supabase recommended)
- SMTP server for emails (or SendGrid/SES)

## Installation

### Step 1: Copy the Auth Module

Copy the entire `lib/auth` folder to your project:

```
your-project/
├── lib/
│   └── auth/         # Copy here
├── app/
├── package.json
└── ...
```

### Step 2: Install Dependencies

```bash
npm install jose nodemailer zod @supabase/supabase-js @supabase/ssr
```

Optional dependencies based on your email provider:
```bash
# For SendGrid
npm install @sendgrid/mail

# For AWS SES
npm install @aws-sdk/client-ses
```

---

## Database Setup

### For Supabase

1. Go to your Supabase project's SQL Editor
2. Copy the contents of `lib/auth/sql/supabase.sql`
3. Run the SQL script
4. Verify tables were created:
   - `auth_users`
   - `auth_sessions`
   - `auth_otps`
   - `auth_oauth_accounts`
   - `workspaces` (optional)
   - `workspace_members` (optional)
   - `workspace_invitations` (optional)

### For PostgreSQL

1. Connect to your PostgreSQL database
2. Run the contents of `lib/auth/sql/postgres.sql`

---

## Configuration

### Step 1: Create Auth Config File

Create `lib/auth.config.ts`:

```typescript
import { createAuthConfig } from './auth'

// Initialize auth configuration
export function initAuth() {
  return createAuthConfig({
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
      maxSessionsPerUser: 5,
      cookieSecure: process.env.NODE_ENV === 'production',
    },
    
    otp: {
      length: 6,
      expiryMinutes: 10,
      maxAttempts: 3,
      resendCooldownSeconds: 60,
    },
    
    email: {
      provider: 'smtp',
      from: process.env.EMAIL_FROM || 'noreply@yourapp.com',
      fromName: 'Your App',
      smtp: {
        host: process.env.SMTP_HOST!,
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_SECURE === 'true',
        user: process.env.SMTP_USER!,
        password: process.env.SMTP_PASSWORD!,
      },
    },
    
    oauth: {
      google: process.env.GOOGLE_CLIENT_ID ? {
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        callbackUrl: '/api/auth/oauth/callback',
      } : undefined,
    },
    
    workspace: {
      enabled: true,  // Set to false if you don't need multi-tenancy
      defaultRole: 'member',
      autoCreateOnSignup: true,
      defaultWorkspaceName: 'My Workspace',
    },
    
    routes: {
      login: '/login',
      signup: '/signup',
      afterLogin: '/dashboard',
      afterLogout: '/',
    },
  })
}

// Initialize on import
initAuth()
```

### Step 2: Set Environment Variables

Create/update `.env.local`:

```env
# JWT Secret (generate with: openssl rand -base64 32)
JWT_SECRET=your-secure-jwt-secret-at-least-32-characters

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Email (SMTP)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username
SMTP_PASSWORD=your-smtp-password
EMAIL_FROM=noreply@yourapp.com

# Google OAuth (optional)
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## API Routes Setup

### Option A: Copy API Routes

Copy the route files from `lib/auth/api/` to your `app/api/auth/` directory:

```
app/api/auth/
├── login/route.ts
├── signup/route.ts
├── logout/route.ts
├── session/route.ts
├── refresh/route.ts
├── verify-otp/route.ts
├── resend-otp/route.ts
├── forgot-password/route.ts
├── reset-password/route.ts
└── oauth/
    ├── google/route.ts
    └── callback/route.ts
```

### Option B: Re-export Routes

Create wrapper files that import from the auth module:

```typescript
// app/api/auth/login/route.ts
export { POST } from '@/lib/auth/api/login/route'
```

Repeat for each route.

---

## Middleware Setup

Create or update `middleware.ts` in your project root:

```typescript
import { createAuthMiddleware, getMiddlewareMatcher } from '@/lib/auth'

// Import config to initialize auth
import '@/lib/auth.config'

const middleware = createAuthMiddleware({
  jwtSecret: process.env.JWT_SECRET!,
  
  publicRoutes: [
    '/',
    '/features',
    '/pricing',
    '/about',
    '/blog',
    '/docs',
    '/privacy',
    '/terms',
  ],
  
  authRoutes: [
    '/login',
    '/signup',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
  ],
  
  publicApiRoutes: [
    '/api/auth/login',
    '/api/auth/signup',
    '/api/auth/verify-otp',
    '/api/auth/resend-otp',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/oauth',
    '/api/auth/callback',
    '/api/health',
  ],
  
  loginUrl: '/login',
  dashboardUrl: '/dashboard',
})

export default middleware

export const config = {
  matcher: getMiddlewareMatcher(),
}
```

---

## Provider Setup

Wrap your app with the AuthProvider:

```tsx
// app/layout.tsx
import { AuthProvider } from '@/lib/auth'
import '@/lib/auth.config'  // Initialize auth config

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        <AuthProvider apiBaseUrl="/api/auth">
          {children}
        </AuthProvider>
      </body>
    </html>
  )
}
```

---

## Using Auth Pages

### Option A: Use Pre-built Pages

```tsx
// app/(auth)/login/page.tsx
import { LoginPage } from '@/lib/auth/pages/login'

export default function Login() {
  return <LoginPage />
}

// app/(auth)/signup/page.tsx
import { SignupPage } from '@/lib/auth/pages/signup'

export default function Signup() {
  return <SignupPage />
}

// app/(auth)/verify-email/page.tsx
import { VerifyOTPPage } from '@/lib/auth/pages/verify-otp'

export default function VerifyEmail() {
  return <VerifyOTPPage type="email_verification" />
}
```

### Option B: Build Custom Pages

```tsx
'use client'

import { useAuth } from '@/lib/auth'
import { useState } from 'react'

export default function CustomLoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const result = await signIn(email, password)
    
    if (!result.success) {
      setError(result.error || 'Login failed')
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && <div className="error">{error}</div>}
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Email"
      />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
      />
      <button type="submit">Sign In</button>
    </form>
  )
}
```

---

## Customization

### Custom Email Templates

Override default email templates in your config:

```typescript
email: {
  // ...other options
  templates: {
    verifyEmail: {
      subject: 'Verify your email for MyApp',
      bodyTemplate: `
        <h1>Welcome to MyApp!</h1>
        <p>Your verification code is: <strong>{{code}}</strong></p>
      `,
    },
  },
},
```

### Custom Database Adapter

Implement the `DatabaseAdapter` interface:

```typescript
import { DatabaseAdapter } from '@/lib/auth/adapters/types'

class MyCustomAdapter implements DatabaseAdapter {
  async createUser(data: {...}): Promise<User> {
    // Your implementation
  }
  
  // Implement all required methods...
}
```

### Custom OAuth Providers

Extend the OAuth service for additional providers:

```typescript
// lib/auth/services/oauth.service.ts
// Add methods for GitHub, Microsoft, etc.
```

---

## Troubleshooting

### Common Issues

#### "Auth configuration not initialized"

Make sure you import your config file before using auth:
```typescript
import '@/lib/auth.config'
```

#### "JWT Secret too short"

Your JWT_SECRET must be at least 32 characters. Generate one:
```bash
openssl rand -base64 32
```

#### "No email sent"

1. Check SMTP credentials
2. Verify email provider configuration
3. Check server logs for errors

#### "OAuth callback failed"

1. Verify callback URL in Google Console matches your config
2. Check that GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are correct
3. Ensure NEXT_PUBLIC_APP_URL is set correctly

### Debug Mode

Enable debug mode in config:

```typescript
createAuthConfig({
  // ...
  debug: true,
})
```

This will log additional information to the console.

### Getting Help

1. Check the error message and stack trace
2. Review the configuration options in README.md
3. Verify environment variables are set correctly
4. Check database tables were created properly

---

## Security Considerations

1. **JWT Secret**: Use a strong, unique secret (32+ characters)
2. **HTTPS**: Always use HTTPS in production
3. **Rate Limiting**: Built-in rate limiting is enabled by default
4. **Password Hashing**: Uses PBKDF2 with 100,000 iterations
5. **Session Tracking**: Enable for ability to revoke sessions
6. **OTP Attempts**: Limited to prevent brute force

---

## Migration from Supabase Auth

If migrating from Supabase's built-in auth:

1. Run the migration SQL to create new tables
2. Existing `auth.users` will be linked via the trigger
3. Update your client code to use new hooks
4. Test thoroughly before production deployment
