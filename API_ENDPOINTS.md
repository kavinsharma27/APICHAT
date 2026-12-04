# Apichat REST API Specification

**Version:** 1.0.0
**Base URL:** `https://api.apichat.app/v1`
**Auth Scheme:** Bearer JWT token obtained via Clerk SDK integration
**Content-Type:** `application/json` for all request/response bodies unless multipart

---

## Global Conventions

### Standard Response Envelope
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req_abc123",
    "timestamp": "2026-12-03T10:30:00Z"
  }
}
```

### Error Response Envelope
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid phone number format.",
    "details": []
  },
  "meta": {
    "requestId": "req_abc123",
    "timestamp": "2026-12-03T10:30:00Z"
  }
}
```

### Common HTTP Status Codes
| Code | Meaning |
|------|---------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request / Validation Error |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 409 | Conflict |
| 429 | Too Many Requests |
| 500 | Internal Server Error |

### Pagination
All list endpoints support cursor-based pagination:

```
GET /v1/chats?limit=20&cursor=eyJpZCI6MTAwfQ==
```

Response includes:
```json
{
  "data": [...],
  "pagination": {
    "limit": 20,
    "cursor": "eyJpZCI6OTB9",
    "hasMore": true
  }
}
```

### Rate Limits (see individual endpoints for specifics)

| Level | Limit | Window |
|-------|-------|--------|
| Per IP overall | 1000 req | 5 min |
| Auth-heavy (OTP send, password change) | 5 req | 15 min |
| File upload (per file) | 3 concurrent uploads per user | — |
| WebSocket (chat) | 1 connection per device per user | — |

---

## 1. Authentication APIs

Integrates with Clerk SDK for session management. Clerk handles user identity; the backend maintains its own `users` table synced from Clerk with additional Apichat-specific fields.

### 1.1 Send OTP

Send a one-time code to a phone number for login/signup.

```
POST /auth/otp/send
```

**Authentication:** None required  
**Rate Limit:** 5 requests per 15 minutes per phone number

