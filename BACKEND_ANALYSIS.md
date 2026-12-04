# APICHAT Backend Architecture Analysis

## 1. Auth Flow
- **Screen:** Login/Signup toggle with phone input
- **Implementation:** Clerk auth with phone number + OTP verification
- **Endpoint:** `POST /api/auth/phone` → sends OTP → verify with `POST /api/auth/verify`

## 2. User Profile
- **Fields:** Name, email, phone number
- **Avatar:** Upload (camera/gallery icon visible in screenshot)
- **Storage:** Cloudinary or S3 for avatar images
- **API:** 
  ```
  GET    /api/users/me              # Get profile
  PUT    /api/users/me              # Update profile
  POST   /api/users/avatar          # Upload avatar
  DELETE /api/users/avatar          # Remove avatar
  ```

## 3. Chat List (Main Screen)
- Shows: Avatar/name, last message preview, timestamp, unread count (badge)
- **Data Model:**
  ```sql
  chats: {
    id: string,
    type: 'dm' | 'group',
    name?: string,       // for groups only
    participants: ['user_id', ...],
    last_message?: Message,
    updated_at: timestamp,
    created_at: timestamp
  }
  
  users: {
    id: string,
    name: string,
    avatar_url?: string,
    phone: string,
    is_online: boolean,
    last_seen: timestamp
  }
  ```

## 4. Chat Detail (Message Thread)
- Message bubbles with: text, timestamp
- Bottom bar: emoji/sticker picker, attachment, send button
- Top right: search icon, menu icon
- **Messages table:**
  ```sql
  messages: {
    id: string,
    chat_id: uuid,
    sender_id: string,
    content: string,
    type: 'text' | 'image' | 'file',
    reply_to?: string,
    sent_at: timestamp,
    read_at?: timestamp,
    status: 'sent' | 'delivered' | 'read'
  }
  ```

## 5. Database Schema (PostgreSQL recommended)

```sql
-- Core tables
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_id VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(50),
  avatar_url TEXT,
  is_online BOOLEAN DEFAULT FALSE,
  last_seen TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(20) NOT NULL CHECK (type IN ('dm', 'group')),
  name VARCHAR(255), -- only for groups
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE chat_participants (
  chat_id UUID REFERENCES chats(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(50) DEFAULT 'member',
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id UUID REFERENCES chats(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES users(id),
  content TEXT,
  message_type VARCHAR(50) DEFAULT 'text',
  reply_to_id UUID REFERENCES messages(id),
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  read_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_messages_chat ON messages(chat_id);
CREATE INDEX idx_messages_sender ON messages(sender_id);
```

## 6. API Endpoints (RESTful)

### Users
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users/me` | Get current user |
| PUT | `/api/users/me` | Update profile |
| POST | `/api/users/avatar` | Upload avatar |

### Chats
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/chats` | List all chats |
| POST | `/api/chats` | Create new chat |
| POST | `/api/chats/group` | Create group |
| GET | `/api/chats/:id` | Get chat details |
| POST | `/api/chats/:id/messages` | Send message |

### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/chats/:id/messages` | Get messages (paginated) |
| GET | `/api/messages/search?q=` | Search across chats |

## 7. WebSocket Events (for real-time)

```typescript
interface WebSocketEvents {
  // Client → Server
  'message:send': { chatId: string; content: string };
  'message:read': { messageId: string; chatId: string };
  'presence:update': { online: boolean };
  'typing:start': { chatId: string };
  'typing:end': { chatId: string };
  
  // Server → Client
  'message:new': { message: Message };
  'message:sent': { messageId: string; chatId: string };
  'message:read': { messageId: string; chatId: string };
  'user:online': { userId: string };
  'user:offline': { userId: string };
  'typing:indicator': { chatId: string; userId: string };
}
```

## 8. Technology Stack Recommendation

| Component | Technology | Reason |
|-----------|------------|--------|
| **Backend** | Node.js + Express/NestJS | Fast, scalable, good with WebSockets |
| **Database** | PostgreSQL | Relational data, complex queries |
| **Real-time** | Socket.IO | Room-based subscriptions |
| **Cache** | Redis | Presence tracking, message queue |
| **File Storage** | Cloudflare R2 | Cheap CDN, fast delivery |
| **Queue** | BullMQ | Handle async tasks |
| **Search** | PostgreSQL full-text | Simple & effective |

## 9. File Upload Flow

```
Client → Presigned URL request → S3/R2 → Upload image → Callback DB update
```

Endpoints:
- `POST /api/upload/presign` → returns S3 presigned URL
- `POST /api/callback/upload-complete` → marks file as stored

## 10. Push Notifications (FCM/APNs)

When user is offline or not actively viewing chat:
1. Server checks `is_online` flag
2. If offline → send push notification
3. Payload: `{ chatName, messagePreview, badgeCount }`
