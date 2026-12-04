# APICHAT Backend Architecture Analysis

Based on the six reference screens, here is the complete backend system required.

---

## 1. Database Schema (PostgreSQL Recommended)

### Users Table
```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_id VARCHAR(255) UNIQUE NOT NULL,
  phone_number VARCHAR(50) UNIQUE,
  display_name VARCHAR(100),
  email VARCHAR(255) UNIQUE,
  avatar_url TEXT,
  status 'online' | 'offline' | 'away',
  last_seen TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### Chats Table
```sql
CREATE TABLE chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type 'direct' | 'group' NOT NULL,
  name VARCHAR(255), -- for groups
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### Messages Table
```sql
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id UUID REFERENCES chats(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES users(id),
  content TEXT,
  message_type 'text' | 'image' | 'file' | 'audio' NOT NULL DEFAULT 'text',
  reply_to_id UUID REFERENCES messages(id),
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  delivered_at TIMESTAMP WITH TIME ZONE,
  read_at TIMESTAMP WITH TIME ZONE
);
```

### Chat Participants Table
```sql
CREATE TABLE chat_participants (
  chat_id UUID REFERENCES chats(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  role 'admin' | 'member' DEFAULT 'member',
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (chat_id, user_id)
);
```

### Unread Counts Table (for performance)
```sql
CREATE TABLE user_unread_counts (
  user_id UUID REFERENCES users(id),
  chat_id UUID REFERENCES chats(id),
  unread_count INTEGER DEFAULT 0,
  last_read_message_id UUID REFERENCES messages(id),
  PRIMARY KEY (user_id, chat_id)
);
```

---

## 2. API Endpoints (REST + WebSockets)

### Authentication (Clerk SDK)
```
POST   /api/auth/login         # Phone number login flow
POST   /api/auth/signup        # Phone number signup with verification code
POST   /api/auth/verify-code   # OTP verification
```

### Profile Management
```
GET    /api/profile            # Get current user profile
PUT    /api/profile            # Update name/email/phone
POST   /api/profile/avatar     # Upload avatar image
DELETE /api/profile/avatar     # Remove avatar
```

### Chat List
```
GET    /api/chats              # List all chats with latest message preview
GET    /api/chats/search?q=    # Search chats by name
GET    /api/chats/:id          # Get chat details with participants
```

### Messaging (Real-time via WebSocket)
```
WebSocket: wss://api.apichat.com/ws?token=<jwt>

Events:
- message:new         # New message in active chat
- message:sent        # Confirmation message was delivered
- message:delivered   # Message delivered to recipient
- message:read        # Message read receipt
- typing:start        # User started typing indicator
- typing:stop         # User stopped typing
- presence:update     # Online/offline status changed
```

### REST Fallback for History
```
GET    /api/chats/:id/messages?page=1&limit=50    # Paginated message history
POST   /api/chats/:id/messages                    # Send message (fallback if WS fails)
POST   /api/chats/:id/messages/:msgId/reply       # Reply to specific message
DELETE /api/chats/:id/messages/:msgId             # Delete message (if allowed)
```

### Group Management
```
POST   /api/chats/group                     # Create new group
POST   /api/chats/:id/members               # Add members to group
DELETE /api/chats/:id/members/:userId       # Remove member
PUT    /api/chats/:id                       # Update group name/picture
```

### Settings & Preferences
```
GET    /api/settings/theme                   # Get theme preference
PUT    /api/settings/theme                   # Set light/dark/auto
GET    /api/settings/notifications           # Get notification preferences
PUT    /api/settings/notifications           # Update notification settings
GET    /api/storage                          # Check storage usage
```

---

## 3. WebSocket Connection Flow

```typescript
// Client connects with JWT token
const ws = new WebSocket('wss://api.apichat.com/ws?token=' + jwt);

ws.onopen = () => {
  // Join all active chats
  chats.forEach(chatId => {
    ws.send(JSON.stringify({
      type: 'subscribe',
      chatId
    }));
  });
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  
  switch(data.type) {
    case 'message:new':
      // Add to chat view
      break;
    case 'typing:start':
      showTypingIndicator(data.userId);
      break;
    case 'typing:stop':
      hideTypingIndicator(data.userId);
      break;
    case 'presence:update':
      updateOnlineStatus(data.userId, data.status);
      break;
  }
};
```