#### Request Body
```json
{
  "phone_number": "+14155551234",
  "channel": "sms"       // "sms" | "whatsapp" | "telegram" | "direct"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "otp_request_id": "otp_req_xyz789",
    "expires_at": "2026-12-03T10:40:00Z",
    "resend_after": "2026-12-03T10:35:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | INVALID_PHONE_NUMBER | Malformed or unsupported country code |
| 400 | CHANNEL_NOT_SUPPORTED | The selected channel cannot deliver OTP |
| 429 | RATE_LIMIT_EXCEEDED | Too many attempts in time window |

---

### 1.2 Verify OTP

Verify the OTP sent to the phone and authenticate the user. Creates or retrieves a Clerk session, then returns an access + refresh token pair for our API.

```
POST /auth/otp/verify
```

**Authentication:** None required  
**Rate Limit:** 10 attempts per 15 minutes per phone number

#### Request Body
```json
{
  "otp_request_id": "otp_req_xyz789",
  "otp_code": "123456",
  "device_info": {
    "platform": "android",
    "os_version": "14",
    "model": "Pixel 8",
    "push_token": "fcm_device_token_here"
  }
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGciOiJSUzI1NiIs...",
    "refresh_token": "dGhpcyBpcyBhIHJlZnJl...",
    "token_expiry": "2026-12-03T12:30:00Z",
    "user": {
      "id": "usr_clerk_mapped_id",
      "phone_number": "+14155551234",
      "display_name": null,
      "is_new_user": true,
      "profile_complete": false
    }
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | OTP_EXPIRED | OTP has passed its expiry time |
| 400 | INVALID_OTP_CODE | Wrong code entered |
| 400 | OTP_REQUEST_NOT_FOUND | No pending OTP request for this ID |
| 409 | ALREADY_VERIFIED | Phone already verified in another active session |

---

### 1.3 Resend OTP

Resend a new OTP to the same phone number. Invalidates the previous unverified OTP.

```
POST /auth/otp/resend
```

**Authentication:** None required  
**Rate Limit:** 5 requests per 15 minutes per phone number

#### Request Body
```json
{
  "otp_request_id": "otp_req_xyz789"
}
```

#### Response (200 OK)
Same as `/auth/otp/send`.

---

### 1.4 Refresh Token

Exchange a valid refresh token for a new access token.

```
POST /auth/token/refresh
```

**Authentication:** Requires valid refresh token (passed in header)  
**Rate Limit:** 30 requests per 5 minutes

#### Request Headers
```
Authorization: Bearer <refresh_token>
```

#### Request Body
```json
{
  "device_fingerprint": "dev_fp_hash"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGciOiJSUzI1NiIs...",
    "refresh_token": "dGhpcyBpcyBub3cgcmVuZX...",
    "token_expiry": "2026-12-03T14:30:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 401 | TOKEN_EXPIRED | Refresh token has expired |
| 401 | TOKEN_INVALID | Malformed or revoked token |

---

### 1.5 Logout

Invalidate the current session token(s). Also removes push notification token from the server.

```
POST /auth/logout
```

**Authentication:** Required (active access token)  
**Rate Limit:** Not rate-limited

#### Request Body
```json
{
  "all_devices": false   // true = revoke all sessions across devices
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {}
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 401 | UNAUTHORIZED | Missing or invalid token |

---

### 1.6 Check Session Status

Return the current authenticated user's info (for verifying token validity during WebSocket connections or page loads).

```
GET /auth/me
```

**Authentication:** Required (active access token)

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "usr_clerk_mapped_id",
      "clerk_user_id": "clerk_auth0...",
      "phone_number": "+14155551234",
      "display_name": "John Doe",
      "about": "Hey there! I am using Apichat.",
      "avatar_url": "https://cdn.apichat.app/avatars/usr_abc.jpg",
      "theme": "light",
      "last_seen": "2026-12-03T10:28:00Z",
      "is_online": true,
      "profile_complete": true
    }
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 401 | UNAUTHORIZED | Invalid or missing token |

---

### 1.7 Register Push Notification Token

Register or update the FCM/APNs push token for the device.

```
POST /auth/push-token
```

**Authentication:** Required

#### Request Body
```json
{
  "platform": "android",              // "android" | "ios" | "web"
  "push_token": "fcm_or_apns_token",
  "device_model": "Pixel 8",
  "os_version": "14"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "registered_at": "2026-12-03T10:30:00Z"
  }
}
```

---

## 2. User Profile APIs

### 2.1 Get Profile

Retrieve full profile information.

```
GET /users/@me
```

**Authentication:** Required

#### Query Parameters
None

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "usr_abc123",
      "phone_number": "+14155551234",
      "display_name": "John Doe",
      "username": "johndoe",
      "about": "Hey there! I am using Apichat.",
      "avatar_url": "https://cdn.apichat.app/avatars/usr_abc.jpg",
      "avatar_thumbnail_url": "https://cdn.apichat.app/avatars/thumbs/usr_abc.jpg",
      "theme": "light",                       // "light" | "dark" | "system"
      "language": "en",                        // ISO 639-1
      "last_seen": "2026-12-03T10:28:00Z",
      "last_seen_status": "online",            // "online" | "recently" | "last_week" | "offline"
      "date_of_birth": "1995-06-15",
      "profile_photo_updated_at": "2026-11-20T08:00:00Z",
      "created_at": "2026-01-10T12:00:00Z",
      "updated_at": "2026-12-02T18:30:00Z"
    },
    "privacy": {
      "last_seen": "everyone",                 // "everyone" | "contacts" | "nobody"
      "profile_photo": "everyone",
      "about": "everyone",
      "status": "everyone",                    // who can see their status updates
      "read_receipts": true,
      "typing_indicator": true
    },
    "blocked_users": ["usr_xyz789"],           // IDs of users this user has blocked
    "contact_count": 42                        // total unique people in contacts
  }
}
```

---

### 2.2 Update Profile

Update display name, about, etc.

```
PUT /users/@me
```

**Authentication:** Required  
**Rate Limit:** 10 requests per 5 minutes

#### Request Body
```json
{
  "display_name": "John D.",
  "about": "Busy"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "display_name": "John D.",
    "about": "Busy",
    "updated_at": "2026-12-03T10:35:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | DISPLAY_NAME_REQUIRED | Display name cannot be empty |
| 400 | DISPLAY_NAME_TOO_LONG | Max 64 characters |

---

### 2.3 Upload Avatar

Upload a new profile picture. Supports multipart form data with direct file upload (no presigned URL needed for avatars under 5 MB). For larger files, use the media upload flow (Section 6).

```
POST /users/@me/avatar
```

**Authentication:** Required  
**Rate Limit:** 5 uploads per hour per user  
**Max Size:** 5 MB  
**Accepted Formats:** JPEG, PNG, WebP

#### Request (multipart/form-data)
```
Content-Disposition: form-data; name="avatar"
Content-Type: image/jpeg

<binary_image_data>
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "avatar_url": "https://cdn.apichat.app/avatars/usr_abc_v2.jpg",
    "thumbnail_url": "https://cdn.apichat.app/avatars/thumbs/usr_abc_v2.jpg",
    "uploaded_at": "2026-12-03T10:36:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | FILE_TOO_LARGE | Exceeds 5 MB limit |
| 400 | INVALID_FORMAT | Unsupported image format |
| 400 | CORRUPT_FILE | Image failed validation |

---

### 2.4 Delete Avatar

Remove the current profile picture.

```
DELETE /users/@me/avatar
```

**Authentication:** Required

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "avatar_deleted": true,
    "deleted_at": "2026-12-03T10:37:00Z"
  }
}
```

---

### 2.5 Set Privacy Preferences

Update privacy-related settings.

```
PUT /users/@me/privacy
```

**Authentication:** Required  
**Rate Limit:** 20 requests per 5 minutes

#### Request Body
```json
{
  "last_seen": "everyone",
  "profile_photo": "everyone",
  "about": "everyone",
  "read_receipts": true,
  "typing_indicator": true,
  "call_invitations": "everyone"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "privacy": {
      "last_seen": "everyone",
      "profile_photo": "everyone",
      "about": "everyone",
      "read_receipts": true,
      "typing_indicator": true,
      "call_invitations": "everyone"
    },
    "updated_at": "2026-12-03T10:38:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | INVALID_FIELD | Unknown or malformed field |

---

### 2.6 Search Users

Find users by phone number or username. Used when starting a new conversation or adding someone to a group.

```
GET /users/search
```

**Authentication:** Required

#### Query Parameters
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `q` | string | Yes | Search query (phone number or username substring) |
| `limit` | integer | No | Max results, default 20, max 50 |

#### Example
```
GET /v1/users/search?q=%2B14155551234&limit=10
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": [
    {
      "id": "usr_def456",
      "phone_number": "+14155551234",
      "display_name": "Jane Smith",
      "username": "janesmith",
      "avatar_url": "https://cdn.apichat.app/avatars/usr_def.jpg",
      "is_registered": true     // false if phone is not on Apichat
    }
  ]
}
```

---

### 2.7 Block User

Block another user so they cannot contact you.

```
POST /users/{user_id}/block
```

**Authentication:** Required

#### Path Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| `user_id` | string | Target user ID to block |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "blocked": true,
    "blocked_at": "2026-12-03T10:40:00Z"
  }
}
```

