# APICHAT — File Storage & Media Handling Architecture

Designed for a Next.js 16 (App Router) + Clerk auth + PostgreSQL + Cloudflare R2/CDN messenger built from the screens: chat list, chat thread with image attachments, emoji/sticker picker in the input bar, and profile avatars.

---

## Table of Contents

1. [Avatar Storage](#1-avatar-storage)
2. [Image Messages](#2-image-messages)
3. [File Uploads](#3-file-uploads)
4. [S3/R2 Integration — Presigned URL Flow](#4-s3r2-integration--presigned-url-flow)
5. [Data Model Extension](#5-data-model-extension)
6. [CDN Strategy](#6-cdn-strategy)
7. [Cleanup Policies](#7-cleanup-policies)
8. [API Endpoints Reference](#8-api-endpoints-reference)

---

## 1. Avatar Storage

### 1.1 Upload Flow (Camera / Gallery)

```
┌──────────────┐     ┌───────────────┐     ┌──────────────┐     ┌──────────────┐
│  Mobile / Web │     │  Next.js API   │     │  Cloudflare   │     │   Postgres    │
│  Client       │────▶│  Gateway       │────▶│  R2 Bucket   │────▶│  DB           │
│  (camera/     │     │               │     │  apichat-     │     │  users        │
│   gallery)    │     │               │     │   media      │     │                │
└──────────────┘     └───────────────┘     └──────────────┘     └──────────────┘
```

**Step-by-step flow:**

| Step | Action | Detail |
|------|--------|--------|
| 1 | User triggers `camera` or `gallery` input | `<input type="file" accept="image/*" capture="environment">` on mobile; native file picker on web |
| 2 | Client reads file as `ArrayBuffer` / `Blob` | Max raw size allowed: **10 MB** before rejection |
| 3 | Client compresses via Canvas API (`HTMLCanvasElement.toBlob({quality: 0.75, type: 'image/jpeg'})`) | Reduces typical photo from ~4 MB to ~150–400 KB |
| 4 | Optional server-side re-compress if client skipped | Next.js route handler calls Sharp for final compression |
| 5 | Request presigned URL: `POST /api/upload/avatar` | Server validates Clerk session, generates R2 pre-signed PUT, returns `{ url, key, expires }` |
| 6 | Client `PUT`s blob directly to R2 | No data touches the application server |
| 7 | Server confirms & updates DB row | `PUT /api/upload/avatar/confirm` sets `users.avatar_url` and `avatar_thumbnail_url` |

### 1.2 Compression Pipeline

```
Raw image (up to 10 MB)
         │
         ▼
[Client-side] Canvas resize → max-width 1200px, quality 0.75 JPEG
         │
         ▼
[Server-side - optional] Sharp pipeline:
  ├─ resize(256, 256, { fit: 'cover' })        → thumbnail (avoids_client)
  ├─ resize(1200, null, { fit: 'inside' })     → full-size avatar
  ├─ jpeg({ quality: 75, progressive: true })   → optimize
  └─ metadata extraction (width, height, mime)  → store in DB
         │
         ▼
Upload two versions to R2:
  avatars/{userId}/thumb_256.jpg     (stored at CDN edge)
  avatars/{userId}/original.webp      (primary format, smaller than JPEG)
```

**Quality targets per avatar type:**

| Version | Dimensions | Format | Approx. Size | Target |
|---------|-----------|--------|-------------|--------|
| Thumbnail | 120 x 120 px (cover) | WebP | < 20 KB | Chat list, mentions |
| Small avatar | 256 x 256 px (cover) | WebP | < 40 KB | Message header, sidebar |
| Full avatar | 1200 x 1200 px | WebP | < 300 KB | Profile page edit |

### 1.3 CDN Distribution

Cloudflare CNAME record points `media.apichat.com` to R2's public bucket endpoint. Cache rules:

| Rule | Path Pattern | TTL | SMaxAge | Stale-While-Revalidate |
|------|-------------|-----|---------|----------------------|
| Avatar cache | `/avatars/**` | 1 year | 1 year | 7 days |
| Image thumb | `/messages/thumbs/**` | 7 days | 1 day | 3 days |
| Image full | `/messages/full/**` | 1 day | 6 hours | 1 hour |

Cache is invalidated by **filename versioning** — when an avatar changes, upload to a new keyed name (`avatars/{userId}/v2_thumb_256.webp`) and update the DB column. The old object is left for the TTL to expire (or purged immediately via Cloudflare API).

---

## 2. Image Messages

### 2.1 Attach Images in Chat

Users tap the paperclip / image icon in the chat input bar. A native picker opens. On selection:

```
UI States:
  SELECTED  → Show selected image preview with cancel button + progress bar
  UPLOADING → Overlay spinner, show "Sending…"
  SENT      → Swap to green checkmark (delivered), double-checkmark (read)
  FAILED    → Red exclamation; tap to retry upload
```

**Frontend component contract (Next.js / React):**

```tsx
// Components/ImageAttachmentPicker.tsx (conceptual)
<ImageAttachmentPicker
  chatId={chat.id}
  maxSizeBytes={10 * 1024 * 1024}   // 10 MB
  maxDimension={4096}                // pixels
  onPreview={(blob) => setPreview(blob)}
  onUploadStarted={() => setState('uploading')}
  onUploadSuccess={(msgId) => insertMessagePlaceholder(msgId)}
  onUploadError={(err) => setState('failed', err)}
/>
```

### 2.2 Thumbnail vs Full-Size Versions

Every uploaded image message produces three stored variants in R2:

| Variant | Dimensions | Purpose | URL pattern |
|---------|-----------|---------|------------|
| Preview | 150 x 150 max | Chat list bubble, grid view | `https://media.apichat.com/messages/thumbs/{messageId}_150.webp` |
| Medium | 800 x 800 max | Timeline display inside chat | `https://media.apichat.com/messages/medium/{messageId}_800.webp` |
| Full | original dimensions (capped 4096 px) | Expand-to-full viewer | `https://media.apichat.com/messages/full/{messageId}.webp` |

Lazy loading strategy:

```
Initial load: render only thumbnail (Preview) at 150 px.
On scroll into viewport (< 50 px margin): swap src to Medium variant.
On tap/click: open Lightbox/FullViewer which fetches Full variant on demand.

Implementation:
<img loading="lazy"
     src={thumbUrl}
     srcSet={`${mediumUrl} 800w`}
     sizes="(max-width: 480px) 100vw, 320px"
     onClick={() => openFullViewer(fullUrl)}
/>
```

### 2.3 Lazy Loading Implementation

```typescript
// app/api/images/[messageId]/route.ts — Next.js Route Handler
import { auth } from '@clerk/nextjs/server';
import { getR2Object } from '@/lib/r2';

// Streaming response for full-size images; supports Range requests
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ messageId: string }> }
) {
  const { userId } = await auth();
  if (!userId) return new Response('Unauthorized', { status: 401 });

  const { messageId } = await params;
  const { url, contentType, headers } = await getR2Object(messageId);

  return new Response(url.body as ReadableStream, {
    headers: {
      'Content-Type': contentType,
      ...headers,
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=3600',
    },
  });
}
```

The full-image GET route goes through the API gateway so we can verify the requesting user has access to the chat that owns the message. Thumbnails hit the public CDN bypass (no auth needed) for performance.

---

## 3. File Uploads

### 3.1 Supported File Types

| Category | Extensions | Max Size | Virus Scan? |
|----------|-----------|----------|-------------|
| Images | .jpg, .jpeg, .png, .webp, .gif, .heic | 10 MB | Yes (metadata extraction) |
| Documents | .pdf, .doc, .docx, .xls, .xlsx, .ppt, .pptx | 25 MB | Yes (ClamAV) |
| Text | .txt, .csv, .md, .json, .xml, .log | 5 MB | No |
| Archives | .zip, .rar, .7z, .tar.gz | 50 MB | Yes (ClamAV) |
| Audio | .mp3, .wav, .ogg, .m4a | 20 MB | Yes (metadata extraction) |
| Video | .mp4, .webm | 100 MB (premium users) | Metadata only |
| Executables | .exe, .msi, .dmg, .apk, .appx | **Blocked** | N/A |

### 3.2 Upload Flow for Generic Files

```
┌──────────┐    presigned URL    ┌────────────┐   direct PUT    ┌──────────┐
│  Client   │ ─────────────────▶│  API GW    │ ◀────────────── │  R2     │
│          │◀────────────────── │ (verify ACL)│              └──────────┘
│  confirm  │                     │             │                 │
│  ────────▶                      ──────────────▶  scan queue  ┌──────────┐
│  DB row   │                    ┌────────────┐  (async)       │ ClamAV   │
│  updated  │                    │  Worker    │ ◀─ malicious ── │  Engine  │
└──────────┘                    │  (BullMQ)  │                 └──────────┘
                                └────────────┘                       │
                                   │ clean                         ▼
                                   └────────────▶ mark_safe(true)
```

### 3.3 Virus Scanning Pipeline

```typescript
// Worker processes uploads via BullMQ queue
import { Queue, Worker } from 'bullmq';
import { execFile } from 'child_process';

const scanQueue = new Queue('file-scans', { connection: redisConn });

// Triggered after R2 upload confirmation webhook
scanQueue.add('scan-file', {
  objectId: key,          // R2 object key
  messageId: msgId,
});

// Worker (runs outside APIGW, separate process)
const worker = new Worker('file-scans', async (job) => {
  const result = await clamScan(job.data.objectId);
  if (result.isInfected) {
    await deleteR2Object(job.data.objectId);
    await markMessageAsMalicious(job.data.messageId);
    // Notify sender: "File blocked for safety reasons"
  } else {
    await markMessageSafe(job.data.messageId);
  }
});
```

### 3.4 Server-Side Validation

| Check | Where | Threshold |
|-------|-------|-----------|
| MIME type verification | API GW | Reject mismatch between extension and actual MIME |
| Magic byte validation | API GW | e.g., PDF must start `%PDF-` |
| Size enforcement | API GW + R2 upload preset | Hard cap at configured limit |
| Filename sanitization | API GW | Strip path separators, Unicode control chars, null bytes |
| Duplicate detection | API GW | SHA-256 hash comparison; skip upload if identical file exists |
| Exif data stripping | Sharp (server) or client | Remove GPS, device info from photos |

---

## 4. S3/R2 Integration — Presigned URL Flow

### 4.1 Architecture

```
                    ┌─────────────────────────────────────┐
                    │         Cloudflare R2               │
                    │  Bucket: apichat-media              │
                    │  Region: auto (closest to reader)   │
                    │  Access: Private (pre-signed only)  │
                    │  Public CDN endpoint available      │
                    └─────────────────────────────────────┘
                           ▲            ▲
                           │            │
              presigned PUT │            │ CDN GET (public TTL)
              (short-lived)│            │ (cached at edge)
                           │            │
              ┌────────────┴────────────┴────────────┐
              │        Next.js API Gateway            │
              │        (Route Handlers in /app/api)   │
              └───────────────────────────────────────┘
```

### 4.2 Detailed Presigned URL Exchange

#### Step 1 — Client requests a presigned URL

```
POST /api/upload/prepare
Authorization: Bearer <clerk-token>
Content-Type: application/json

{
  "type": "avatar",               // "avatar" | "message-image" | "file" | "group-cover"
  "contentType": "image/webp",
  "fileName": "profile.webp",
  "expectedSize": 245000,          // bytes, sent by client
  "metadata": { "userId": "usr_abc123" }
}
```

#### Step 2 — Server responds with presigned URL

```json
{
  "url": "https://apichat-media.r2.cloudflarestorage.com/apichat-media/avatars/usr_abc123/v3_avatar_1733241600.webp?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=R2_ACCESS_KEY%2F20251203%2Fauto%2Fs3%2Faws4_request&X-Amz-Expires=120&X-Amz-Signature=abc...",
  "key": "avatars/usr_abc123/v3_avatar_1733241600.webp",
  "expiresAt": "2025-12-03T14:32:00Z",
  "fields": {
    "bucket": "apichat-media",
    "region": "auto",
    "acl": "private"
  }
}
```

Presigned URLs expire after **120 seconds** by default. For large files (>50 MB), use **multipart presigned URLs**.

#### Step 3 — Client uploads directly to R2

```http
PUT https://apichat-media.r2.cloudflarestorage.com/apichat-media/avatars/usr_abc123/v3_avatar_1733241600.webp?X-Amz-... HTTP/1.1
Host: apichat-media.r2.cloudflarestorage.com
Content-Type: image/webp
Content-Length: 245000
X-Amz-Checksum-Algo: CRC64NVME

<binary payload>
```

#### Step 4 — Client notifies server upload is complete

```
POST /api/upload/complete
Authorization: Bearer <clerk-token>
Content-Type: application/json

{
  "uploadId": "upl_xyz789",        // correlator from prepare step
  "key": "avatars/usr_abc123/v3_avatar_1733241600.webp",
  "size": 245000,
  "contentType": "image/webp",
  "checksum": "sha256:e3b0c44298fc..."
}
```

#### Step 5 — Server confirms, generates thumbnails, records in DB

```json
{
  "status": "success",
  "record": {
    "id": "msg_01JqA1b2C3d4E5f6G7h8I9j0",
    "url": "https://media.apichat.com/avatars/usr_abc123/v3_avatar_1733241600.webp",
    "thumbnailUrl": "https://media.apichat.com/avatars/usr_abc123/v3_thumb_120.webp",
    "mimeType": "image/webp",
    "width": 1200,
    "height": 1200,
    "size": 245000,
    "storageKey": "avatars/usr_abc123/v3_avatar_1733241600.webp"
  }
}
```

### 4.3 Multipart Upload for Large Files (>100 MB)

For video and large archives, use S3 multipart upload:

```
POST  /api/upload/prepare-multipart   → { uploadId, partSize, partCount }
GET   /api/upload/presigned-part      → signed URL for each part (repeat)
PUT   <presigned-part-url>            → upload part N (client loops for all parts)
POST  /api/upload/complete-multipart  → { status, urls[], finalKey }
```

Part size starts at 5 MB and scales: `ceil(totalSize / minParts)` where `minParts = 1000`.

---

## 5. Data Model Extension

### 5.1 New Database Tables

Extend the existing PostgreSQL schema (from `BACKEND_ARCHITECTURE.md`) with these tables:

#### `user_storage_quota`

Tracks per-user storage consumption for billing and soft-limits.

```sql
CREATE TABLE user_storage_quota (
  user_id    UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  used_bytes BIGINT   DEFAULT 0,
  limit_bytes BIGINT  DEFAULT 524288000,  -- 500 MB free tier
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed on user creation
INSERT INTO user_storage_quota (user_id, limit_bytes)
SELECT id, 524288000 FROM users;
```

#### `media_files`

Central registry for every uploaded asset. Decouples storage metadata from messages.

```sql
CREATE TABLE media_files (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_type   VARCHAR(30) NOT NULL CHECK (parent_type IN ('avatar', 'message', 'group_cover', 'sticker', 'custom')),
  parent_id     UUID,                          -- FK to users.id, messages.id, chats.id, etc.
  storage_key   VARCHAR(500) NOT NULL,         -- R2 object key
  storage_bucket VARCHAR(100) NOT NULL DEFAULT 'apichat-media',
  content_type  VARCHAR(150) NOT NULL,         -- MIME type
  original_size BIGINT NOT NULL,              -- original uploaded bytes
  width         INTEGER,                       -- pixel dimensions (images/video)
  height        INTEGER,
  duration_ms   INTEGER,                       -- audio/video duration in ms
  is_public     BOOLEAN DEFAULT false,         -- publicly accessible via CDN?
  virus_status  VARCHAR(20) DEFAULT 'pending'
                          CHECK (virus_status IN ('pending', 'clean', 'malicious', 'skipped')),
  checksum_sha256 CHAR(64),                     -- for deduplication
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  scanned_at    TIMESTAMPTZ
);

-- Indexes for fast lookups
CREATE INDEX idx_media_files_parent ON media_files(parent_type, parent_id);
CREATE INDEX idx_media_files_owner ON media_files(owner_id);
CREATE INDEX idx_media_files_checksum ON media_files(checksum_sha256) WHERE checksum_sha256 IS NOT NULL;
```

#### `media_file_variants`

Stores metadata for each generated variant (thumb, medium, full).

```sql
CREATE TABLE media_file_variants (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_file_id UUID NOT NULL REFERENCES media_files(id) ON DELETE CASCADE,
  variant_name  VARCHAR(30) NOT NULL CHECK (variant_name IN ('thumb', 'small', 'medium', 'full', 'audio-thumbnail')),
  storage_key   VARCHAR(500) NOT NULL,
  content_type  VARCHAR(150) NOT NULL,
  width         INTEGER,
  height        INTEGER,
  size_bytes    BIGINT NOT NULL,
  cdn_url       VARCHAR(1000) NOT NULL,        -- fully-qualified CDN URL
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_media_variants_media_file ON media_file_variants(media_file_id);
```

### 5.2 Updated Existing Tables

#### `messages` — add columns for media references

```sql
ALTER TABLE messages
  ADD COLUMN media_file_id UUID REFERENCES media_files(id),
  ADD COLUMN alt_text VARCHAR(500),              -- accessibility caption for images
  ADD COLUMN media_deleted BOOLEAN DEFAULT false; -- soft-delete flag (retains conversation structure)
```

#### `users` — avatar reference

Already includes `avatar_url TEXT` (from the base schema). Extend:

```sql
ALTER TABLE users
  ADD COLUMN avatar_thumbnail_url TEXT,          -- direct CDN URL for 120px thumb
  ADD COLUMN avatar_media_file_id UUID REFERENCES media_files(id); -- link to canonical record
```

### 5.3 ER Diagram (Media Section)

```
users
  ├── avatar_media_file_id ─────────────┐
  │                                     │
chats                                 media_files
  │                   parent_type=group_cover │
  │                   parent_id=chats.id      │
  │                                     │
  ├── messages ──► parent_type=message     │
  │               parent_id=messages.id    │
  │                                        │
  └────────────────────────────────────────┘
                                         │
                                    media_file_variants
                                    variant_name: thumb
                                          medium
                                            full
```

---

## 6. CDN Strategy

### 6.1 Cloudflare Configuration

```
┌──────────────────────────────────────────────────────────────┐
│  DNS (Cloudflare)                                            │
│                                                              │
│  media.apichat.com ── CNAME ──► apichat-media.r2.dev        │
│  (Proxied / Orange cloud ON)                                 │
│                                                              │
│  Assets delivered via:                                       │
│    https://media.apichat.com/<path>                          │
│    ↓                                                         │
│  Cloudflare Edge Nodes (global)                               │
│    ↓ cached copies                                           │
│  R2 Origin Pull (only on cache miss or invalidation)         │
└──────────────────────────────────────────────────────────────┘
```

### 6.2 Cache Rules

| Rule Name | Match | Cache Duration | Bypass Cache? | Edge Cache TTL |
|-----------|-------|---------------|---------------|----------------|
| Avatar cache-long | `hostname eq "media.apichat.com" and url pathname =~ ^/avatars/.*` | Bypass origin | Always cache | 1 year |
| Image thumbs-medium | `hostname eq "media.apichat.com" and url pathname =~ ^/messages/thumbs/.*` | Bypass origin | Always cache | 7 days |
| Image full-short | `hostname eq "media.apichat.com" and url pathname =~ ^/messages/full/.*` | Bypass origin | Cache pass | 1 day |
| Auth-gated | `hostname eq "media.apichat.com" and url pathname contains "/auth/"` | Bypass | Never cache | 0 |
| Default-origin | All others | Proxy through origin | If no cache header | — |

### 6.3 Browser Cache Hints

Every R2 object is stored with:

```
Cache-Control: public, max-age=<TTL>, immutable
ETag: <sha256-of-content>
```

Because filenames contain hashes/version IDs, `immutable` is safe — changing content always means a new filename.

### 6.4 Image Transformation via Cloudflare Workers

Instead of generating every variant in the upload pipeline, offload real-time resizing to Cloudflare Images (or a custom Worker):

```
GET https://media.apichat.com/cdn-cgi/image/width=150,height=150,fit=crop,q=75/avatars/usr_abc123/original.webp
```

This reduces storage costs by storing only the full-res original and computing thumbnails on-demand at the edge. However, it adds CPU cost per request. For APICHAT's scale, pre-generation during upload is preferred; Cloudflare transforms act as a fallback for unexpected resize needs.

### 6.5 Custom Domain SSL

Cloudflare provides automatic HTTPS for proxied CNAME records. No manual certificate management needed. The certificate covers `media.apichat.com` via Cloudflare's Universal SSL.

---

## 7. Cleanup Policies

### 7.1 Temporary / Expired Presigned URLs

| Policy | Setting | Mechanism |
|--------|---------|-----------|
| Presigned URL expiry | 120 seconds | Enforced by R2 / AWS SDK |
| Failed-upload cleanup | Objects uploaded without `confirm` within 24 hours | Cron job scans R2 objects older than 24 h with `_tmp` suffix and deletes them |
| Aborted multipart | Part uploads not completed within 1 hour | R2 Lifecycle Rule: `AbortIncompleteMultipartUpload` after 1 hour |

```typescript
// Cron route: app/api/cron/clean-tmp-files/route.ts
import { cron } from 'next-cron';

cron.schedule('0 */6 * * *', async () => {
  // Delete any R2 objects with "_tmp" suffix older than 24 hours
  // with no corresponding record in media_files table
});
```

### 7.2 Expired Soft-Deleted Messages

When a user deletes a message containing an image/file:

```
Phase 1: messages.media_deleted = true (immediate)
Phase 2: media_files.virus_status = 'deleted' (after 30 days)
Phase 3: media_files + media_file_variants rows deleted (after 30 days)
Phase 4: R2 objects deleted (after 60 days)
```

Soft-delete gives users a grace period to restore. After 30 days the file is considered permanently deleted and the storage quota is freed.

### 7.3 Active Deletions (User-initiated permanent delete)

```
DELETE /api/media/:id
  1. Mark media_files.deleted = true
  2. Queue R2 deletion in BullMQ
  3. Delete R2 objects (original + all variants)
  4. Update user_storage_quota.used_bytes -= total_size
  5. Purge CDN cache for affected URLs via Cloudflare API
```

### 7.4 Storage Quotas Per User

| Tier | Limit | Overage Behavior |
|------|-------|-----------------|
| Free | 500 MB | Warn at 80 %; block upload at 100 % |
| Pro | 10 GB | Allow burst to 12 GB; bill overage |
| Enterprise | Unlimited | No block; monitor for anomalies |

```sql
-- Query: current usage per user
SELECT u.clerk_id, u.display_name, q.used_bytes, q.limit_bytes,
       ROUND(q.used_bytes::numeric / q.limit_bytes::numeric * 100, 1) AS pct_used
FROM user_storage_quota q
JOIN users u ON u.id = q.user_id
ORDER BY pct_used DESC;
```

Quota checks at upload time:

```typescript
// Inside POST /api/upload/prepare handler
const quota = await db.query(
  'SELECT used_bytes, limit_bytes FROM user_storage_quota WHERE user_id = $1', [userId]
);

if (quota.used_bytes + expectedSize > quota.limit_bytes) {
  return res.status(429).json({ error: 'Storage quota exceeded' });
}
```

### 7.5 LRU Eviction of Stickers & Emoji Packs

Custom sticker packs and uploaded emojis are eligible for eviction when:
- Total stickers > 500 per user (hard limit)
- Storage usage approaching quota

Stickers downloaded into local caches (SQLite / AsyncStorage on mobile) are retained even after server deletion for offline viewing.

### 7.6 Automated Retention Policy (R2 Lifecycle)

Configure R2 bucket lifecycle rules to automate long-term cleanup:

```xml
<LifecycleConfiguration>
  <!-- Delete temporary upload objects after 1 day -->
  <Rule>
    <ID>cleanup-tmp</ID>
    <Status>Enabled</Status>
    <Prefix>tmp/uploads/</Prefix>
    <Expiration>
      <Days>1</Days>
    </Expiration>
  </Rule>

  <!-- Delete orphaned objects (no DB reference) after 7 days -->
  <Rule>
    <ID>cleanup-orphaned</ID>
    <Status>Enabled</Status>
    <Filter>
      <And>
        <Prefix>orphaned/</Prefix>
        <TagSet>
          <Tag><Key>orphaned</Key><Value>true</Value></Tag>
        </TagSet>
      </And>
    </Filter>
    <Expiration>
      <Days>7</Days>
    </Expiration>
  </Rule>

  <!-- Abort incomplete multipart uploads after 1 hour -->
  <Rule>
    <ID>abort-multipart</ID>
    <Status>Enabled</Status>
    <AbortIncompleteMultipartUpload>
      <DaysAfterInitiation>1</DaysAfterInitiation>
    </AbortIncompleteMultipartUpload>
  </Rule>
</LifecycleConfiguration>
```

---

## 8. API Endpoints Reference

### 8.1 Complete Endpoint List

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| **Prepare Uploads** | | | |
| POST | `/api/upload/prepare` | Get presigned URL for any file type | Yes (Clerk) |
| POST | `/api/upload/prepare-multipart` | Get multipart upload ID + part URLs | Yes (Clerk) |
| GET | `/api/upload/presigned-part` | Get signed URL for specific part N | Yes (Clerk) |
| **Complete Uploads** | | | |
| POST | `/api/upload/complete` | Confirm single-file upload, generate variants | Yes (Clerk) |
| POST | `/api/upload/complete-multipart` | Finalize multipart upload | Yes (Clerk) |
| Avatar-specific | | | |
| POST | `/api/profile/avatar` | Quick-upload avatar (multipart flow) | Yes (Clerk) |
| DELETE | `/api/profile/avatar` | Remove avatar, revert to default | Yes (Clerk) |
| **Manage Media** | | | |
| GET | `/api/media/:id` | Get media file metadata + variant URLs | Yes (owner or chat member) |
| GET | `/api/media/:id/download` | Force-download original file | Yes (Clerk) |
| DELETE | `/api/media/:id` | Permanently delete media + free quota | Yes (owner) |
| PUT | `/api/media/:id/metadata` | Update alt text, caption, tags | Yes (owner) |
| **Query / Browse** | | | |
| GET | `/api/storage` | Current user's storage usage summary | Yes (Clerk) |
| GET | `/api/media?type=message` | List media attached to user's chats | Yes (Clerk) |
| GET | `/api/media?type=avatar` | List own avatars (version history) | Yes (Clerk) |
| **Webhooks / Internal** | | | |
| POST | `/api/webhook/r2` | R2 event notification (upload done) | Signed header only |
| POST | `/api/webhook/cloudflare-purge` | CDN purge confirmation | Internal IP only |
| GET | `/api/cron/clean-tmp-files` | Scheduled cleanup cron | Bearer token only |
| GET | `/api/cron/scan-pending` | Process queued virus scans | Bearer token only |

### 8.2 Endpoint Specification: `POST /api/upload/prepare`

**Request:**

```typescript
// Body
{
  type: 'avatar' | 'message-image' | 'file' | 'group-cover' | 'sticker';
  contentType: string;       // e.g., 'image/webp'
  fileName: string;          // sanitized filename
  expectedSize: number;      // bytes
  metadata?: Record<string, unknown>;
}

// Headers
Authorization: Bearer <clerk-session-token>
```

**Success Response (200):**

```json
{
  "uploadId": "upl_a1b2c3d4e5f6",
  "url": "https://apichat-media.r2.cloudflarestorage.com/apichat-media/avatars/usr_xyz/v2_avatar_1733241600.webp?X-Amz-...",
  "key": "avatars/usr_xyz/v2_avatar_1733241600.webp",
  "expiresAt": "2025-12-03T14:35:00Z",
  "cdnPublicUrl": "https://media.apichat.com/avatars/usr_xyz/v2_avatar_1733241600.webp",
  "maxRetries": 3,
  "retriesUsed": 0
}
```

**Error Responses:**

| Status | Body | Meaning |
|--------|------|---------|
| 401 | `{ "error": "Authentication required" }` | Invalid/missing Clerk token |
| 403 | `{ "error": "Forbidden file type" }` | MIME type not allowed |
| 403 | `{ "error": "Storage quota exceeded" }` | `used_bytes + expected > limit` |
| 409 | `{ "error": "Duplicate file detected" }` | Same SHA-256 already exists in system |
| 429 | `{ "error": "Too many pending uploads" }` | User has >5 unconfirmed uploads |
| 500 | `{ "error": "Upload preparation failed" }` | R2 SDK error, internal |

### 8.3 Endpoint Specification: `POST /api/upload/complete`

**Request:**

```typescript
// Body
{
  uploadId: string;
  key: string;                  // exact R2 object key
  size: number;                 // actual uploaded bytes
  contentType: string;
  checksum: string;             // sha256 hex digest
  // For messages:
  chatId?: string;
  replyToId?: string;
  altText?: string;
}

// Headers
Authorization: Bearer <clerk-session-token>
```

**Success Response (200):**

```json
{
  "status": "success",
  "record": {
    "mediaFile": {
      "id": "mf_01JqA1b2C3d4E5f6G7h8I9j0",
      "ownerId": "usr_xyz",
      "parentId": "msg_01KkB2c3D4e5F6g7H8i9J0k1",
      "parentType": "message",
      "storageKey": "avatars/usr_xyz/v2_avatar_1733241600.webp",
      "contentType": "image/webp",
      "originalSize": 245000,
      "width": 1200,
      "height": 1200,
      "virusStatus": "pending",
      "isPublic": false,
      "checksumSha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "createdAt": "2025-12-03T14:30:00Z",
      "variants": [
        {
          "variantName": "thumb",
          "cdnUrl": "https://media.apichat.com/avatars/usr_xyz/v2_thumb_120.webp",
          "width": 120,
          "height": 120,
          "sizeBytes": 18500
        },
        {
          "variantName": "medium",
          "cdnUrl": "https://media.apichat.com/avatars/usr_xyz/v2_medium_800.webp",
          "width": 800,
          "height": 800,
          "sizeBytes": 95000
        },
        {
          "variantName": "full",
          "cdnUrl": "https://media.apichat.com/avatars/usr_xyz/v2_avatar_1733241600.webp",
          "width": 1200,
          "height": 1200,
          "sizeBytes": 245000
        }
      ]
    },
    "message": {
      "id": "msg_01KkB2c3D4e5F6g7H8i9J0k1",
      "mediaFileId": "mf_01JqA1b2C3d4E5f6G7h8I9j0",
      "altText": null,
      "mediaDeleted": false
    }
  },
  "quotaUpdated": {
    "usedBytes": 1048576000,
    "limitBytes": 524288000,
    "percentUsed": 200.0,
    "overLimit": true
  }
}
```

**Error Responses:**

| Status | Body | Meaning |
|--------|------|---------|
| 400 | `{ "error": "Unknown uploadId" }` | No matching prepare record |
| 400 | `{ "error": "Size mismatch" }` | Actual size differs by >5% |
| 400 | `{ "error": "Checksum mismatch" }` | Corrupted upload detected |
| 404 | `{ "error": "Object not found in R2" }` | Object expired or was deleted |
| 500 | `{ "error": "Variant generation failed" }` | Sharp processing error |

### 8.4 Endpoint Specification: `DELETE /api/media/:id`

**Request:**

```
DELETE /api/media/mf_01JqA1b2C3d4E5f6G7h8I9j0
Authorization: Bearer <clerk-session-token>
```

**Success Response (200):**

```json
{
  "status": "deleted",
  "freedBytes": 358500,
  "deletedVariants": ["thumb", "medium", "full"],
  "cdnPurgedUrls": [
    "https://media.apichat.com/avatars/usr_xyz/v2_thumb_120.webp",
    "https://media.apichat.com/avatars/usr_xyz/v2_medium_800.webp",
    "https://media.apichat.com/avatars/usr_xyz/v2_avatar_1733241600.webp"
  ]
}
```

### 8.5 Endpoint Specification: `GET /api/storage`

**Request:**

```
GET /api/storage
Authorization: Bearer <clerk-session-token>
```

**Success Response (200):**

```json
{
  "tier": "free",
  "usedBytes": 1048576000,
  "limitBytes": 524288000,
  "percentUsed": 200.0,
  "overLimit": true,
  "breakdown": {
    "avatars": { "count": 3, "totalBytes": 750000 },
    "messages": { "count": 142, "totalBytes": 524288000 },
    "files": { "count": 12, "totalBytes": 104857600 },
    "stickers": { "count": 58, "totalBytes": 520000000 }
  },
  "recommendations": [
    "Delete old message images to free space",
    "Upgrade to Pro plan for 10 GB storage"
  ]
}
```

### 8.6 Full End-to-End Flow: Sending an Image Message

```
Time    Component                    Action
─────────────────────────────────────────────────────────────────────
0ms     User taps image in chat       Opens camera/gallery picker
150ms   User selects image            Client previews thumbnail
200ms   Client compresses image       Canvas: resize to max 1200 px, WebP 75%
400ms   Client requests presigned URL POST /api/upload/prepare
        └─ Request: { type:"message-image", contentType:"image/webp", expectedSize:320000 }
450ms   Server validates              Checks auth, quota, MIME type
460ms   Server generates presigned URL Generates R2 SDK SignedUrlParams
500ms   Client receives URL           POST /api/upload/prepare → 200 { url, key, expiresAt }
550ms   Client uploads to R2          PUT <presigned-url> with compressed blob
1200ms  Client calls complete         POST /api/upload/complete
        └─ Request: { uploadId, key, size, checksum, chatId, altText }
1250ms  Server confirms               Sharp generates thumb + medium variants
        Server inserts media_files row
        Server updates messages.media_file_id
        Server inserts media_file_variants rows (thumb, medium, full)
        Server enqueues virus scan job
1500ms  Client shows message          Swaps placeholder for image UI state
1500ms  WS broadcasts                 WebSocket: { type:"message:new", message:{...} }
1600ms  Other participants notified   Real-time image appears in their chat view
2000ms  Virus scan completes          (background worker) marks virus_status = "clean"
```

---

## Appendix A: Technology Summary

| Layer | Technology | Role |
|-------|-----------|------|
| Object Storage | Cloudflare R2 | Primary file storage; S3-compatible, zero egress fees |
| CDN | Cloudflare (proxied CNAME) | Global edge delivery; image caching; DDoS protection |
| Image Processing | Sharp (Node.js) | Server-side compression, resize, format conversion |
| Client Compression | Canvas API + WebP encoder | Pre-server reduction saves bandwidth and storage |
| Virus Scanning | ClamAV (standalone container) | Async scanning via BullMQ worker pool |
| Queue | BullMQ (Redis) | Upload confirmations, variant generation, virus scans, CDN purge |
| Database | PostgreSQL | Media metadata, variant records, storage quotas |
| Auth | Clerk | All upload endpoints gated behind Clerk session middleware |
| Orchestration | Next.js Route Handlers | Stateless API gateway between client and R2 |

## Appendix B: Environment Variables Required

```bash
# Cloudflare R2
R2_ACCOUNT_ID=your_account_id
R2_ACCESS_KEY_ID=your_access_key
R2_SECRET_ACCESS_KEY=your_secret_key
R2_BUCKET_NAME=apichat-media

# Cloudflare CDN
CF_API_TOKEN=your_cf_api_token
CF_ZONE_ID=your_zone_id

# Redis (for BullMQ queues)
REDIS_URL=redis://localhost:6379

# Storage limits (bytes)
UPLOAD_MAX_IMAGE_SIZE=10485760        # 10 MB
UPLOAD_MAX_DOCUMENT_SIZE=26214400     # 25 MB
UPLOAD_MAX_VIDEO_SIZE=104857600       # 100 MB
USER_STORAGE_FREE_LIMIT=524288000     # 500 MB

# Virus scanning
CLAMAV_HOST=clamav-service            # Docker service name or external host
CLAMAV_PORT=3310

# Clerk (existing)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

## Appendix C: TypeScript Interfaces

```typescript
interface UploadPrepareRequest {
  type: 'avatar' | 'message-image' | 'file' | 'group-cover' | 'sticker';
  contentType: string;
  fileName: string;
  expectedSize: number;
  metadata?: Record<string, unknown>;
}

interface UploadPrepareResponse {
  uploadId: string;
  url: string;                        // R2 presigned PUT URL
  key: string;                        // R2 object key
  expiresAt: string;                  // ISO timestamp
  cdnPublicUrl: string;               // public CDN URL (for immediate preview)
}

interface UploadCompleteRequest {
  uploadId: string;
  key: string;
  size: number;
  contentType: string;
  checksum: string;                  // sha256 hex
  chatId?: string;
  replyToId?: string;
  altText?: string;
}

interface MediaFileRecord {
  id: string;
  ownerId: string;
  parentId: string;
  parentType: string;
  storageKey: string;
  contentType: string;
  originalSize: number;
  width?: number;
  height?: number;
  virusStatus: 'pending' | 'clean' | 'malicious' | 'skipped';
  variants: MediaVariant[];
}

interface MediaVariant {
  variantName: 'thumb' | 'small' | 'medium' | 'full' | 'audio-thumbnail';
  cdnUrl: string;
  width?: number;
  height?: number;
  sizeBytes: number;
}

interface StorageUsageResponse {
  tier: string;
  usedBytes: number;
  limitBytes: number;
  percentUsed: number;
  overLimit: boolean;
  breakdown: Record<string, { count: number; totalBytes: number }>;
}
```