---

## 4. File Storage Architecture

### Avatar/Images Storage (S3/CloudFlare R2)
```
Bucket: apichat-media
Path structure:
├── avatars/
│   ├── {userId}/
│   │   └── thumbnail.jpg  (256x256)
│   │   └── original.jpg   (original)
├── messages/
│   ├── {chatId}/
│   │   ├── {messageId}_thumb.jpg
│   │   └── {messageId}_full.jpg
└── groups/
    ├── {chatId}.jpg
```

### Upload Flow
```
1. Client requests presigned URL: POST /api/upload/prepare
2. Server returns S3 pre-signed URL (expires 60s)
3. Client uploads directly to S3
4. Server confirms and updates DB record
```

---

## 5. Message Delivery System

```mermaid
graph LR
  A[User sends message] --> B[Server receives via WS]
  B --> C[Save to DB: messages table]
  C --> D[Update chat.updated_at]
  D --> E[Notify other participants via WS]
  E --> F[If participant offline: queue notification]
  F --> G[Push notification via FCM/APNS]
  H[Recipient opens message] --> I[Send read receipt via WS]
  I --> J[Update message.read_at in DB]
  J --> K[Broadcast read status to chat]
```

---

## 6. Notification System

### Real-time Push Notifications
```
Platform: Firebase Cloud Messaging (FCM) for Android
iOS: Apple Push Notification Service (APNs)

Flow:
1. Client registers device token on login
2. Store token: devices(device_token, platform, user_id)
3. When message arrives: check if recipient online
4. If offline → send push notification with message preview
5. On tap → open specific chat thread
```

---

## 7. Tech Stack Recommendation

| Component | Technology | Reason |
|-----------|------------|--------|
| **API Server** | Node.js + Express/NestJS | Type-safe, shared TS codebase, good WebSocket support |
| **Database** | PostgreSQL | Relational integrity for chats/messages, JSONB for metadata |
| **WebSocket Engine** | Socket.IO or raw WS | Room-based subscriptions per chat |
| **Cache/Redis** | Redis Pub/Sub | Real-time broadcasting, presence tracking, rate limiting |
| **File Storage** | S3-compatible (Cloudflare R2) | Cheap, fast CDN delivery |
| **Queue Workers** | BullMQ (Redis-backed) | Handle async tasks: notifications, media processing |
| **Search** | PostgreSQL Full Text Search | Simple, effective for chat/content search |
| **CDN** | CloudFlare | Global edge caching, WAF protection |

---

## 8. Security Considerations

1. **All APIs behind Clerk auth middleware** - no unauthenticated access
2. **Message encryption** - encrypt `messages.content` at rest (AES-256)
3. **Rate limiting** - max 100 messages/minute per user
4. **Media scanning** - virus scan all uploaded images/files
5. **Session management** - rotate tokens, revoke old sessions on password change

---

## 9. Frontend ↔ Backend Mapping

| Screen | API/WebSocket Calls Required |
|--------|------------------------------|
| **Auth Login/Signup** | Clerk SDK + phone verification endpoint |
| **Chat List** | `GET /api/chats` (fetch), WS subscription (`subscribe`, `message:new`, `typing:*`, `presence:*`) |
| **Chat Thread** | `GET /api/chats/:id/messages` (history), WS send/receive, read receipts |
| **Settings** | `GET/PUT /api/settings/*` |
| **Edit Profile** | `PUT /api/profile`, `POST /api/profile/avatar` |
| **New Group** | `POST /api/chats/group`, `POST /api/chats/:id/members` |

---

## 10. Implementation Priority

1. **Phase 1 — Core**: Auth (Clerk), WebSocket engine, Messages CRUD, Basic chat list
2. **Phase 2 — Features**: Groups, Read receipts, Typing indicators, Media upload
3. **Phase 3 — Polish**: Notifications, Search, Presence/online status, Theming sync
4. **Phase 4 — Scale**: Pagination optimization, Message archival, Rate limiting, Monitoring