---

### 2.8 Unblock User

Remove a block on another user.

```
DELETE /users/{user_id}/block
```

**Authentication:** Required

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "unblocked": true,
    "unblocked_at": "2026-12-03T10:41:00Z"
  }
}
```

---

## 3. Chat Management APIs

A "Chat" (Conversation) represents either a Direct Message (DM) between two users or a Group conversation.

### 3.1 List Conversations

Get all conversations for the current user, ordered by most recent activity.

```
GET /chats
```

**Authentication:** Required  
**Rate Limit:** 30 requests per 5 minutes (cached aggressively on client side after first fetch)

#### Query Parameters
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 20 | Page size |
| `cursor` | string | — | Opaque cursor token |
| `type` | string | all | `all` \| `dm` \| `group` |
| `unread_only` | boolean | false | Filter to only unread conversations |
| `archived` | boolean | false | Include archived chats |

#### Response (200 OK)
```json
{
  "success": true,
  "data": [
    {
      "id": "conv_grp789",
      "type": "group",
      "name": "Family Group",
      "avatar_url": "https://cdn.apichat.app/groups/grp789.jpg",
      "members_count": 5,
      "last_message": {
        "id": "msg_latest01",
        "body": "See you at dinner!",
        "mime_type": null,
        "sender": {
          "id": "usr_ghi012",
          "display_name": "Mom"
        },
        "created_at": "2026-12-03T10:28:00Z"
      },
      "unread_count": 3,
      "is_muted": false,
      "is_archived": false,
      "is_pinned": true,
      "last_activity_at": "2026-12-03T10:28:00Z",
      "typing_indicators": [
        {
          "user_id": "usr_ghi012",
          "display_name": "Mom",
          "started_at": "2026-12-03T10:29:00Z"
        }
      ],
      "last_seen_at": "2026-12-03T09:00:00Z"    // your last read in this chat
    },
    {
      "id": "conv_dm101",
      "type": "dm",
      "participant": {
        "id": "usr_jkl345",
        "display_name": "Alex Johnson",
        "avatar_url": "https://cdn.apichat.app/avatars/usr_jkl.jpg",
        "is_online": true,
        "last_seen": "2026-12-03T10:25:00Z"
      },
      "last_message": {
        "id": "msg_latest02",
        "body": "That sounds great 👍",
        "mime_type": null,
        "sender": {
          "id": "usr_jkl345",
          "display_name": "Alex Johnson"
        },
        "created_at": "2026-12-03T10:25:00Z"
      },
      "unread_count": 0,
      "is_muted": false,
      "is_archived": false,
      "is_pinned": false,
      "last_activity_at": "2026-12-03T10:25:00Z"
    }
  ],
  "pagination": {
    "limit": 20,
    "cursor": "eyJpZCI6MjB9",
    "hasMore": false
  }
}
```

---

### 3.2 Create DM Conversation

Start a new direct message conversation. Returns existing chat if one already exists.

```
POST /conversations
```

**Authentication:** Required

#### Request Body
```json
{
  "type": "dm",
  "participant_ids": ["usr_participant"]   // array of 1 target user (current user is implicit)
}
```

#### Response (200 OK) – New Conversation Created
```json
{
  "success": true,
  "data": {
    "id": "conv_dm_new01",
    "type": "dm",
    "participants": [
      { "id": "usr_current", "role": "owner" },
      { "id": "usr_participant", "role": "member" }
    ],
    "created_at": "2026-12-03T10:42:00Z"
  }
}
```

#### Response (200 OK) – Existing Conversation Returned
Same structure but from existing DB record.

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | NO_PARTICIPANTS | At least one participant required |
| 409 | CONVERSATION_EXISTS | A DM with these participants already exists |

---

### 3.3 Get Single Conversation

Fetch details and recent messages for a specific conversation.

```
GET /conversations/{conversation_id}
```

**Authentication:** Required

#### Query Parameters
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 50 | Messages to load (up to 200) |
| `before` | string | — | Paginate backwards from this message ID |
| `after` | string | — | Paginate forwards from this message ID |
| `focus_msg_id` | string | — | If provided, loads messages around this ID |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "conversation": {
      "id": "conv_grp789",
      "type": "group",
      "name": "Family Group",
      "description": "Weekly hangouts and plans",
      "avatar_url": "https://cdn.apichat.app/groups/grp789.jpg",
      "participants": [ ... ],
      "settings": {
        "allow_member_invite": true,
        "only_admins_can_edit": true,
        "messages_disappear": false,
        "disappearing_timer_seconds": 0
      },
      "created_at": "2026-06-01T09:00:00Z",
      "updated_at": "2026-12-03T10:28:00Z"
    },
    "messages": [ ... ],         // message objects (see Section 4)
    "has_more": false
  }
}
```

