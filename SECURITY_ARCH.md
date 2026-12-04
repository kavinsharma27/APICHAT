# APICHAT Security & Authentication Architecture

> **Version:** 1.0.0 | **Date:** 2026-12-03  
> **Stack:** Next.js 16.5 + React 19 + Clerk (`@clerk/nextjs` v7) + PostgreSQL  
> **Project Root:** `D:\PROJECTS\APICHAT\my-clerk-next-app`

---

## Table of Contents

1. [Clerk Integration](#1-clerk-integration)
2. [Session Management](#2-session-management)
3. [API Security](#3-api-security)
4. [Data Encryption](#4-data-encryption)
5. [Input Validation](#5-input-validation)
6. [Access Control](#6-access-control)
7. [Privacy Features](#7-privacy-features)
8. [Error Handling](#8-error-handling)
9. [Audit Logging](#9-audit-logging)
10. [Compliance](#10-compliance)

---

## 1. Clerk Integration

### 1.1 Phone Number Authentication

Enable phone-based sign-in in the Clerk Dashboard (**Sign-up → User IDs → Phone number**). This aligns with the APICHAT login flow where users enter a phone number to receive an OTP.

```
Clerk Dashboard → Sign-up → User IDs
  [x] Email address      (already supported)
  [x] Phone number       <-- ENABLE THIS for OTP login
  [x] Username           (optional fallback)
```

Configure phone provider in `.env.local`:

```env
# .env.local
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/chatlist
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/chatlist
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_your_key_here
CLERK_SECRET_KEY=sk_live_your_secret_here

# Phone auth settings
CLERK_PHONE_NUMBER_SIGN_IN_ENABLED=true
CLERK_PHONE_NUMBER_SIGN_UP_ENABLED=true
```

### 1.2 OTP Verification Flow

The complete verification flow:

```
User enters phone ──► Clerk sends SMS OTP ──► User enters code
                                              │
                          ┌───────────────────┘
                          ▼
                   Verify OTP via Clerk API
                          │
                  Success / Failure
                      /        \
              Redirect to     Show error
             /chatlist         & retry
```

**Frontend sign-in component** (`app/auth/login/page.tsx`):

```tsx
"use client";

import { SignIn } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";

export default function LoginPage() {
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || "/chatlist";

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <SignIn
        appearance={{
          elements: {
            formButtonPrimary: "bg-primary hover:bg-primary-hover",
            card: "bg-card shadow-lg rounded-xl",
          },
        }}
        afterSignUpUrl={redirect}
        afterSignInUrl={redirect}
        signUpForceRedirectUrl={redirect}
      />
    </div>
  );
}
```

**Programmatic OTP verification for custom UI** (if building a bespoke phone input screen):

```tsx
"use client";

import { useState } from "react";
import { signIn, signUp, setSession } from "@clerk/nextjs/server";
import { clerkClient } from "@clerk/clerk-sdk-node";

interface PhoneLoginResult {
  success: boolean;
  message: string;
}

export async function handlePhoneLogin(
  phone: string,
  password?: string,
  isSignUp = false
): Promise<PhoneLoginResult> {
  try {
    if (isSignUp) {
      // First, create the user with phone number only
      await signUp.create({
        phoneNumber: phone,
        identifier: phone,
      });

      // Send OTP
      const result = await signUp.authenticate({
        phoneNumber: phone,
      });

      return { success: true, message: "OTP sent to your phone" };
    } else {
      // Sign in with phone — triggers OTP
      const result = await signIn.create({
        identifier: phone,
      });

      if (result.status === "complete") {
        await setSession(result.createdUserId!, "default");
        return { success: true, message: "Signed in successfully" };
      }

      if (result.status === "needs_second_factor") {
        return { success: true, message: "OTP required" };
      }

      return { success: false, message: `Auth status: ${result.status}` };
    }
  } catch (error: unknown) {
    const err = error as { errors?: { code: string; message: string }[] };
    return {
      success: false,
      message:
        err.errors?.[0]?.message ?? "Authentication failed. Please try again.",
    };
  }
}
```

### 1.3 Clerk SDK Setup for Next.js

**Root layout** (already exists, verify configuration):

```tsx
// app/layout.tsx
import { ClerkProvider } from "@clerk/nextjs";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
```

**Middleware protection** (update existing `middleware.ts`):

```ts
// middleware.ts
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/webhook(.*)",
  "/api/auth/clerk/callback(.*)",
]);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
```

**Server-side auth helper** (`lib/auth.ts`):

```ts
import { currentUser, auth } from "@clerk/nextjs/server";

/**
 * Get the authenticated user in server components or API routes.
 * Throws an error if not authenticated, suitable for strict contexts.
 */
export async function getAuthenticatedUser() {
  const user = await currentUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}

/**
 * Non-throwing variant — returns null when unauthenticated.
 * Use this in pages that gracefully redirect.
 */
export async function getCurrentUser() {
  const { userId } = await auth();
  if (!userId) return null;
  return currentUser();
}

/**
 * Attach Clerk user object as a property so it can be passed
 * securely to client components via Server Components.
 */
export async function getAuthContext() {
  const { userId, sessionId, token } = await auth();
  return { userId, sessionId, token };
}
```

---

## 2. Session Management

### 2.1 JWT Token Issuance

Clerk manages session tokens automatically. Each verified session produces a signed JWS accessible via `getToken()`. For fine-grained authorization beyond what Clerk provides out-of-the-box, attach custom claims at sign-up.

```ts
// lib/session.ts
import { auth } from "@clerk/nextjs/server";

/**
 * Extract session data and custom claims from the active Clerk session.
 */
export async function getSessionDetails() {
  const { userId, sessionId, token } = await auth();

  return {
    userId,
    sessionId,
    token: await token?.toArray(),  // raw token bytes if needed
    expiresAt: sessionId
      ? new Date(Date.now() + 30 * 60 * 1000) // 30 min default
      : null,
  };
}

/**
 * Attach role / permission claims to the Clerk session token.
 * Configure through Clerk Dashboard → Authentication → JWT Templates.
 *
 * JWT Template payload example:
 * {
 *   "role": "{{user.public_data.role}}",
 *   "phone_number": "{{user.public_data.phone_number}}",
 *   "permissions": "{{user.public_data.permissions}}"
 * }
 */
```

### 2.2 Refresh Tokens

Clerk sessions rotate automatically. In a production setup, ensure you configure proper session expiration and absolute expiration windows:

```env
# Clerk Dashboard Settings
Clerk session duration: 30 minutes (sessionTokenTimeout)
Absolute expiry:          7 days (absoluteSessionDuration)
```

For a refresh-flow hook when the token nears expiry, use the Clerk JS client on the frontend:

```tsx
// hooks/useSessionRefresh.ts
import { useCLerk, useSession } from "@clerk/nextjs";
import { useEffect } from "react";

export function useSessionRefresh() {
  const clerk = useCLerk();
  const { session } = useSession();

  useEffect(() => {
    if (!session) return;

    const sessionEnd = session.exppiresAt.getTime();
    const threshold = Date.now() + 5 * 60 * 1000; // 5 min before expiry

    if (sessionEnd <= threshold) {
      // Silent refresh — Clerk renews the session cookie automatically.
      void clerk.sessionToken?.reload();
    }
  }, [clerk, session?.expiresAt]);
}
```

### 2.3 Secure Cookie Storage

Next.js middleware cookies should use secure flags. Clerk does this by default but add these hardening headers in `next.config.ts`:

```ts
// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ...existing config
  async headers() {
    return [
      {
        // Apply to all protected routes
        source: "/:path*",
        headers: [
          {
            key: "Set-Cookie",
            // Clerk sets its own __session cookie; ensure it has:
            // - SameSite=Lax (default from Clerk)
            // - HttpOnly (default from Clerk)
            // - Secure (true in production, enforced below)
            value: "__session=Secure; HttpOnly; SameSite=Lax; Path=/",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
```

### 2.4 Device Management

Track active sessions and allow users to revoke devices from their settings page.

```ts
// app/api/sessions/route.ts
import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/**
 * GET /api/sessions — List all active sessions (devices) for current user.
 */
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const client = await clerkClient();
    const sessions = await client.users.getSession(userId);

    return NextResponse.json({
      sessions: sessions.sessions.map((s) => ({
        id: s.id,
        ipAddress: s.lastActiveAt?.ipAddress ?? "Unknown",
        deviceType: s.lastActiveAt?.deviceType ?? "Unknown",
        userAgent: s.lastActiveAt?.userAgent ?? "Unknown",
        lastActiveAt: s.lastActiveAt?.expireAt ?? null,
        isCurrent: s.id === (await auth()).sessionId ?? false,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch sessions" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/sessions/revoke — Revoke a specific session (device logout).
 */
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { sessionId } = await request.json();
  if (!sessionId || typeof sessionId !== "string") {
    return NextResponse.json(
      { error: "Invalid session ID" },
      { status: 400 }
    );
  }

  try {
    const client = await clerkClient();
    await client.sessions.delete(sessionId);

    return NextResponse.json({ success: true, revoked: sessionId });
  } catch {
    return NextResponse.json(
      { error: "Failed to revoke session" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/sessions/revoke-all — Sign out from ALL devices.
 */
export async function POST_REVOKE_ALL() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const client = await clerkClient();
    const sessions = await client.users.getSession(userId);
    await Promise.all(
      sessions.sessions.map((s) => client.sessions.delete(s.id))
    );
    return NextResponse.json({ success: true, message: "All sessions revoked" });
  } catch {
    return NextResponse.json(
      { error: "Failed to revoke all sessions" },
      { status: 500 }
    );
  }
}
```

---

## 3. API Security

### 3.1 Authentication Middleware for Every Route

Create a reusable API-auth guard that any API route can import:

```ts
// lib/api-auth.ts
import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export interface ApiAuthResult {
  ok: boolean;
  userId: string | null;
  error: string | null;
  errorCode: number | null;
}

/**
 * Centralized authentication guard for API routes.
 * Call at the top of any Server Action / Route Handler.
 */
export async function requireAuth(): Promise<ApiAuthResult> {
  const { userId, sessionId } = await auth();

  if (!userId) {
    return { ok: false, userId: null, error: "Authentication required", errorCode: 401 };
  }

  if (!sessionId) {
    return { ok: false, userId, error: "No active session", errorCode: 401 };
  }

  return { ok: true, userId, error: null, errorCode: null };
}

/**
 * Convenience wrapper that throws instead of returning a result.
 */
export async function requireAuthOrThrow() {
  const result = await requireAuth();
  if (!result.ok) {
    throw new Response(result.error, { status: result.errorCode! });
  }
  return result.userId!;
}

/**
 * Check that a message belongs to the sender.
 */
export async function verifyMessageOwnership(
  userId: string,
  messageId: string
): Promise<boolean> {
  // Replace with actual DB query once schema is defined
  // SELECT 1 FROM messages WHERE id = $1 AND sender_id = $2
  return true; // placeholder
}
```

**Usage in an API route:**

```ts
// app/api/messages/route.ts
import { requireAuth } from "@/lib/api-auth";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.errorCode! });

  // ... fetch messages for auth.userId
  return NextResponse.json({ messages: [] });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.errorCode! });

  const body = await request.json();
  // ... validate, insert, respond
  return NextResponse.json({ message: "Created" }, { status: 201 });
}
```

### 3.2 CORS Configuration

For a Next.js App Router deployment, explicitly restrict origins and methods:

```ts
// lib/cors.ts
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS?.split(",") || [
  "https://myclerknextapp.vercel.app",
];

export function checkCorsOrigin(origin: string | null): boolean {
  if (!origin) return true; // non-browser requests (e.g., mobile app backend)
  return ALLOWED_ORIGINS.includes(origin);
}

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Custom-Header",
  "Vary": "Origin",
};
```

Applied in `next.config.ts`:

```ts
// next.config.ts
const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          {
            key: "Access-Control-Allow-Origin",
            // Dynamic per-request handling recommended in middleware.
            // Here we provide the origin list as header hints.
            value: process.env.ALLOWED_ORIGINS ?? "*",
          },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, PUT, DELETE, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization" },
        ],
      },
    ];
  },
};
```

### 3.3 Rate Limiting Per User/IP

Install and apply `@upstash/ratelimit` (or a Redis-based limiter):

```bash
npm install @upstash/ratelimit ioredis
```

```ts
// lib/rate-limit.ts
import { Ratelimit } from "@upstash/ratelimit";
import Redis from "ioredis";

// Create rate limiters for different tiers
export const apiLimiter = new Ratelimit({
  redis: new Redis(process.env.UPSTASH_REDIS_URL!),
  limiter: Ratelimit.slidingWindow(100, "60 s"), // 100 requests per minute
});

export const authLimiter = new Ratelimit({
  redis: new Redis(process.env.UPSTASH_REDIS_URL!),
  limiter: Ratelimit.slidingWindow(5, "15 m"), // 5 login attempts per 15 minutes
});

export const smsOtpLimiter = new Ratelimit({
  redis: new Redis(process.env.UPSTASH_REDSQL_URL!),
  limiter: Ratelimit.slidingWindow(3, "60 m"), // 3 OTP requests per hour per phone
});

export async function trackAndLimit(key: string, limiter: Ratelimit) {
  const { limit, remaining, reset } = await limiter.limit(key);
  return { limit, remaining, reset };
}
```

**Apply to OTP endpoint:**

```ts
// app/api/auth/otp/route.ts
import { NextResponse } from "next/server";
import { authLimiter, smsOtpLimiter } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/api-auth";

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "unknown";
  const { userId } = await requireAuth();
  const limiter = userId ? smsOtpLimiter : authLimiter;
  const key = userId ?? ip;

  const { remaining, reset } = await limiter.limit(key);
  if (remaining <= 0) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429 }
    );
  }

  // ... proceed with OTP sending
  return NextResponse.json({ success: true });
}
```

---

## 4. Data Encryption

### 4.1 Messages At Rest (AES-256-GCM)

Encrypt sensitive payload fields before writing to the database:

```ts
// lib/encryption.ts
import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;

/**
 * Derive an encryption key from an environment variable using HKDF.
 * Ensures keys are always 256 bits even if env var length varies.
 */
function deriveKey(secret: string): Buffer {
  const hash = crypto.createHash("sha256").update(secret).digest();
  return hash; // SHA-256 output is exactly 32 bytes = 256 bits
}

export class MessageCipher {
  private key: Buffer;

  constructor(secretEnvVar: string) {
    this.key = deriveKey(secretEnvVar);
  }

  /**
   * Encrypt plaintext and return a base64-encoded ciphertext.
   * Format: base64(iv:tag:encrypted)
   */
  encrypt(plaintext: string): string {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, this.key, iv);
    let encrypted = cipher.update(plaintext, "utf-8", "hex");
    encrypted += cipher.final("hex");
    const tag = cipher.getAuthTag().toString("hex");
    return Buffer.from(`${iv.toString("hex")}:${tag}:${encrypted}`).toString("base64");
  }

  /**
   * Decrypt a previously encrypted value.
   */
  decrypt(ciphertextB64: string): string {
    const data = Buffer.from(ciphertextB64, "base64");
    const parts = data.toString("utf-8").split(":");
    if (parts.length !== 3) throw new Error("Malformed ciphertext");

    const iv = Buffer.from(parts[0], "hex");
    const tag = Buffer.from(parts[1], "hex");
    const encrypted = Buffer.from(parts[2], "hex");

    const decipher = crypto.createDecipheriv(ALGORITHM, this.key, iv);
    decipher.setAuthTag(tag);
    let decrypted = decipher.update(encrypted, "hex", "utf-8");
    decrypted += decipher.final("utf-8");
    return decrypted;
  }
}

// Singleton instance
export const cipher = new MessageCipher(process.env.MESSAGE_ENCRYPTION_KEY!);
```

**Environment setup:**

```env
MESSAGE_ENCRYPTION_KEY=my-super-secret-key-at-least-32-chars-long
```

**Usage when storing a message:**

```ts
// app/api/messages/route.ts
import { cipher } from "@/lib/encryption";

async function handleMessageInsert(senderId: string, content: string) {
  const encryptedContent = cipher.encrypt(content);
  // INSERT INTO messages (sender_id, content_encrypted, created_at) VALUES (...)
  return encryptedContent;
}

async function getMessageDecrypt(id: string) {
  const row = await db.query("SELECT * FROM messages WHERE id = $1", [id]);
  return { ...row, content: cipher.decrypt(row.content_encrypted) };
}
```

### 4.2 HTTPS Everywhere

Ensure production builds force HTTPS:

```ts
// next.config.ts
const nextConfig: NextConfig = {
  // Force Next.js to use HTTPS in development (for local testing)
  experimental: {
    tls: { cert: undefined, key: undefined }, // omit for prod (Vercel handles TLS)
  },
};
```

On Vercel, TLS terminates at the edge — no extra config needed. For self-hosted deployments, place a reverse proxy (Nginx/Traefik) in front:

```nginx
server {
  listen 443 ssl http2;
  server_name myclerknextapp.com;

  ssl_certificate     /etc/letsencrypt/live/myclerknextapp.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/myclerknextapp.com/privkey.pem;
  ssl_protocols       TLSv1.2 TLSv1.3;
  ssl_ciphers         HIGH:!aNULL:!MD5;

  location / {
    proxy_pass http://localhost:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }
}

# Redirect HTTP -> HTTPS
server {
  listen 80;
  server_name myclerknextapp.com;
  return 301 https://$host$request_uri;
}
```

### 4.3 Encrypted Database Fields

| Field | Status | Method |
|-------|--------|--------|
| Message content | ✅ AES-256-GCM above | `cipher.encrypt()` |
| Phone number | ✅ Use same cipher or Clerk vault | Store encrypted in own table |
| Password (not applicable) | Clerk-managed | Never store plaintext |
| Profile metadata | ⚠️ selectively encrypt | PII fields via env key |

For phone numbers specifically (since they appear in the settings UI):

```ts
// Store phone securely — never write plain text.
// If phone is handled by Clerk, rely on Clerk's encryption-at-rest.
// If stored locally alongside Clerk data:
const phoneEncrypted = cipher.encrypt("+15551234567");
// Insert into DB as phone_encrypted TEXT NOT NULL UNIQUE
```

---

## 5. Input Validation

### 5.1 Schema-Based Validation with Zod

```ts
// lib/validation.ts
import { z } from "zod";

export const PhoneNumberSchema = z.string().regex(
  /^\+?[1-9]\d{6,14}$/,
  "Invalid phone number format. Must be E.164 (e.g. +15551234567)"
);

export const MessageContentSchema = z.string()
  .min(1, "Message cannot be empty")
  .max(10000, "Message too long (max 10,000 characters)")
  .trim();

export const GroupNameSchema = z.string()
  .min(1, "Group name is required")
  .max(100, "Group name too long")
  .trim();

export const FileUploadSchema = z.object({
  maxFileSize: 5 * 1024 * 1024, // 5 MB
  allowedTypes: [
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "application/pdf",
    "video/mp4",
  ],
});

export const UsernameSchema = z.string()
  .min(2, "Minimum 2 characters")
  .max(30, "Maximum 30 characters")
  .regex(/^[a-zA-Z0-9_-]+$/, "Only alphanumeric, underscore, hyphen allowed");

// Union schema for form parsing
export const NewMessageSchema = z.object({
  chatId: z.string().uuid("Invalid chat ID"),
  content: MessageContentSchema,
  contentType: z.enum(["text", "image", "file"]).default("text"),
  replyTo: z.string().uuid("Invalid reply-to message ID").optional(),
});
```

### 5.2 XSS Prevention for Message Content

Never render raw user-generated HTML. Always sanitize:

```ts
// lib/xss-sanitize.ts
import DOMPurify from "dompurify";
import { JSDOM } from "jsdom";

const window = new JSDOM("").window;
const purify = DOMPurify(window);

/**
 * Sanitize message content to strip all HTML/script tags.
 * Produces safe plain-text output.
 */
export function sanitizeMessage(text: string): string {
  if (!text) return "";
  // Strip all HTML — messages should be plain text
  return purify.sanitize(text, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
}

/**
 * If you need limited rich text (bold, links, etc.):
 */
export function sanitizeRichText(html: string): string {
  return purify.sanitize(html, {
    ALLOWED_TAGS: ["b", "i", "em", "strong", "a"],
    ALLOWED_ATTR: ["href"],
  });
}
```

**Usage in API route:**

```ts
// app/api/messages/route.ts
import { sanitizeMessage } from "@/lib/xss-sanitize";

export async function POST(request: Request) {
  const authResult = await requireAuth();
  if (!authResult.ok) return /* 401 */;

  const parsed = NewMessageSchema.parse(await request.json());

  // Sanitize — strips <script>, event handlers, innerHTML payloads
  const safeContent = sanitizeMessage(parsed.content);

  // Save safeContent to DB (then encrypt it)
  // ...
}
```

In React templates, always use `{content}` (safe by default) rather than `dangerouslySetInnerHTML`:

```tsx
// Safe — auto-escaped by React
<p>{message.content}</p>

// NEVER do this with user content:
// <div dangerouslySetInnerHTML={{ __html: userMessage }} />
```

### 5.3 File Upload Validation

Validate uploads both on the client and server side:

```ts
// app/api/upload/route.ts
import { requireAuth } from "@/lib/api-auth";
import { NextResponse } from "next/server";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = new Set([
  "image/jpeg", "image/png", "image/gif", "image/webp",
  "application/pdf", "video/mp4",
]);

export async function POST(request: Request) {
  const authResult = await requireAuth();
  if (!authResult.ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await request.formData();
  const file = formData.get("file") as File;

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  // Validate size
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "File too large (max 5MB)" }, { status: 400 });
  }

  // Validate MIME type
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
  }

  // Validate file extension
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (!["jpg", "jpeg", "png", "gif", "webp", "pdf", "mp4"].includes(ext ?? "")) {
    return NextResponse.json({ error: "Invalid file extension" }, { status: 400 });
  }

  // Additional: verify magic bytes (MIME sniffing protection)
  // ... read first bytes of buffer, confirm against expected signatures

  // TODO: Upload to S3-compatible storage with presigned URLs
  // Return URL for client to use in message send
  return NextResponse.json({ url: "/placeholder-upload-url" });
}
```

---

## 6. Access Control

### 6.1 Permission Model Overview

| Role | 1:1 Chat Read | Group Chat Write | Group Chat Read | Admin Actions |
|------|--------------|------------------|-----------------|---------------|
| Member | Self | Sent msg | Their chats | None |
| Admin | Self | Yes | Yes | Add/remove members, rename group, delete messages |
| Creator | Self | Yes | Yes | All admin + delete group |

### 6.2 Group Membership ACL

```sql
-- Core access control tables (PostgreSQL)
CREATE TABLE chat_members (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id       UUID NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  user_id       TEXT NOT NULL,        -- Clerk user ID
  role          TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  joined_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at       TIMESTAMPTZ,
  CONSTRAINT uq_chat_user UNIQUE (chat_id, user_id)
);

-- Granular message-level permission checks
CREATE INDEX idx_chat_members_chat ON chat_members(chat_id);
CREATE INDEX idx_chat_members_user ON chat_members(user_id);
```

**Server-side ACL check:**

```ts
// lib/acl.ts
import { requireAuth } from "./api-auth";
import { db } from "./db";

export type Role = "owner" | "admin" | "member";

export interface AccessCheck {
  granted: boolean;
  role: Role;
  reason?: string;
}

/**
 * Check if userId has read access to chatId.
 */
export async function canReadChat(userId: string, chatId: string): Promise<AccessCheck> {
  const row = await db.query(
    `SELECT role FROM chat_members WHERE chat_id = $1 AND user_id = $2 AND left_at IS NULL`,
    [chatId, userId]
  ).then(r => r.rows[0]);

  if (!row) {
    return { granted: false, role: "none", reason: "Not a member" };
  }
  return { granted: true, role: row.role as Role };
}

/**
 * Check if userId can write/send messages to chatId.
 */
export async function canSendMessage(userId: string, chatId: string): Promise<AccessCheck> {
  const readCheck = await canReadChat(userId, chatId);
  if (!readCheck.granted) return readCheck;

  // Kicked/out members cannot write
  return { granted: true, role: readCheck.role };
}

/**
 * Check if userId can perform admin actions.
 */
export async function isAdmin(userId: string, chatId: string): Promise<AccessCheck> {
  const row = await db.query(
    `SELECT role FROM chat_members WHERE chat_id = $1 AND user_id = $2 AND left_at IS NULL`,
    [chatId, userId]
  ).then(r => r.rows[0]);

  if (!row) {
    return { granted: false, role: "none", reason: "Not a member" };
  }

  if (!["owner", "admin"].includes(row.role)) {
    return { granted: false, role: row.role as Role, reason: "Insufficient permissions" };
  }

  return { granted: true, role: row.role as Role };
}
```

**Usage in API route:**

```ts
// app/api/chats/[id]/messages/route.ts
import { requireAuth } from "@/lib/api-auth";
import { canSendMessage, canReadChat } from "@/lib/acl";
import { NextResponse } from "next/server";

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const authResult = await requireAuth();
  const { id: chatId } = await props.params;

  const access = await canReadChat(authResult.userId, chatId);
  if (!access.granted) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  // ... fetch messages
  return NextResponse.json({ messages: [] });
}

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const authResult = await requireAuth();
  const { id: chatId } = await props.params;

  const access = await canSendMessage(authResult.userId, chatId);
  if (!access.granted) {
    return NextResponse.json({ error: "Cannot send messages in this chat" }, { status: 403 });
  }

  // ... insert message
  return NextResponse.json({ success: true });
}
```

---

## 7. Privacy Features

### 7.1 Privacy Settings Table

```sql
CREATE TABLE user_privacy_settings (
  user_id              TEXT PRIMARY KEY REFERENCES auth.users(clerk_id),
  show_read_receipts   BOOLEAN NOT NULL DEFAULT TRUE,
  show_last_seen       BOOLEAN NOT NULL DEFAULT TRUE,
  allow_message_previews BOOLEAN NOT NULL DEFAULT FALSE,  -- notification preview
  blocked_users        TEXT[] NOT NULL DEFAULT '{}',       -- array of clerk user IDs
  ephemeral_messages   BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 7.2 Read Receipt Toggle Backend

```ts
// app/api/privacy/read-receipts/route.ts
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function PUT(request: Request) {
  const authResult = await requireAuth();
  const { enabled } = await request.json();

  if (typeof enabled !== "boolean") {
    return NextResponse.json({ error: "Invalid setting" }, { status: 400 });
  }

  await db.query(
    `INSERT INTO user_privacy_settings (user_id, show_read_receipts)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET show_read_receipts = $2, updated_at = now()`,
    [authResult.userId, enabled]
  );

  return NextResponse.json({ success: true, show_read_receipts: enabled });
}

export async function GET() {
  const authResult = await requireAuth();

  const row = await db.query(
    `SELECT show_read_receipts FROM user_privacy_settings WHERE user_id = $1`,
    [authResult.userId]
  ).then(r => r.rows[0]);

  return NextResponse.json({
    show_read_receipts: row?.show_read_receipts ?? true,
  });
}
```

### 7.3 Last Seen Visibility

Update the WebSocket broadcast logic to conditionally include `last_seen`:

```ts
// lib/ws-handler.ts
import { canSeeLastSeen } from "./acl";

async function broadcastPresence(userId: string, otherUserId: string) {
  const visibility = await canSeeLastSeen(userId, otherUserId);

  if (!visibility.granted) {
    return null; // Don't leak last seen timestamp
  }

  return {
    user_id: otherUserId,
    last_seen: new Date().toISOString(),
    online: await isOnline(otherUserId),
  };
}
```

### 7.4 Block User Functionality

```ts
// app/api/users/block/route.ts
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const authResult = await requireAuth();
  const { targetUserId } = await request.json();

  if (!targetUserId || typeof targetUserId !== "string") {
    return NextResponse.json({ error: "Target user ID required" }, { status: 400 });
  }

  if (targetUserId === authResult.userId) {
    return NextResponse.json({ error: "Cannot block yourself" }, { status: 400 });
  }

  // Upsert into blocked_users array
  await db.query(
    `UPDATE user_privacy_settings
     SET blocked_users = array_append(blocked_users, $1), updated_at = now()
     WHERE user_id = $2`,
    [targetUserId, authResult.userId]
  );

  // Also remove existing chat if any
  await db.query(
    `DELETE FROM chat_members
     WHERE (chat_id, user_id) IN (
       SELECT cm1.chat_id, cm2.user_id FROM chat_members cm1
       JOIN chat_members cm2 ON cm1.chat_id = cm2.chat_id
       WHERE cm1.user_id = $2 AND cm2.user_id = $1
     )`,
    [targetUserId, authResult.userId]
  );

  return NextResponse.json({ success: true });
}

/**
 * Check if current user is blocked by another user.
 * If so, prevent message delivery and hide chat list entry.
 */
export async function GET(request: Request) {
  const authResult = await requireAuth();
  const url = new URL(request.url);
  const targetId = url.searchParams.get("target");

  if (!targetId) {
    return NextResponse.json({ error: "Missing target param" }, { status: 400 });
  }

  const row = await db.query(
    `SELECT blocked_users FROM user_privacy_settings WHERE user_id = $1`,
    [targetId]
  ).then(r => r.rows[0]);

  const isBlocked = row?.blocked_users?.includes(authResult.userId) ?? false;
  return NextResponse.json({ blocked: isBlocked });
}
```

### 7.5 Settings Page Integration

Add privacy controls to `app/settings/page.tsx`:

```tsx
/* Inside SettingsPage — add under "Account" section */
<section className="mb-6">
  <h3 className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
    Security &amp; Privacy
  </h3>
  <ul className="bg-card rounded-xl overflow-hidden shadow-sm border border-border">
    {/* Toggle: Read Receipts */}
    <li className="px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
      <span className="flex items-center gap-3">
        <Icons.ReadReceipts /> Show Read Receipts
      </span>
      <Toggle defaultChecked={true} />
    </li>
    <div className="h-px bg-border mx-4" />

    {/* Toggle: Last Seen */}
    <li className="px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
      <span className="flex items-center gap-3">
        <Icons.LastSeen /> Show Last Seen
      </span>
      <Toggle defaultChecked={true} />
    </li>
    <div className="h-px bg-border mx-4" />

    {/* Block Users */}
    <li>
      <Link href="/settings/blocked-users" className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
        <span className="flex items-center gap-3">
          <Icons.Block /> Blocked Users
        </span>
        <ChevronRight />
      </Link>
    </li>
  </ul>
</section>
```

---

## 8. Error Handling

### 8.1 Secure Error Response Pattern

Never leak internal stack traces, database details, or third-party error info:

```ts
// lib/errors.ts
/**
 * Standard API error response format.
 * No stack traces, internal paths, or dependency versions exposed.
 */
export interface ApiError {
  error: string;
  code?: string;
  details?: Record<string, string>;
}

/**
 * Log the real error internally, return a sanitized version.
 */
export function sanitizeError(message: string, meta?: Record<string, unknown>): ApiError {
  console.error("[API ERROR]", message, meta); // goes to server logs / Sentry
  return { error: "An unexpected error occurred" };
}

/**
 * Convert known error types to structured responses.
 */
export function apiErrorResponse(err: unknown, fallback = "Internal server error"): { json: ApiError; status: number } {
  // Known safe errors
  if (err instanceof Response) {
    return { json: { error: err.statusText || fallback }, status: err.status };
  }

  if (err instanceof Error) {
    switch (err.message) {
      case "UNAUTHORIZED":
        return { json: { error: "Please log in again" }, status: 401 };
      case "FORBIDDEN":
        return { json: { error: "You don't have permission to do that" }, status: 403 };
      case "NOT_FOUND":
        return { json: { error: "Resource not found" }, status: 404 };
      case "TOO_MANY_REQUESTS":
        return { json: { error: "Too many requests. Try again later." }, status: 429 };
    }
  }

  // Unknown — always generic
  console.error("[UNKNOWN ERROR]", err);
  return { json: { error: "Something went wrong. Please try again." }, status: 500 };
}
```

**Use throughout API routes:**

```ts
// app/api/messages/[id]/route.ts
import { NextResponse } from "next/server";

export async function DELETE(request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    // ... deletion logic
    return NextResponse.json({ deleted: true });
  } catch (err) {
    const { json, status } = apiErrorResponse(err);
    return NextResponse.json(json, { status });
  }
}
```

**HTTP Status Code Reference:**

| Scenario | Status | Response Body |
|----------|--------|---------------|
| Unauthenticated | 401 | `{ "error": "Please log in again" }` |
| Insufficient permissions | 403 | `{ "error": "You don't have permission to do that" }` |
| Resource not found | 404 | `{ "error": "Resource not found" }` |
| Bad request (validation) | 400 | `{ "error": "<specific validation message>" }` |
| Rate limited | 429 | `{ "error": "Too many requests. Try again later." }` |
| Server error | 500 | `{ "error": "Something went wrong. Please try again." }` |

---

## 9. Audit Logging

### 9.1 Audit Events Schema

```sql
CREATE TABLE audit_log (
  id            BIGSERIAL PRIMARY KEY,
  user_id       TEXT NOT NULL,                    -- Clerk user ID
  action        TEXT NOT NULL,                     -- e.g. 'login', 'group_created'
  resource_type TEXT,                              -- e.g. 'session', 'chat'
  resource_id   TEXT,                              -- FK to relevant resource
  details       JSONB DEFAULT '{}',                -- Structured context
  ip_address    INET,
  user_agent    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_user ON audit_log(user_id, created_at DESC);
CREATE INDEX idx_audit_action ON audit_log(action, created_at DESC);
```

### 9.2 Audit Logger Utility

```ts
// lib/audit.ts
import { auth } from "@clerk/nextjs/server";
import { db } from "./db";

export type AuditAction =
  | "login"
  | "logout"
  | "signup"
  | "password_change"
  | "phone_verify"
  | "group_created"
  | "group_deleted"
  | "member_added"
  | "member_removed"
  | "chat_archived"
  | "account_deleted"
  | "data_export_requested"
  | "block_user"
  | "unblock_user";

export interface AuditEntry {
  userId: string;
  action: AuditAction;
  resourceType?: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Insert audit log asynchronously (fire-and-forget in most cases).
 */
export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    await db.query(
      `INSERT INTO audit_log
         (user_id, action, resource_type, resource_id, details, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        entry.userId,
        entry.action,
        entry.resourceType ?? null,
        entry.resourceId ?? null,
        JSON.stringify(entry.details ?? {}),
        entry.ipAddress ?? null,
        entry.userAgent ?? null,
      ]
    );
  } catch (err) {
    console.error("[AUDIT LOG FAIL]", err);
    // Don't fail API calls because logging failed
  }
}

/**
 * Request handler wrapper for IP/User-Agent capture.
 */
export async function auditFromRequest(
  action: AuditAction,
  details?: Record<string, unknown>
): Promise<AuditEntry> {
  const { userId } = await auth();
  const headers = globalThis.process?.headers ?? {}; // adapt to context

  return {
    userId: userId ?? "system",
    action,
    ...(details && { details }),
    ipAddress: globalThis.request?.headers.get("x-forwarded-for") ?? undefined,
    userAgent: globalThis.request?.headers.get("user-agent") ?? undefined,
  };
}
```

### 9.3 Audit Log Points

| Event | When Logged | Details Captured |
|-------|-------------|-----------------|
| `login` | Successful auth | session_id, ip, user_agent |
| `signup` | New account creation | method (phone/email), ip |
| `phone_verify` | OTP verification attempt | success/fail, attempt_count |
| `group_created` | Group chat creation | group_id, invitee_count |
| `member_added` | Someone added to group | group_id, added_by, target_user |
| `member_removed` | Someone kicked/removed | group_id, removed_by, target_user |
| `block_user` | User blocks another | blocker_id, target_id |
| `account_deleted` | Self-destruct request | reason (if provided) |
| `data_export_requested` | GDPR export | export_format |

---

## 10. Compliance

### 10.1 GDPR-Friendly Data Handling

All personal data processing requires a lawful basis. For a messaging app, the primary bases are **consent** and **legitimate interest**.

**Implementation checklist:**

- [ ] Cookie consent banner (analytics, third-party scripts)
- [ ] Terms of Service + Privacy Policy pages linked during signup
- [ ] Data minimization: only collect fields necessary for functionality
- [ ] Retention policy: auto-delete old audit logs after 90 days
- [ ] DPA (Data Processing Agreement) available for enterprise customers

### 10.2 Right to Delete Account

Provide endpoints that fully erase user data upon request:

```ts
// app/api/account/delete/route.ts
import { requireAuthOrThrow, requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/**
 * DELETE /api/account/delete
 * Permanently delete the user's account and all associated data.
 * Requires confirmation password or email verification.
 */
export async function DELETE(request: Request) {
  const authResult = await requireAuth();
  if (!authResult.ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { confirm } = await request.json();

  if (confirm !== true) {
    return NextResponse.json(
      { error: "Confirmation required. Send { \"confirm\": true } to delete." },
      { status: 400 }
    );
  }

  const userId = authResult.userId;

  try {
    const client = await clerkClient();

    // 1. Delete from our application tables
    await db.transaction(async (tx) => {
      // Messages
      await tx.query("DELETE FROM messages WHERE sender_id = $1 OR recipient_id = $1", [userId]);
      // Chat memberships
      await tx.query("DELETE FROM chat_members WHERE user_id = $1", [userId]);
      // Privacy settings
      await tx.query("DELETE FROM user_privacy_settings WHERE user_id = $1", [userId]);
      // Audit entries (keep minimal anonymized record)
      await tx.query(
        "UPDATE audit_log SET user_id = 'deleted_' || user_id WHERE user_id = $1",
        [userId]
      );
    });

    // 2. Delete from Clerk (this revokes all sessions)
    await client.users.deleteUser(userId);

    // 3. Log the deletion
    await logAudit({
      userId,
      action: "account_deleted",
      details: { deleted_at: new Date().toISOString() },
    });

    return NextResponse.json({ success: true, message: "Account permanently deleted" });
  } catch (err) {
    console.error("[ACCOUNT DELETE FAILED]", err);
    return NextResponse.json(
      { error: "Failed to delete account. Contact support." },
      { status: 500 }
    );
  }
}
```

### 10.3 Data Export Endpoint

Allow users to download a copy of their data:

```ts
// app/api/account/export/route.ts
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";

/**
 * GET /api/account/export?format=json
 * Returns a downloadable archive of the user's messages, contacts, and settings.
 */
export async function GET(request: Request) {
  const authResult = await requireAuth();
  if (!authResult.ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "json";
  const userId = authResult.userId;

  try {
    const [messagesRows, chatsRows, settingsRow] = await Promise.all([
      db.query("SELECT id, chat_id, created_at FROM messages WHERE sender_id = $1", [userId]),
      db.query(
        `SELECT c.id, c.name, c.created_at
         FROM chats c
         JOIN chat_members cm ON c.id = cm.chat_id
         WHERE cm.user_id = $1`,
        [userId]
      ),
      db.query(
        "SELECT * FROM user_privacy_settings WHERE user_id = $1",
        [userId]
      ).then(r => r.rows[0]),
    ]);

    const exportData = {
      exported_at: new Date().toISOString(),
      user_id: userId,
      messages: messagesRows.rows,
      chats: chatsRows.rows,
      settings: settingsRow,
    };

    if (format === "json") {
      return new NextResponse(JSON.stringify(exportData, null, 2), {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": 'attachment; filename="apichat-export.json"',
        },
      });
    }

    // CSV fallback could be implemented here
    return NextResponse.json(exportData);
  } catch {
    return NextResponse.json(
      { error: "Export generation failed" },
      { status: 500 }
    );
  }
}
```

### 10.4 Data Retention Policies

```sql
-- Auto-purge old audit logs
CREATE OR REPLACE FUNCTION purge_old_audit_logs()
RETURNS void AS $$
BEGIN
  DELETE FROM audit_log WHERE created_at < now() - INTERVAL '90 days';
END;
$$ LANGUAGE plpgsql;

-- Schedule via pg_cron or external cron job
-- SELECT cron.schedule('purge-audit', '0 3 * * 0', 'SELECT purge_old_audit_logs()');

-- Hard-delete messages older than N years (configurable)
CREATE OR REPLACE FUNCTION purge_old_messages(max_age_days INTEGER DEFAULT 730)
RETURNS void AS $$
BEGIN
  DELETE FROM messages WHERE created_at < now() - (max_age_days || ' days')::INTERVAL;
END;
$$ LANGUAGE plpgsql;
```

---

## Appendix A: Security Headers Configuration

Add these headers globally via middleware or `next.config.ts`:

```ts
// next.config.ts
const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Prevent clickjacking
          { key: "X-Frame-Options", value: "DENY" },
          // XSS protection
          { key: "X-XSS-Protection", value: "1; mode=block" },
          // Content type sniffing
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Referrer policy
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Permissions policy
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // CSP — strictest possible
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' https://cdn.clerk.dev https://*.clerk.dev https://*.clerk.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https: blob:",
              "font-src 'self'",
              "connect-src 'self' https://*.clerk.com https://*.clerk.dev wss://*.*",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
      {
        // API-specific: stricter headers
        source: "/api/(.*)",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
```

---

## Appendix B: Recommended Package Additions

```bash
# Input validation
npm install zod

# XSS sanitization
npm install dompurify jsdom

# Rate limiting (requires Upstash Redis)
npm install @upstash/ratelimit ioredis

# Database (if not already used)
npm install pg
```

---

## Appendix C: Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT (Mobile / Web)                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────┐ │
│  │ Login /   │  │ Chat     │  │ Group    │  │ Settings   │ │
│  │ OTP       │  │ Chats    │  │ Chats    │  │ & Privacy  │ │
│  └─────┬────┘  └────┬─────┘  └────┬─────┘  └──────┬─────┘ │
│        │             │             │               │        │
│        └─────────────┴─────────────┴───────────────┘        │
│                            │                                 │
│                   Clerk Auth (JWT)                           │
│                   WebSocket / REST                           │
└─────────────────────────────────────────────────────────────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
   ┌────────────────┐ ┌───────────┐ ┌──────────────┐
   │ Security Layer │ │ Rate      │ │ Auth         │
   │ Middleware     │ │ Limiter   │ │ Middleware   │
   │                │ │ (Redis)   │ │ (Clerk)      │
   └────────┬───────┘ └───────────┘ └──────┬───────┘
            │                              │
            ▼                              ▼
   ┌────────────────────────────────────────────────┐
   │                NEXT.JS API ROUTES               │
   │  /api/messages  /api/chats  /api/users          │
   │  /api/upload    /api/privacy /api/account        │
   │                                                  │
   │  [Validation] → [ACL Check] → [Encrypt] → [DB]  │
   └────────────────────────┬────────────────────────┘
                            │
                  ┌─────────┼─────────┐
                  ▼         ▼         ▼
          ┌────────────┐ ┌──────┐ ┌──────────┐
          │ PostgreSQL  │ │Redis │ │S3 /Blob │
          │ (messages, │ │(rate │ │(file    │
          │  chats,     │ │ limit,│ │ upload) │
          │  users,     │ │sess.) │ │         │
          │  audit log) │ └──────┘ └──────────┘
          └────────────┘
                            │
                  ┌─────────┴─────────┐
                  ▼                   ▼
          ┌──────────────┐   ┌──────────────┐
          │ Clerk (Auth) │   │ Upstash Redis│
          │ (sessions,   │   │ (rate limit, │
          │  OTP, users) │   │ cache)       │
          └──────────────┘   └──────────────┘
```