---

### 3.4 Search Messages Within Conversation

Search text messages within a specific conversation.

```
GET /conversations/{conversation_id}/search
```

**Authentication:** Required

#### Query Parameters
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `q` | string | Yes | Search text (URL-encoded) |
| `limit` | integer | No | Default 20, max 50 |
| `sender_id` | string | No | Narrow to a specific sender |
| `mime_type` | string | No | Filter by MIME type, e.g. `image/jpeg` |
| `before` | string | No | Paginate before this timestamp |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "total_matches": 12,
    "messages": [
      {
        "id": "msg_search01",
        "body": "Meeting at 3 PM tomorrow?",
        "conversation_id": "conv_dm101",
        "sender": { "id": "usr_jkl345", "display_name": "Alex Johnson" },
        "created_at": "2026-12-02T15:00:00Z"
      }
    ]
  }
}
```

---

### 3.5 Pin Conversation

Pin a conversation to the top of the chat list (shown in screenshot).

```
PUT /conversations/{conversation_id}/pin
```

**Authentication:** Required  
**Rate Limit:** 20 per minute

#### Request Body
```json
{
  "pinned": true
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "pinned": true,
    "pinned_at": "2026-12-03T10:43:00Z"
  }
}
```

---

### 3.6 Mute Conversation

Mute notifications for a conversation.

```
PUT /conversations/{conversation_id}/mute
```

**Authentication:** Required

#### Request Body
```json
{
  "muted": true,
  "duration_hours": 86400   // optional, 0 = unmute forever, omit for permanent mute
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "muted": true,
    "muted_until": "2026-12-04T10:44:00Z"   // null if permanent mute
  }
}
```

---

### 3.7 Archive Conversation

Archive a conversation (removes from chat list).

```
PUT /conversations/{conversation_id}/archive
```

**Authentication:** Required

#### Request Body
```json
{
  "archived": true
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "archived": true,
    "archived_at": "2026-12-03T10:45:00Z"
  }
}
```

---

## 4. Messaging APIs

Messages are sent and received over REST for initial delivery, with WebSocket used for real-time push of new messages, status changes, typing events, and reaction events.

### 4.1 Send Message

Create and send a new message in a conversation.

```
POST /conversations/{conversation_id}/messages
```

**Authentication:** Required  
**Rate Limit:** 30 messages per second (burst); 600 per minute sustained

#### Request Body
```json
{
  "body": "Hello, how are you?",       // text content, null for media-only
  "mime_type": null,                   // null for text; e.g. "image/jpeg" for media
  "media_url": null,                   // populated after upload callback (or omitted here)
  "reply_to_message_id": null,         // UUID of a message to reply to (thread)
  "edit_original": false               // true if sending edited version of existing msg
}
```

For text-only messages, just send `{ "body": "Hello" }`.

For media messages, follow the flow in Section 6 (get presigned URL → upload → then call this endpoint with the `media_url`).

#### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "id": "msg_abc123def456",
    "conversation_id": "conv_grp789",
    "body": "Hello, how are you?",
    "mime_type": null,
    "media_url": null,
    "media_metadata": null,
    "reply_to_message_id": null,
    "edited_at": null,
    "reactions": [],
    "status": "sent",                      // sent | delivering | delivered | read
    "sender": { "id": "usr_current", "display_name": "You" },
    "created_at": "2026-12-03T10:50:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | BODY_EMPTY | No body or media provided |
| 400 | BODY_TOO_LONG | Text exceeds 65,536 characters |
| 403 | NOT_A_PARTICIPANT | You are not in this conversation |
| 403 | GROUP_MUTED | You were removed from this group |

---

### 4.2 Send Media Message (Upload First via Presigned URL)

Step 1: Get the presigned upload URL.

```
POST /conversations/{conversation_id}/media/upload-url
```

**Authentication:** Required

#### Request Body
```json
{
  "file_name": "photo.jpg",
  "mime_type": "image/jpeg",
  "file_size_bytes": 245678
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "upload_url": "https://s3.ap-south-1.amazonaws.com/apichat-media-bucket/...?X-Amz-Signature=...",
    "presigned_expires_at": "2026-12-03T10:55:00Z",
    "media_key": "mk_xxxxxx",             // used later for callback verification
    "max_file_size_bytes": 16777216       // 16 MB
  }
}
```

Step 2: Client does a `PUT` to the returned `upload_url` with the raw binary file. Then calls Step 3.

Step 3: Confirm upload and create the message.

```
POST /conversations/{conversation_id}/media/upload-confirm
```

**Authentication:** Required

#### Request Body
```json
{
  "media_key": "mk_xxxxxx",
  "mime_type": "image/jpeg",
  "file_size_bytes": 245678,
  "caption": "Look at this sunset!"       // optional text caption
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "id": "msg_media001",
    "conversation_id": "conv_dm101",
    "body": "Look at this sunset!",
    "mime_type": "image/jpeg",
    "media_url": "https://cdn.apichat.app/media/img_xyz.jpg",
    "thumbnail_url": "https://cdn.apichat.app/media/thumbs/img_xyz.jpg",
    "media_metadata": {
      "width": 3024,
      "height": 4032,
      "duration_ms": null,
      "audio_duration_ms": null
    },
    "reply_to_message_id": null,
    "edited_at": null,
    "reactions": [],
    "status": "sent",
    "sender": { "id": "usr_current" },
    "created_at": "2026-12-03T10:52:00Z"
  }
}
```

---

### 4.3 Edit Message

Edit an earlier sent text message.

```
PUT /messages/{message_id}
```

**Authentication:** Required (must be the original sender)  
**Rate Limit:** 10 edits per minute per message

#### Request Body
```json
{
  "body": "Hello, how are you doing?"    // full corrected text
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "id": "msg_abc123def456",
    "body": "Hello, how are you doing?",
    "mime_type": null,
    "edited_at": "2026-12-03T11:00:00Z",
    "version": 2
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 403 | NOT_YOUR_MESSAGE | You didn't send this message |
| 403 | MESSAGE_EDIT_WINDOW_EXPIRED | Edits allowed only within 15 minutes of sending |

---

### 4.4 Delete Message

Delete a message (globally or just for yourself).

```
DELETE /messages/{message_id}
```

**Authentication:** Required

#### Query Parameters
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `delete_for_everyone` | boolean | false | True = remove for all participants |

#### Request Body
```json
{
  "delete_for_everyone": true
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "id": "msg_abc123def456",
    "deleted": true,
    "deleted_at": "2026-12-03T11:05:00Z"
  }
}
```

---

### 4.5 React to Message

Add or update a reaction emoji on a message.

```
POST /messages/{message_id}/reactions
```

**Authentication:** Required  
**Rate Limit:** 60 reactions per minute

#### Request Body
```json
{
  "emoji": "👍"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "emoji": "👍",
    "reactions": [
      {
        "emoji": "👍",
        "count": 3,
        "users": [
          { "id": "usr_current", "display_name": "You" },
          { "id": "usr_other", "display_name": "Sarah" }
        ]
      }
    ]
  }
}
```

---

### 4.6 Remove Reaction

Remove a specific reaction from a message.

```
DELETE /messages/{message_id}/reactions
```

**Authentication:** Required

#### Query Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| `emoji` | string | The emoji to remove |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {}
}
```

---

### 4.7 Mark All Messages as Read

Mark every message in all conversations as read.

```
POST /messages/read-all
```

**Authentication:** Required

#### Request Body
```json
{}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "marked_read_at": "2026-12-03T11:10:00Z"
  }
}
```

---

## 5. Group Management APIs

### 5.1 Create Group

Create a new group conversation.

```
POST /conversations
```

**Authentication:** Required  
**Rate Limit:** 5 groups per hour per user

#### Request Body
```json
{
  "type": "group",
  "name": "Dev Team",
  "description": "Engineering team discussion",
  "participant_ids": ["usr_personA", "usr_personB", "usr_personC"],
  "avatar": {
    "file_name": "group-logo.png",
    "mime_type": "image/png",
    "file_size_bytes": 45000
  }    // optional; get presigned URL via media upload flow first
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "id": "conv_grp_new01",
    "type": "group",
    "name": "Dev Team",
    "description": "Engineering team discussion",
    "avatar_url": "https://cdn.apichat.app/groups/grp_new01.jpg",
    "admin_ids": ["usr_current"],
    "participants": [
      { "id": "usr_current", "role": "admin" },
      { "id": "usr_personA", "role": "member" },
      { "id": "usr_personB", "role": "member" },
      { "id": "usr_personC", "role": "member" }
    ],
    "created_at": "2026-12-03T11:15:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | NAME_REQUIRED | Group name is mandatory |
| 400 | TOO_MANY_MEMBERS | Cannot exceed member limit |

---

### 5.2 Add Members to Group

Add one or more users to an existing group.

```
POST /conversations/{conversation_id}/members
```

**Authentication:** Required (must be admin)  
**Rate Limit:** 20 additions per minute

#### Request Body
```json
{
  "user_ids": ["usr_add1", "usr_add2"]
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "added": [
      { "id": "usr_add1", "display_name": "Alice" },
      { "id": "usr_add2", "display_name": "Bob" }
    ],
    "group_id": "conv_grp_new01",
    "added_at": "2026-12-03T11:20:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 403 | NOT_ADMIN | Only group admins can add members |
| 400 | MEMBER_LIMIT_REACHED | Group is at maximum capacity (256 members) |

---

### 5.3 Remove Member from Group

Remove a user from the group (or kick yourself).

```
DELETE /conversations/{conversation_id}/members/{user_id}
```

**Authentication:** Required (must be admin, or removing self)

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "removed_user_id": "usr_remove1",
    "group_id": "conv_grp_new01",
    "removed_at": "2026-12-03T11:25:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 403 | NOT_ADMIN | Only admins can remove other members |

---

### 5.4 Promote / Demote Admin

Change a member's role within the group.

```
PUT /conversations/{conversation_id}/members/{user_id}/role
```

**Authentication:** Required (must be admin)

#### Request Body
```json
{
  "role": "admin"      // "admin" | "member"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "user_id": "usr_promoted",
    "role": "admin",
    "updated_at": "2026-12-03T11:30:00Z"
  }
}
```

---

### 5.5 Update Group Settings

Change group name, description, avatar, or policies.

```
PUT /conversations/{conversation_id}
```

**Authentication:** Required (must be admin for restricted fields)

#### Request Body
```json
{
  "name": "Updated Group Name",
  "description": "New description text",
  "settings": {
    "allow_member_invite": false,
    "only_admins_can_edit": true
  }
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "id": "conv_grp_new01",
    "name": "Updated Group Name",
    "description": "New description text",
    "settings": {
      "allow_member_invite": false,
      "only_admins_can_edit": true
    },
    "updated_at": "2026-12-03T11:35:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 400 | NAME_REQUIRED | Group name cannot be blank |

---

### 5.6 Change Group Avatar

Upload a new group picture.

```
POST /conversations/{conversation_id}/avatar
```

**Authentication:** Required (admin, unless `allow_member_invite` permits members)

#### Request (multipart/form-data)
```
Content-Disposition: form-data; name="avatar"
Content-Type: image/jpeg

<binary_image_data>
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "avatar_url": "https://cdn.apichat.app/groups/grp_new01_v2.jpg",
    "thumbnail_url": "https://cdn.apichat.app/groups/thumbs/grp_new01_v2.jpg",
    "updated_at": "2026-12-03T11:36:00Z"
  }
}
```

---

### 5.7 Leave Group

A non-admin member leaves the group.

```
POST /conversations/{conversation_id}/leave
```

**Authentication:** Required

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "left": true,
    "left_at": "2026-12-03T11:40:00Z"
  }
}
```

---

### 5.8 Invite Link (Join via Link)

Generate or retrieve an invite link for a group.

```
GET /conversations/{conversation_id}/invite-link
```

**Authentication:** Required (admin or member if allowed)

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "link": "https://apichat.app/join/grp789_abc123",
    "link_code": "grp789_abc123",
    "expires_at": null          // null = never expires
  }
}
```

---

### 5.9 Regenerate Invite Link

Revoke the old link and generate a new one.

```
POST /conversations/{conversation_id}/invite-link/regenerate
```

**Authentication:** Required (admin)

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "link": "https://apichat.app/join/grp789_def456",
    "link_code": "grp789_def456",
    "previous_link_invalidated_at": "2026-12-03T11:45:00Z"
  }
}
```

---

### 5.10 Join via Invite Link

Authenticate user, then join using the invite link code.

```
POST /conversations/join
```

**Authentication:** Required

#### Request Body
```json
{
  "link_code": "grp789_def456"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "joined_conversation_id": "conv_grp789",
    "joined_at": "2026-12-03T11:46:00Z"
  }
}
```

---

### 5.11 List Group Members

Get paginated list of all members in a group.

```
GET /conversations/{conversation_id}/members
```

**Authentication:** Required

#### Query Parameters
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 50 | Page size |
| `cursor` | string | — | Cursor for pagination |

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "members": [
      {
        "id": "usr_current",
        "display_name": "You",
        "avatar_url": "https://cdn.apichat.app/avatars/usr_cur.jpg",
        "role": "admin",
        "joined_at": "2026-06-01T09:00:00Z"
      },
      {
        "id": "usr_member1",
        "display_name": "Alice",
        "avatar_url": "https://cdn.apichat.app/avatars/usr_a1.jpg",
        "role": "member",
        "joined_at": "2026-06-01T09:00:00Z"
      }
    ],
    "pagination": {
      "limit": 50,
      "cursor": "eyJpZCI6NTB9",
      "hasMore": false
    }
  }
}
```

---

## 6. Media Upload APIs

Media files (images, videos, documents, audio/voice notes) are uploaded to cloud storage (S3-compatible) via presigned URLs for security and scalability.

### 6.1 Get Presigned Upload URL

Request a temporary signed URL for uploading a file.

```
POST /media/upload-url
```

**Authentication:** Required  
**Rate Limit:** 10 URL requests per minute

#### Request Body
```json
{
  "file_name": "voice-note.ogg",
  "mime_type": "audio/ogg",
  "file_size_bytes": 85000,
  "conversation_id": "conv_dm101",
  "media_category": "voice_note"   // "image" | "video" | "audio" | "document" | "sticker" | "avatar"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "upload_url": "https://s3.ap-south-1.amazonaws.com/apichat-media-bucket/...?sig=...",
    "presigned_expires_at": "2026-12-03T12:00:00Z",
    "media_key": "mk_voice001",
    "max_file_size_bytes": 16777216
  }
}
```

---

### 6.2 Upload Callback

After the client PUTs the file to the presigned URL, it signals the server to process it. The server also receives a webhook from the CDN/storage service automatically.

```
POST /media/upload-complete
```

**Authentication:** Required

#### Request Body
```json
{
  "media_key": "mk_voice001",
  "conversation_id": "conv_dm101",
  "file_size_bytes": 85000
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "media_key": "mk_voice001",
    "cdn_url": "https://cdn.apichat.app/media/audio_vn001.ogg",
    "thumbnail_url": null,
    "processing_status": "completed",
    "metadata": {
      "duration_ms": 5400,
      "sample_rate": 48000,
      "channels": 1
    }
  }
}
```

---

### 6.3 Download Original Media

Retrieve the original uploaded file.

```
GET /media/{media_key}/original
```

**Authentication:** Required (only for members of the associated conversation)

#### Query Parameters
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `download` | boolean | false | If true, sets Content-Disposition: attachment |

#### Response (200 OK)
Binary file stream with appropriate `Content-Type` header.

---

### 6.4 Download Thumbnail

Retrieve a thumbnail representation of an image or video.

```
GET /media/{media_key}/thumbnail
```

**Authentication:** Required

#### Query Parameters
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `width` | integer | 400 | Thumbnail width in pixels |
| `quality` | integer | 80 | JPEG/WebP quality 1-100 |

#### Response (200 OK)
Image file stream (`image/jpeg` or `image/webp`).

---

### 6.5 Delete Media File

Permanently remove a media file from storage (by message owner or admin).

```
DELETE /media/{media_key}
```

**Authentication:** Required

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "media_key": "mk_img001",
    "deleted": true,
    "deleted_at": "2026-12-03T12:05:00Z"
  }
}
```

#### Error Responses
| Status | Code | Description |
|--------|------|-------------|
| 403 | NOT_OWNED | Only message sender or conversation admin can delete |

---

### 6.6 Media Processing Webhook (Server-to-Server)

The S3 bucket triggers this internal webhook when a file finishes uploading, so the server can scan for malware, generate thumbnails, transcode videos, extract metadata.

```
POST /media/webhook/upload
```

**Authentication:** HMAC-SHA256 signature in headers (server-to-server mutual auth)

#### Request Body
```json
{
  "event": "object.created",
  "media_key": "mk_img002",
  "bucket": "apichat-media-bucket",
  "key": "conv_dm101/mk_img002/photo.jpg",
  "size_bytes": 520000,
  "content_type": "image/jpeg"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "accepted": true,
    "webhook_id": "wh_abc789"
  }
}
```

---

## 7. Notification APIs

### 7.1 Get Notification Preferences

Read the current push notification preferences.

```
GET /users/@me/notifications
```

**Authentication:** Required

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "push_enabled": true,
    "sound": "default",
    "vibrate": true,
    "message_previews": true,
    "silent_conversation_ids": ["conv_grp_muted01"],
    "notification_types": {
      "mentions": true,
      "reactions": true,
      "group_additions": true,
      "call_missed": true,
      "system_alerts": true
    }
  }
}
```

---

### 7.2 Update Notification Preferences

Change push notification settings.

```
PUT /users/@me/notifications
```

**Authentication:** Required  
**Rate Limit:** 20 requests per 5 minutes

#### Request Body
```json
{
  "push_enabled": true,
  "sound": "waveform",
  "vibrate": true,
  "message_previews": false,
  "silent_conversation_ids": ["conv_grp_muted01"],
  "notification_types": {
    "mentions": true,
    "reactions": false,
    "group_additions": true
  }
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "push_enabled": true,
    "sound": "waveform",
    "vibrate": true,
    "message_previews": false,
    "silent_conversation_ids": ["conv_grp_muted01"],
    "updated_at": "2026-12-03T12:10:00Z"
  }
}
```

---

### 7.3 Mute Conversation Notifications

Set a single conversation to silent mode without muting the conversation itself.

```
POST /conversations/{conversation_id}/notifications/mute
```

**Authentication:** Required

#### Request Body
```json
{
  "muted": true,
  "duration_minutes": 60      // optional; omit for permanent silence
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "muted": true,
    "muted_until": "2026-12-03T13:10:00Z"   // null = permanent
  }
}
```

---

### 7.4 Unmute Conversation Notifications

Resume normal notifications for a muted conversation.

```
DELETE /conversations/{conversation_id}/notifications/mute
```

**Authentication:** Required

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "muted": false,
    "unmuted_at": "2026-12-03T12:15:00Z"
  }
}
```

---

## Appendix A: Message Object Schema

Every message returned by the API conforms to this shape:

```json
{
  "id": "msg_uuid_v4",
  "conversation_id": "conv_uuid_v4",
  "body": "Text content of the message.",
  "mime_type": null,
  "media_url": null,
  "thumbnail_url": null,
  "media_metadata": null,
  "reply_to_message_id": "msg_parent_uuid",
  "parent_message": {                // inline expanded parent when reply_to is set
    "id": "msg_parent_uuid",
    "body": "Parent message text",
    "sender": { "id": "usr_sender", "display_name": "Sender Name" }
  },
  "edited_at": null,
  "reactions": [
    { "emoji": "👍", "count": 2, "users": [{"id":"usr_x","display_name":"X"}] }
  ],
  "status": "read",
  "sender": {
    "id": "usr_sender",
    "display_name": "Sender Name",
    "avatar_url": "https://..."
  },
  "created_at": "2026-12-03T10:50:00Z"
}
```

**Message Type Discriminator (`body` + `mime_type` combo):**

| `body` | `mime_type` | Interpretation |
|--------|-------------|----------------|
| Non-empty | `null` | Plain text message |
| Empty/null | `"image/jpeg"` | Photo |
| Empty/null | `"video/mp4"` | Video |
| Empty/null | `"audio/ogg"` | Voice note |
| Empty/null | `"application/pdf"` | Document |
| Non-empty | Any | Text with media attachment |

---

## Appendix B: Real-time Event Model (WebSocket)

While the REST API covers everything above, the following events are pushed via WebSocket for real-time experience (as seen in the reference screenshots with typing indicators, online status, and instant message arrival):

| Event | Payload | Direction |
|-------|---------|-----------|
| `message.new` | Full message object | Server → Client |
| `message.status` | `{ message_id, status: "delivered"/"read" }` | Server → Client |
| `message.deleted` | `{ message_id, conversation_id }` | Server → Client |
| `message.edited` | Full updated message object | Server → Client |
| `reaction.added` | `{ message_id, emoji }` | Server → Client |
| `reaction.removed` | `{ message_id, emoji, user_id }` | Server → Client |
| `typing.start` | `{ user_id, conversation_id }` | Client → Server |
| `typing.stop` | `{ user_id, conversation_id }` | Client → Server |
| `presence.change` | `{ user_id, status: "online"/"away"/"offline" }` | Server → Client |
| `conversation.updated` | `{ conversation_id, field_changed }` | Server → Client |
| `member.joined` | `{ conversation_id, user_id }` | Server → Client |
| `member.left` | `{ conversation_id, user_id }` | Server → Client |

---

## Appendix C: Database ERD Summary

Key tables implied by this API spec:

| Table | Primary Key | Key Columns |
|-------|-------------|-------------|
| `users` | `id` (UUID) | `clerk_user_id`, `phone_number`, `display_name`, `about`, `avatar_url`, `theme`, `language`, `last_seen`, `created_at` |
| `otp_requests` | `id` (UUID) | `phone_number`, `otp_hash`, `expires_at`, `channel`, `attempts` |
| `conversations` | `id` (UUID) | `type`, `name`, `description`, `avatar_url`, `created_by` |
| `conversation_members` | composite `(conversation_id, user_id)` | `user_id`, `role` (admin/member), `joined_at`, `left_at` |
| `messages` | `id` (UUID) | `conversation_id`, `sender_id`, `body`, `mime_type`, `media_key`, `reply_to_message_id`, `edited_at`, `version`, `created_at` |
| `message_reactions` | composite `(message_id, user_id, emoji)` | `message_id`, `user_id`, `emoji`, `created_at` |
| `media_files` | `media_key` | `cdn_url`, `thumbnail_url`, `mime_type`, `file_size`, `metadata_json`, `processing_status` |
| `conversations_settings` | `conversation_id` | `allow_member_invite`, `only_admins_can_edit`, `disappearing_timer_seconds` |
| `user_notifications_prefs` | `user_id` | `push_enabled`, `sound`, `vibrate`, `message_previews`, `mute_map JSONB` |
| `user_privacy_prefs` | `user_id` | `last_seen`, `profile_photo`, `about`, `read_receipts`, `typing_indicator` |
| `user_blocks` | composite `(blocker_id, blocked_id)` | `blocked_at` |
| `group_invite_links` | `link_code` (string) | `conversation_id`, `expires_at`, `invites_used`, `max_uses` |
| `sessions` | `id` | `user_id`, `device_fingerprint`, `expires_at` |
| `push_tokens` | composite `(user_id, device_id)` | `platform`, `push_token`, `device_model`, `os_version` |

---

## Appendix D: Security Notes

1. **JWT tokens**: Access tokens expire every 15 minutes; refresh tokens expire every 30 days. Both are short-lived to minimize exposure.
2. **TLS 1.2+**: Mandatory for all endpoints. Certificate pinning recommended for mobile clients.
3. **Phone number privacy**: Phone numbers are exposed only to the logged-in user themselves; other users see only display names.
4. **File upload validation**: All uploaded files pass virus scanning before becoming publicly accessible. Files exceeding platform-specific size limits are rejected at the presigned URL stage.
5. **CORS**: Strict origin allowlist. Only registered web origins and the native Android/iOS bundle identifiers are whitelisted.
6. **Input sanitization**: All message bodies are stripped of executable content (script tags, SVG with scripts). Rendered client-side with markdown-lite parser.
7. **Disappearing messages**: When enabled, a background job purges messages and associated media after the configured timer elapses. Deletion is soft-delete + garbage collection to avoid races.
