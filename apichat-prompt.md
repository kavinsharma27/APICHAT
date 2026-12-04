# APICHAT Android Application — Master Specification Document

> **Version:** 1.0.0 | **Date:** 2026-12-03  
> **Platform:** Android (API 29+ / Android 10+)  
> **Document Type:** Single source of truth — architecture, design, data flow, implementation  
> **Audience:** Any developer who reads this can start building immediately  

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Technology Stack](#3-technology-stack)
4. [UI/UX Specifications](#4-uiux-specifications)
5. [Component Library](#5-component-library)
6. [Screen Specifications](#6-screen-specifications)
7. [Data Layer](#7-data-layer)
8. [Real-Time Messaging](#8-real-time-messaging)
9. [Authentication Flow](#9-authentication-flow)
10. [Error Handling & UX](#10-error-handling--ux)
11. [Testing Strategy](#11-testing-strategy)
12. [Build Configuration](#12-build-configuration)
13. [Development Setup](#13-development-setup)
14. [Code Examples](#14-code-examples)

---

## 1. Executive Summary

### 1.1 What is APICHAT?

APICHAT is a real-time Android-first messaging application featuring instant text communication, group conversations, voice/video calling, media sharing (images, documents, voice notes), and online presence tracking. The app provides WhatsApp-quality UX with enterprise-grade security through Clerk-powered phone OTP authentication.

### 1.2 Target Platform

- **Minimum SDK:** API 29 (Android 10.0)
- **Target SDK:** API 36 (Android 15)
- **Language:** Kotlin 100%
- **Theme support:** Dark mode by default (matches reference screenshots); light mode extensible
- **Devices:** All modern phones, tablets; foldables handled via adaptive layouts

### 1.3 Backend Integration

The Android client communicates with a NestJS/Socket.IO backend at `https://api.apichat.app/v1` for REST APIs and `wss://api.apichat.app/ws` for real-time WebSocket messaging. Authentication is managed through Clerk's JWT tokens, with file uploads routed through presigned Cloudflare R2 URLs. Refer to `DB_SCHEMA.md`, `API_ENDPOINTS.md`, `WEBSOCKET_ARCH.md`, `STORAGE_MEDIA.md`, `SECURITY_ARCH.md`, and `TECH_STACK.md` in `D:\PROJECTS\APICHAT\` for full backend details.

### 1.4 Tech Stack Rationale

| Concern | Choice | Why |
|---------|--------|-----|
| UI Framework | Jetpack Compose | Declarative, less boilerplate than XML; Material 3 native support; state-driven rendering matches real-time updates |
| Async Model | Coroutines + Flow | Native Kotlin async; structured concurrency prevents leaky threads; Flow handles streams of messages elegantly |
| Dependency Injection | Hilt (Dagger 2) | Compile-time safety; integrates cleanly with ViewModel lifecycle; no runtime reflection |
| HTTP Client | Retrofit 2.x | Type-safe API definition; OkHttp interceptors for auth tokens & error handling; automatic JSON serialization |
| WebSocket | Socket.IO Client | Auto-reconnect, rooms, binary transport, heartbeats built-in; matches Node.js backend exactly |
| Local Storage | Room | Compile-verified SQL queries; LiveData/Flow observers for reactive UI updates; migration framework |
| Image Loading | Coil | Coroutine-native, composable-integration, auto-caching, GIF/WebP support |
| Navigation | Jetpack Navigation Compose | Type-safe arguments; back-stack management; deep linking support |

---

## 2. Architecture Overview

### 2.1 Clean Architecture Layers

```
┌───────────────────────────────────────────────────┐
│          PRESENTATION LAYER                        │
│  ┌─────────────┐  ┌─────────────┐  ┌───────────┐ │
│  │   Screen    │  │   Screen    │  │   Screen  │ │
│  │  composables│  │  composables│  │composables│ │
│  └──────┬──────┘  └──────┬──────┘  └─────┬─────┘ │
│         │                │               │        │
│  ┌──────▼──────┐  ┌──────▼──────┐  ┌─────▼─────┐ │
│  │   ViewModel │  │   ViewModel │  │ ViewModel │ │
│  │  (State/    │  │  (State/    │  │(State/    │ │
│  │   Flows)    │  │   Flows)    │  │ Flows)    │ │
│  └──────┬──────┘  └──────┬──────┘  └─────┬─────┘ │
│         │                │               │        │
├─────────┼────────────────┼───────────────┼────────┤
│          DOMAIN LAYER                                 │
│  ┌───────────────────────────────────────────────┐  │
│  │   UseCases (SendMessages, LoadChats, Authenticate)│ │
│  │   Models (User, Chat, Message, Reaction)      │  │
│  │   Repository Interfaces                        │  │
│  └───────────────┬───────────────────────────────┘  │
├──────────────────┼──────────────────────────────────┤
│          DATA LAYER                                   │
│  ┌───────────────┴───────────────┐                  │
│  │   RepositoryImpl              │                  │
│  ├──────────────┬────────────────┤                  │
│  │  RemoteDataSource  │  LocalDataSource │           │
│  │  (Retrofit API)    │  (Room DAOs)     │           │
│  └──────────────┬────────────────┬────────┘                  │
├──────────────────┼────────────────┼──────────────────────────┤
│                 │                │                           │
│  ┌──────────────▼┐  ┌───────────▼─────────────────────────┐  │
│  │ Retrofit +   │  │ Room Database                      │  │
│  │ OkHttp       │  │                                     │  │
│  │ Interceptors │  │ Entity Mappers                       │  │
│  └──────────────┘  └─────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Package Structure

```
app/src/main/java/app/apichat/
├── di/                          # Hilt modules
│   ├── AppModule.kt             # Provides coroutines, preferences
│   ├── NetworkModule.kt         # Retrofit, OkHttp, Socket.IO clients
│   └── DatabaseModule.kt        # Room database instance
├── data/
│   ├── remote/
│   │   ├── ApiService.kt        # Retrofit endpoints interface
│   │   ├── AuthApi.kt           # Auth-specific endpoint extensions
│   │   ├── dto/                 # DTOs matching API JSON responses
│   │   │   ├── auth/            # Login, OTP verification models
│   │   │   ├── chat/            # Conversation, participant models
│   │   │   ├── message/         # Message, reaction models
│   │   │   └── user/            # User profile models
│   │   └── websocket/           # WebSocket event handlers
│   │       ├── SocketIOManager.kt
│   │       └── SocketEventParser.kt
│   ├── local/
│   │   ├── dao/                 # Room Data Access Objects
│   │   │   ├── UserDao.kt
│   │   │   ├── ChatDao.kt
│   │   │   └── MessageDao.kt
│   │   ├── entity/              # Room entity classes
│   │   │   ├── UserEntity.kt
│   │   │   ├── ChatEntity.kt
│   │   │   └── MessageEntity.kt
│   │   └── AppDatabase.kt       # @Database class
│   └── repository/
│       ├── AuthRepository.kt
│       ├── ChatRepository.kt
│       ├── MessageRepository.kt
│       └── UserRepository.kt
├── domain/
│   ├── model/                   # Domain models (not persistence-bound)
│   │   ├── User.kt
│   │   ├── Chat.kt
│   │   ├── Message.kt
│   │   └── Reaction.kt
│   └── usecase/                 # Business logic operations
│       ├── SendTextMessage.kt
│       ├── SendMediaMessage.kt
│       ├── LoadConversations.kt
│       ├── LoadMessages.kt
│       ├── VerifyOTP.kt
│       ├── SearchUsers.kt
│       └── MarkMessagesRead.kt
├── ui/
│   ├── theme/                   # Color, type, dimension definitions
│   │   ├── Color.kt
│   │   ├── Theme.kt
│   │   ├── Type.kt
│   │   └── Dimen.kt
│   ├── navigation/              # Nav graph setup
│   │   ├── AppNavGraph.kt
│   │   └── Screen.kt            # Sealed class for destinations
│   ├── screens/
│   │   ├── login/
│   │   │   ├── LoginScreen.kt
│   │   │   └── LoginViewModel.kt
│   │   ├── chatlist/
│   │   │   ├── ChatListScreen.kt
│   │   │   └── ChatListViewModel.kt
│   │   ├── chatdetail/
│   │   │   ├── ChatDetailScreen.kt
│   │   │   ├── MessageListAdapter.kt
│   │   │   └── ChatDetailViewModel.kt
│   │   ├── videocalldetail/
│   │   │   ├── VideoCallDetailScreen.kt
│   │   │   └── VideoCallViewModel.kt
│   │   ├── settings/
│   │   │   ├── SettingsScreen.kt
│   │   │   └── SettingsViewModel.kt
│   │   ├── grouplist/
│   │   │   ├── GroupMembersScreen.kt
│   │   │   └── GroupInfoScreen.kt
│   │   └── profile/
│   │       ├── ProfileScreen.kt
│   │       └── ProfileViewModel.kt
│   ├── components/              # Reusable composables
│   │   ├── ChatBubble.kt
│   │   ├── MessageInputBar.kt
│   │   ├── ChatPreviewCard.kt
│   │   ├── AvatarCircle.kt
│   │   ├── OnlineIndicator.kt
│   │   ├── TypingIndicator.kt
│   │   ├── BottomSheetPicker.kt
│   │   ├── ErrorBanner.kt
│   │   └── PullToRefreshChat.kt
│   └── result/                  # Result wrapper for flows
│       └── Resource.kt
└── util/
    ├── Constants.kt
    ├── Extensions.kt
    └── TokenProvider.kt         # Access token management
```

### 2.3 MVVM Pattern in Practice

Each screen follows this contract:

```kotlin
@HiltViewModel
class ChatListViewModel @Inject constructor(
    private val repository: ChatRepository,
    private val userIdProvider: UserIdProvider,
    savedStateHandle: SavedStateHandle
) : ViewModel() {

    // State holders exposed to UI via StateFlow
    private val _state = MutableStateFlow(ChatListUiState())
    val state: StateFlow<ChatListUiState> = _state

    // Side-effect events (single-shot, consumed by UI)
    private val _events = channelFlow<Event>()
    val events: Flow<Event> = _events

    init {
        viewModelScope.launch {
            loadConversations()
        }
    }

    private suspend fun loadConversations() {
        _state.update { it.copy(isLoading = true) }
        repository.getConversations().collect { result ->
            when (result) {
                is Resource.Success -> {
                    _state.update { it.copy(chats = result.data!!, isLoading = false) }
                }
                is Resource.Error -> {
                    _state.update { it.copy(error = result.message, isLoading = false) }
                    _events.send(Event.ShowSnackbar(result.message))
                }
                is Resource.Loading -> { /* handled above */ }
            }
        }
    }
}
```

### 2.4 Dependency Injection Setup

```kotlin
// di/AppModule.kt
@Module
@InstallIn(SingletonComponent::class)
object AppModule {
    @Provides
    @Singleton
    fun provideCoroutineDispatcher(): Dispatcher {
        return DefaultDispatcherProvider()
    }
}

// di/NetworkModule.kt
@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {
    @Provides
    @Singleton
    fun provideOkHttpClient(tokenProvider: TokenProvider): OkHttpClient {
        return OkHttpClient.Builder()
            .addInterceptor(tokenProvider)
            .addInterceptor(HttpLoggingInterceptor().apply { level = Level.BODY })
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(okHttpClient: OkHttpClient): Retrofit = Retrofit.Builder()
        .baseUrl(BuildConfig.API_BASE_URL)
        .client(okHttpClient)
        .addConverterFactory(MoshiConverterFactory.create())
        .build()

    @Provides
    @Singleton
    fun provideApiService(retrofit: Retrofit): ApiService = retrofit.create(ApiService::class.java)
}
```

---

## 3. Technology Stack

### 3.1 Core Dependencies

```gradle
// build.gradle (app) — key dependencies
dependencies {
    // --- Kotlin & Coroutines ---
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")

    // --- AndroidX ---
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation(platform("androidx.compose:compose-bom:2025.01.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-text")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.navigation:navigation-compose:2.8.8")

    // --- Lifecycle & ViewModel ---
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")

    // --- Hilt ---
    implementation("com.google.dagger:hilt-android:2.55")
    ksp("com.google.dagger:hilt-compiler:2.55")
    implementation("androidx.hilt:hilt-navigation-compose:1.2.0")

    // --- Networking ---
    implementation("com.squareup.retrofit2:retrofit:2.11.0")
    implementation("com.squareup.moshi:moshi:1.15.2")
    implementation("com.squareup.moshi:moshi-kotlin:1.15.2")
    ksp("com.squareup.moshi:moshi-kotlin-codegen:1.15.2")
    implementation("com.squareup.okhttp3:logging-interceptor:4.12.0")

    // --- Real-time ---
    implementation("io.socket:socket.io-client:2.1.1")

    // --- Local Storage ---
    implementation("androidx.room:room-runtime:2.7.0")
    implementation("androidx.room:room-ktx:2.7.0")
    ksp("androidx.room:room-compiler:2.7.0")

    // --- Image Loading ---
    implementation("io.coil-kt:coil-compose:2.7.0")
    implementation("io.coil-kt:coil-gif:2.7.0")

    // --- Media & Permissions ---
    implementation("androidx.activity:activity-result-launcher:1.10.0")
    implementation("com.google.accompanist:accompanist-permissions:0.36.0")

    // --- Preferences ---
    implementation("androidx.datastore:datastore-preferences:1.1.2")

    // --- FCM Push Notifications ---
    implementation("com.google.firebase:firebase-messaging-ktx:24.1.0")
}
```

### 3.2 Gradle Configuration

```gradle
// android { ... }
compileSdk = 36
defaultConfig {
    applicationId = "app.apichat"
    minSdk = 29
    targetSdk = 36
    versionCode = 1
    versionName = "1.0.0"
}
buildFeatures {
    compose = true
}
composeOptions {
    kotlinCompilerExtensionVersion = "1.5.15"
}
kotlinOptions {
    jvmTarget = "17"
}
```

---

## 4. UI/UX Specifications

### 4.1 Color Palette (from Reference Screenshots)

| Role | Hex | Usage |
|------|-----|-------|
| Primary Background (Screen) | `#0B1420` | Full-screen background, nav bar |
| Secondary Background (Cards) | `#111B21` | Chat preview cards, settings items |
| Header Accent | `#00A884` | App title bar, buttons, active states |
| Header Accent Hover | `#00C49C` | Ripple effect on buttons |
| Sent Message Bubble | `#005C4B` | Outgoing text messages |
| Received Message Bubble | `#202C33` | Incoming text messages |
| Text Primary | `#E9EDEF` | Headings, body text |
| Text Secondary | `#8696A0` | Timestamps, previews, placeholders |
| Accent Blue | `#1B9CF5` | Links, interactive elements |
| Red End-Call | `#EA4335` | End call button, destructive actions |
| Status Green Dot | `#00A884` | Online presence indicator |
| Divider | `#1F2935` | Horizontal separators |
| Focus Overlay | `#313438` | Selected/focused item background |
| Input Background | `#1C262E` | Search bar, text input fields |

### 4.2 Typography Scale

| Style | Font Size | Weight | Line Height | Usage |
|-------|-----------|--------|-------------|-------|
| Display | 32sp | Bold (700) | 40sp | Page titles |
| Headline | 20sp | Medium (500) | 28sp | Section headers |
| Title Large | 16sp | SemiBold (600) | 24sp | Chat contact name, group name |
| Body | 15sp | Normal (400) | 22sp | Chat preview text, settings labels |
| Body Small | 13sp | Normal (400) | 18sp | Timestamps, unread count |
| Caption | 12sp | Normal (400) | 16sp | Button hints, sub-labels |
| Label | 14sp | Medium (500) | 20sp | Tab labels, pill tags |

### 4.3 Spacing System

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4dp | Tight padding (badges, icons in rows) |
| sm | 8dp | Cell inner padding, button margins |
| md | 12dp | Standard gap between elements |
| lg | 16dp | Section spacing, card content inset |
| xl | 20dp | Page-level margins |
| xxl | 24dp | Major section dividers |

### 4.4 Border Radius

| Context | Radius |
|---------|--------|
| Sent bubble corner (top-right or bottom-right) | 18dp |
| Received bubble corner (top-left or bottom-left) | 18dp |
| Avatar circle | Fully circular (radius = size/2) |
| Search bar | 24dp |
| FAB / Action buttons | 28dp |
| Card surfaces | 12dp |

### 4.5 Animation Timings

| Animation | Duration | Easing | Trigger |
|-----------|----------|--------|---------|
| Screen transition slide | 300ms | decelerate (0.4, 0.0, 0.2, 1.0) | Navigate between screens |
| Chat bubble pop-in | 200ms | spring (stiffness=300, damping=16) | New message arrives |
| Bubble tap ripple | 400ms | material standard | User taps a message |
| FAB expand collapse | 250ms | accelerate-decelerate | Attachment picker open/close |
| Avatar shimmer placeholder | 1500ms | repeat infinite | Image loading state |
| Typing indicator bounce | 600ms oscillating | spring | Three-dot animation |
| Pull-to-refresh spinner | linear | spin 360° | User scrolls up past threshold |

### 4.6 Iconography

Use Google Material Symbols (outlined style) throughout. Key icons by screen:

| Icon Name | Unicode | Usage |
|-----------|---------|-------|
| `photo_camera` | U+F14B | Camera button on chat list |
| `search` | U+E8B6 | Search bar trigger |
| `chat_bubble_outline` | U+E0BF | Default avatar fallback |
| `send` | U+E17B | Send message button |
| `attach_file` | U+E14D | Attach photo/file |
| `mic` | U=E02C | Voice note recording |
| `mood` | U=F02C | Emoji/sticker picker |
| `person_add` | U=F018 | Add member to group |
| `settings` | U=E8B8 | Settings menu |
| `videocam` / `videocam_off` | U=E04B/U=E04C | Video call toggle |
| `call_end` | U=E0B2 | End call button |
| `arrow_back_ios_new` | U=F53A | Back navigation |
| `more_vert` | U=E5CE | More options (bubble/context menus) |

---

## 5. Component Library

### 5.1 ChatBubble

Renders individual messages (text, image, reply). Handles all visual variants.

```kotlin
@Composable
fun ChatBubble(
    message: Message,
    isOwnMessage: Boolean,
    onClick: (Message) -> Unit = {},
    onLongPress: (Message) -> Unit = {}
) {
    val bubbleColor = if (isOwnMessage) Color(0xFF005C4B) else Color(0xFF202C33)
    val align = if (isOwnMessage) Alignment.CenterEnd else Alignment.CenterStart

    Column(modifier = Modifier.align(align).padding(horizontal = 16.dp, vertical = 3.dp)) {

        // Reply quote header (when reply_to_message_id != null)
        if (message.replyToMessage != null) {
            ReplyQuoteHeader(message = message.replyToMessage)
        }

        Surface(
            shape = RoundedCornerShape(
                topStart = if (isOwnMessage) 18.dp else 4.dp,
                topEnd = if (isOwnMessage) 4.dp else 18.dp,
                bottomStart = 18.dp,
                bottomEnd = 18.dp
            ),
            color = bubbleColor,
            modifier = Modifier
                .fillMaxWidth(0.7f)
                .pointerInput(Unit) {
                    detectTapGestures(
                        onTap = { onClick(message) },
                        onLongPress = { onLongPress(message) }
                    )
                }
        ) {
            if (message.mediaType == MediaType.IMAGE) {
                AsyncImage(
                    model = message.mediaUrl,
                    contentDescription = "Shared image",
                    modifier = Modifier.fillMaxWidth(),
                    contentScale = ContentScale.Fit
                )
            }
            if (!message.body.isNullOrEmpty()) {
                Text(
                    text = message.body,
                    color = Color(0xFFE9EDEF),
                    fontSize = 15.sp,
                    modifier = Modifier.padding(vertical = 8.dp, horizontal = 10.dp)
                )
            }
        }

        // Reactions row below bubble
        if (message.reactions.isNotEmpty()) {
            ReactionRow(reactions = message.reactions)
        }

        // Timestamp + status line
        Row(
            modifier = Modifier.padding(start = if (isOwnMessage) 0.dp else 12.dp, end = 12.dp)
                .fillMaxWidth(),
            horizontalArrangement = Arrangement.End
        ) {
            Text(text = formatTime(message.createdAt), color = Color(0xFF8696A0), fontSize = 12.sp)
            if (isOwnMessage) {
                Spacer(modifier = Modifier.width(4.dp))
                ReadReceiptIcon(status = message.status)
            }
        }
    }
}
```

**Properties:**
- `message`: Domain model with body, media, reactions, status
- `isOwnMessage`: Boolean discriminator from user ID comparison
- `onClick`: Tap → preview image or expand reply context
- `onLongPress`: Opens context menu (reply, copy, react, delete)

**Dimensions:**
- Max width: 70% of parent
- Corner radius: 18dp (own msg side), 4dp (other side)
- Internal padding: 8dp vertical, 10dp horizontal (text only)

### 5.2 MessageInputBar

Sticky bottom bar with text field, send button, attachment options.

```kotlin
@Composable
fun MessageInputBar(
    onSend: (String) -> Unit,
    onAttachClick: () -> Unit = {},
    onVoiceRecord: (Duration) -> Unit = {}
) {
    var text by remember { mutableStateOf("") }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFF111B21))
            .padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        // Attachment button
        IconButton(onClick = onAttachClick) {
            Icon(Icons.Default.AttachFile, contentDescription = "Attach", tint = Color(0xFF8696A0))
        }

        // Text input
        OutlinedTextField(
            value = text,
            onValueChange = { text = it },
            modifier = Modifier.weight(1f).height(44.dp).padding(horizontal = 8.dp),
            shape = RoundedCornerShape(24.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = Color(0xFF1C262E),
                unfocusedContainerColor = Color(0xFF1C262E),
                focusedBorderColor = Color.Transparent,
                unfocusedBorderColor = Color.Transparent
            ),
            placeholder = { Text("Message", color = Color(0xFF8696A0)) },
            maxLines = 4
        )

        // Send or Mic button (dynamic based on text length)
        if (text.length > 0) {
            IconButton(onClick = { onSend(text); text = "" }) {
                Icon(Icons.Default.Send, contentDescription = "Send", tint = Color(0xFF00A884))
            }
        } else {
            IconButton(onClick = { /* start voice recording */ }) {
                Icon(Icons.Default.Mic, contentDescription = "Voice", tint = Color(0xFF8696A0))
            }
        }
    }
}
```

**Behavior:**
- Expands vertically up to 4 lines, then scrolls internally
- Send button replaces mic icon when text > 0 characters
- Enter key sends message (IME action)
- On long-press on mic: enters recording mode with progress ring

### 5.3 ChatPreviewCard

Compact card shown in chat list screen. Displays avatar, name, last message, timestamp, unread badge.

```kotlin
@Composable
fun ChatPreviewCard(
    chat: ChatSummary,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .background(Color(0xFF0B1420)),
        shape = RoundedCornerShape(0.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Avatar
            AvatarCircle(url = chat.avatarUrl, size = 56.dp)

            Spacer(modifier = Modifier.width(12.dp))

            // Content area
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = chat.title,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFFE9EDEF)
                    )
                    if (chat.isPinned) {
                        Spacer(modifier = Modifier.width(4.dp))
                        Icon(Icons.Default.PushPin, contentDescription = "Pinned", tint = Color(0xFF8696A0), modifier = Modifier.size(16.dp))
                    }
                    if (chat.isMuted) {
                        Spacer(modifier = Modifier.width(4.dp))
                        Icon(Icons.Default.Unmute, contentDescription = "Muted", tint = Color(0xFF8696A0), modifier = Modifier.size(14.dp))
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = chat.lastMessageBody ?: "",
                        fontSize = 13.sp,
                        color = Color(0xFF8696A0),
                        maxLines = 1,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        text = formatRelativeTime(chat.lastActivityAt),
                        fontSize = 12.sp,
                        color = Color(0xFF8696A0),
                        modifier = Modifier.padding(start = 8.dp)
                    )
                }
            }

            // Right-side metadata
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (chat.unreadCount > 0) {
                    Box(
                        modifier = Modifier
                            .size(22.dp)
                            .background(Color(0xFF00A884), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(text = chat.unreadCount.toString(), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.Black)
                    }
                }
                if (chat.isOnline) {
                    OnlineIndicator(size = 10.dp)
                }
            }
        }

        Divider(color = Color(0xFF1F2935), thickness = 1.dp)
    }
}
```

### 5.4 AvatarCircle

Circular image with fallback initials and online indicator overlay.

```kotlin
@Composable
fun AvatarCircle(
    url: String?,
    name: String,
    size: Dp = 56.dp,
    showOnlineIndicator: Boolean = false,
    isOnline: Boolean = false
) {
    val initials = generateInitials(name)
    val avatarSizePx = size.toPx()

    Box(modifier = Modifier.size(size)) {
        AsyncImage(
            model = if (!url.isNullOrEmpty()) url else null,
            placeholder = painterForResource(app.apichat.R.drawable.ic_avatar_placeholder),
            error = painterForResource(app.apichat.R.drawable.ic_avatar_placeholder),
            contentDescription = "Avatar for $name",
            modifier = Modifier.fillMaxSize(),
            contentScale = ContentScale.Crop
        )

        // Show initials fallback when no image URL
        if (url.isNullOrEmpty()) {
            Box(
                modifier = Modifier.fillMaxSize().background(Color(0xFF005C4B), CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Text(text = initials, color = Color.White, fontSize = (size.toPx() * 0.35).sp)
            }
        }

        // Online dot overlay
        if (showOnlineIndicator && isOnline) {
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .size(12.dp)
                    .background(Color(0xFF00A884), CircleShape)
                    .border(2.dp, Color(0xFF0B1420), CircleShape)
            )
        }
    }
}
```

### 5.5 OnlineIndicator

Animated pulsing green dot for presence visualization.

```kotlin
@Composable
fun OnlineIndicator(
    size: Dp = 10.dp,
    animated: Boolean = true
) {
    val scale by animateFloatAsState(
        targetValue = if (animated) 1.4f else 1.0f,
        animationSpec = if (animated) tween(800, easing = EaseInOut) else snap(0.ms),
        label = "online-indicator-scale"
    )

    Box(
        modifier = Modifier
            .size(size)
            .scale(scale)
            .background(Color(0xFF00A884), CircleShape)
    )
}
```

### 5.6 TypingIndicator

Three bouncing dots animation inside received message bubble.

```kotlin
@Composable
fun TypingIndicator(
    displayName: String = "typing..."
) {
    val dots by animateIntAsState(
        targetValue = 3,
        animationSpec = tween(durationMillis = 1200, easing = LinearEasing),
        label = "typing-dots"
    )

    // Simplified representation: three dots with staggered animation
    AnimatedVisibility(visible = true) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(text = displayName, color = Color(0xFF8696A0), fontSize = 12.sp)
            Spacer(modifier = Modifier.width(4.dp))
            Text(text = ".", color = Color(0xFF8696A0), fontSize = 12.sp)
            // Staggered dots animation via separate composables
            StaggeredDot(delay = 200)
            StaggeredDot(delay = 400)
            StaggeredDot(delay = 600)
        }
    }
}
```

### 5.7 Additional Components

| Component | Purpose | Key Features |
|-----------|---------|--------------|
| `ReactionRow` | Shows emoji reactions under a message | Horizontal wrap of small pill-shaped chips with count |
| `ReplyQuoteHeader` | Nested quote preview when replying | Lighter colored bar with truncated parent message |
| `SearchBarCompose` | Global search across chats/users | Debounced input, recent searches chip row |
| `AttachmentBottomSheet` | Pick image/camera/file/document | Grid layout with icons, haptic feedback on selection |
| `PullToRefreshChat` | Pull down to load older messages | Custom swipe gesture, loads via cursor-based pagination |
| `ErrorBanner` | Top-level error message strip | Dismissible, retry action, network-aware styling |
| `EmptyState` | No-content placeholder | Illustration, descriptive text, action button |
| `ConfirmationDialog` | Delete/archive/block confirmations | Title, description, primary/secondary buttons |

---

## 6. Screen Specifications

### 6.1 Login / OTP Verification Screen

**Reference:** Screenshot 1  
**Navigation Route:** `LOGIN_ROUTE`

#### Visual Layout

```
┌─────────────────────────────────┐
│                                 │
│            APICHAT              │  ← Logo text, center, white, 32sp
│            (no icon)            │
│                                 │
│       Welcome to Apichat!       │  ← Headline, center, 20sp, white
│                                 │
│     [Flag ▾] [+91] [Phone number    │  ← Row: country code dropdown
│       placeholder: Enter mobile]     │    + phone number field
│                                 │
│     [Enter OTP Code]            │  ← (shown after OTP sent)
│     [○ ○ ○ ○ ○ ○]               │  ← Six-digit code inputs
│                                 │
│          [Get OTP]              │  ← Primary button, green bg
│                               ●  ← 3-page indicator dots
│                                 │
└─────────────────────────────────┘
```

#### Behavior

1. **Phone Entry Phase:**
   - User opens app → sees country code dropdown (default: India +91)
   - Enters phone number in E.164 format (`+[country][number]`)
   - Taps "Get OTP" → calls `POST /auth/otp/send`
   - Shows resend timer countdown (60 seconds)
   - Validation: must be valid E.164, not already registered rate-limited

2. **OTP Entry Phase:**
   - Shows 6 digit code input fields (auto-advance cursor)
   - Taps "Verify" → calls `POST /auth/otp/verify` with device info
   - Success → navigate to Chat List
   - Failure → shake animation on wrong digits, show error message
   - Resend → countdown starts again, new OTP requested

3. **First-User Registration:**
   - If `is_new_user = true` in verify response → navigate to "Complete Profile" screen
   - User sets display name and optional avatar
   - On save → navigate to Chat List

#### Data Flow

```
User types phone → ViewModel validates format →
  dispatch OTP request → Retrofit POST /auth/otp/send →
  Response contains otp_request_id → store in SharedPreferences →
  Switch UI to OTP entry phase →
  User enters 6 digits →
  ViewModel dispatches verify → Retrofit POST /auth/otp/verify →
  Response: access_token, refresh_token, user object →
  Store tokens encrypted (EncryptedSharedPreferences) →
  Register push token (FCM) →
  Initialize WebSocket connection →
  Navigate to ChatListScreen
```

#### ViewModels

```kotlin
class LoginViewModel @Inject constructor(
    private val authRepository: AuthRepository,
    private val tokenStore: TokenStore,
    private val fcmService: FcmService
) : ViewModel() {
    // StateFlow<LoginUiState> exposing isLoading, error, phase (PHONE_INPUT / OTP_VERIFY)
    // Functions: sendOtp(phoneNumber), verifyOtp(code), resendOtp()
}
```

### 6.2 Chat List Screen

**Reference:** Screenshots 2  
**Navigation Route:** `CHAT_LIST_ROUTE`

#### Visual Layout

```
┌─────────────────────────────────┐
│  [menu] APICHAT         [camera] │  ← Green (#00A884) header
├─────────────────────────────────┤
│  [Search bar...             🔍 ] │  ← Grey rounded search bar
├─────────────────────────────────┤
│  ┌── ChatPreviewCard ──────────┐ │
│  │ [Avatar] Alex Johnson      │ │
│  │        That sounds great 📎 │ │
│  │                              │ │  (pinned indicator,
│  │                              │ │   unread badge "3")
│  │                     10:52 AM │ │
│  └──────────────────────────────┘ │
├─────────────────────────────────┤
│  ┌── ChatPreviewCard ──────────┐ │
│  │ [Avatar] Family Group      │ │
│  │ Mom: See you at dinner! 😊  │ │
│  │                              │ │
│  │                         9:30 │ │
│  │                     🔕 ●●●●●│ │
│  └──────────────────────────────┘ │
├─────────────────────────────────┤
│  ┌── ChatPreviewCard ──────────┐ │
│  │ [Avatar] Jane Smith        │ │
│  │        Photo shared        │ │
│  │                              │ │
│  │                     yesterday│ │
│  └──────────────────────────────┘ │
└─────────────────────────────────┘
```

#### Behavior

- Pull-to-refresh triggers `GET /chats` reload
- Long-press on any card reveals context menu: Pin, Mute, Archive, Delete
- Swipe-left reveals quick actions: Mute, Archive
- Swipe-right (or tap card) navigates to `ChatDetailScreen(conversationId)`
- Search bar filters locally (debounced 300ms) using cached data
- Pinned conversations always sort first (separate section divider)
- Last activity timestamp: relative ("Just now", "5 min ago", "Today", "Yesterday", date format)

#### API Calls

| When | Endpoint | Notes |
|------|----------|-------|
| Initial load | `GET /chats?limit=20&unread_only=false&archived=false` | Cache from Room first |
| Pull refresh | Same as initial | Invalidate cache, fetch remote |
| Pagination scroll | `GET /chats?limit=20&cursor=<last>` | Lazy loaded, shows loading spinner |
| Pin/Mute/Archive | `PUT /conversations/{id}/pin` etc. | Optimistic update, rollback on error |
| Delete conversation | `DELETE` equivalent via archive | Moves to archived section |

#### Caching Strategy

```
OnAppLaunch → Query Room DB (cached conversations) → Render instantly
             ↓
             Background: API sync → Update Room cache → Compose re-composes
             ↓
             Ongoing: WebSocket `conversation.updated` event → Update single card in place
```

### 6.3 Chat Detail Screen

**Reference:** Screenshot 4  
**Navigation Route:** `CHAT_DETAIL_ROUTE("{conversationId}")`

#### Visual Layout

```
┌───────────────────────────────────────────────┐
│  ◁ [avatar] Alex Johnson        ⋮            │  ← Dark grey header
│       ● 0:00 ago                          ⚫  │  ← Online status dot
├───────────────────────────────────────────────┤
│                                               │
│  [Received bubble] Hi there! 👋               │  ← Dark bubble left-aligned
│                          9:23 AM ✓✓           │
│                                               │
│                                    [Sent    │  ← Green bubble right-aligned
│                                    bubble]   │
│                                      9:23 AM |
│                                     ✓✓        │
│                                               │
│  [Photo thumbnail attached]                   │  ← Image message preview
│  [Sent bubble text] Check this out!           │
│                                          ✓✓  │
│                                               │
│  [Reply quote header] "Hey!"                  │  ← Replying to earlier msg
│  [Sent bubble] Okay, got it.                  │
│                                          ✓✓✓ │  ← Read receipt
│                                               │
│  ┌───────────────────────────────────────────┐ │
│  │ [📎] [  Message...                  ] [💬]| │  ← Input bar
│  └───────────────────────────────────────────┘ │
└─────────────────────────────────────────────────┘
```

#### Behavior

- Messages displayed chronologically oldest→newest, newest at bottom
- Initial load: `GET /conversations/{id}?limit=50&before=null` → fetches Room history + remote
- Scroll-up triggers loading previous batch: `GET /conversations/{id}?limit=50&after=<oldest_msg_id>`
- New message arrives via WebSocket → appended to bottom with spring animation
- Read receipts visible on own messages: ✓ (sent), ✓✓ (delivered), ✓✓ blue (read)
- Long-press bubble: Context menu → Reply, Copy, React, Edit (within 15-min window), Delete (for me / for everyone)
- Typing indicators shown below input bar during typing detection
- Image messages: tap expands to fullscreen viewer (Coil loads full-res, medium as placeholder)
- Voice notes: tap plays audio with progress bar, double-tap seeks forward 10s, triple-tap rewinds 10s

#### Message Status Mapping

| WS Event | Local Status | Icon Rendering |
|----------|-------------|----------------|
| Message placed in outbound queue | `PENDING` | Spinner overlay |
| `message:sent` | `SENT` | Single grey tick ✓ |
| `message:delivered` | `DELIVERED` | Double grey ticks ✓✓ |
| `message:read` | `READ` | Double blue ticks ✓✓ (blue) |
| WebSocket close during sending | `FAILED` | Red exclamation, tap to retry |

#### State Management

```kotlin
class ChatDetailViewModel @Inject constructor(...) : ViewModel() {
    val messages: StateFlow<List<MessageWithStatus>> = ...  // Ordered list
    val isTyping: StateFlow<Boolean> = ...                   // Typing indicator visibility
    val currentUserId: StateFlow<String> = ...

    fun sendMessage(body: String) { ... }
    fun sendMedia(mediaUrl: String, mimeType: String, caption: String?) { ... }
    fun markAllRead(conversationId: String) { ... }
    fun uploadImage(uri: Uri) { ... }  // Presigned URL flow
}
```

### 6.4 Group Chat Screen

**Reference:** Screenshots 3 (group grid), 4 (group messages)  
**Navigation Route:** `CHAT_DETAIL_ROUTE` with group data type

Differs from DM screen in:
- Header displays group name + member count (e.g., "Family Group · 5 members")
- Each received message shows sender name next to bubble in groups
- Admin-only controls accessible via `⋮` → "Group info", "Add members", "Leave group"
- Member join/leave announcements appear as system messages (grey text, centered)

### 6.5 Video Call Detail Screen

**Reference:** Screenshots 3, 5  
**Navigation Route:** `VIDEO_CALL_ROUTE`

#### Visual Layout (Call Active)

```
┌───────────────────────────────────────────────┐
│  ◁ Back    [Remote peer avatar + name]  ⋮    │  ← Minimal header
│                                               │
│  ┌──────────┐  ┌──────────┐                  │
│  │  Peer 1   │  │  Peer 2   │                  │  ← 2-person grid
│  │  Video    │  │  Video    │                  │  ← Remote video stream
│  │  Feed     │  │  Feed     │                  │
│  └──────────┘  └──────────┘                  │
│                                               │
│  ┌──────────────────────┐                     │
│  │  Self (small, bottom- │                     │  ← Picture-in-picture
│  │   right overlay)      │                     │
│  └──────────────────────┘                     │
│                                               │
│  [📹 Off]  [🔊 Speaker]  [🎙️ Mute]  [❌ End]  │  ← Control bar
└───────────────────────────────────────────────┘
```

#### Behavior

- Call initiator launches call → remote peer receives FCM push notification → opens app to call screen
- WebRTC integration (native library) for peer-to-peer audio/video
- Toggle front/rear camera mid-call (flip icon in control bar)
- End call button: red `#EA4335`, closes call and returns to chat detail
- Network quality indicator shown as thin bar at top (green/yellow/red)
- On incoming call while app backgrounded: Android Notification Channel with accept/reject buttons

### 6.6 Settings Screen

**Reference:** Screenshot 6  
**Navigation Route:** `SETTINGS_ROUTE`

#### Visual Layout

```
┌─────────────────────────────────┐
│  ◁ Settings                     │
├─────────────────────────────────┤
│  ┌─────────────────────────────┐ │
│  │ [Avatar] John Doe           │ │  ← Profile card
│  │  +91 9876543210            │ │
│  │  Hey there! I am using     │ │
│  │  Apichat.                  │ │
│  └─────────────────────────────┘ │
├─────────────────────────────────┤
│  ┌─────────────────────────────┐ │
│  │  Account                    │ │  ← Section header
│  │  ┌─────────────────────────┐ │ │
│  │  │ Personal Info          >│ │ │
│  │  │ Privacy & Security     >│ │ │
│  │  │ Notifications          >│ │ │
│  │  │ Blocked Users          >│ │ │
│  │  │ Storage & Data         >│ │ │
│  │  └─────────────────────────┘ │ │
│  └─────────────────────────────┘ │
├─────────────────────────────────┤
│  ┌─────────────────────────────┐ │
│  │  General                    │ │
│  │  ┌─────────────────────────┐ │ │
│  │  │ Language               >│ │ │
│  │  │ Theme                   >│ │ │
│  │  │ Help & Support         >│ │ │
│  │  └─────────────────────────┘ │ │
│  └─────────────────────────────┘ │
├─────────────────────────────────┤
│  [Log Out]   [Delete Account]   │  ← Danger zone
└─────────────────────────────────┘
```

#### Sub-Screens

| Sub-Screen | Fields | API |
|-----------|--------|-----|
| Personal Info | Display name (edit), About (edit) | `PUT /users/@me` |
| Privacy & Security | Last seen visibility, Read receipts toggle, Typing indicator toggle | `PUT /users/@me/privacy` |
| Notifications | Sound toggle, Vibrate toggle, Message previews, Per-conversation silence | `PUT /users/@me/notifications` |
| Blocked Users | List of blocked users with unblock action | `GET /users/@me` (blocked_users array) |
| Change Avatar | Select from gallery or camera, crop, confirm | `POST /users/@me/avatar` (multipart) |
| Language | Spinner with ISO codes (en, hi, etc.) | `PUT /users/@me` |
| Theme | Light / Dark / System preference | `PUT /users/@me` |

### 6.7 Group Info / Members Screen

**References:** Screenshots 3, 7  
**Navigation Routes:** `GROUP_INFO_ROUTE`, `GROUP_MEMBERS_ROUTE`

#### Group Info Screen

- Group avatar (large circular)
- Group name (editable if admin)
- Group description
- Group creation date
- Admin badge on admin names
- Invite link section with "Copy Link" / "Regenerate Link"
- Member count badge

#### Group Members Screen

```
┌─────────────────────────────────┐
│  ◁ Group Members          [+]   │  ← Plus icon to add
├─────────────────────────────────┤
│  ┌── Admins ───────────────────┐ │
│  │ [Avatar] John Doe    👑 Admin│ │
│  └─────────────────────────────┘ │
├─────────────────────────────────┤
│  ┌── Members ──────────────────┐ │
│  │ [Avatar] Alice Smith        │ │
│  │ [Avatar] Bob Jones          │ │
│  │ [Avatar] Carol White        │ │
│  └─────────────────────────────┘ │
├─────────────────────────────────┤
│  [Leave Group] [Export Chat]    │
└─────────────────────────────────┘
```

#### APIs Used

| Action | Endpoint |
|--------|----------|
| List members | `GET /conversations/{id}/members?limit=50&cursor=` |
| Add member | `POST /conversations/{id}/members` with `{ user_ids: [...] }` |
| Remove member | `DELETE /conversations/{id}/members/{user_id}` |
| Promote admin | `PUT /conversations/{id}/members/{user_id}/role` with `{ role: "admin" }` |
| Leave group | `POST /conversations/{id}/leave` |
| Get invite link | `GET /conversations/{id}/invite-link` |
| Regenerate link | `POST /conversations/{id}/invite-link/regenerate` |
| Join via link | `POST /conversations/join` with `{ link_code: "..." }` |

---

## 7. Data Layer

### 7.1 Room Entities (Matching PostgreSQL Schema)

```kotlin
// UserEntity
@Entity(tableName = "users")
data class UserEntity(
    @PrimaryKey val id: String,
    val phoneNumber: String? = null,
    val displayName: String? = null,
    val username: String? = null,
    val about: String? = null,
    val avatarUrl: String? = null,
    val avatarThumbnailUrl: String? = null,
    val theme: String? = "dark",
    val language: String? = "en",
    val lastSeen: Long? = null,          // epoch millis
    val lastSeenStatus: String? = "offline",
    val isOnline: Boolean = false,
    val profileComplete: Boolean = false,
    val createdAt: Long,
    val updatedAt: Long
)

// ChatEntity
@Entity(tableName = "conversations")
data class ChatEntity(
    @PrimaryKey val id: String,
    val type: String,                    // "dm" | "group"
    val name: String? = null,           // null for DMs
    val description: String? = null,
    val avatarUrl: String? = null,
    val membersCount: Int = 0,
    val unreadCount: Int = 0,
    val isMuted: Boolean = false,
    val isArchived: Boolean = false,
    val isPinned: Boolean = false,
    val lastMessageBody: String? = null,
    val lastMessageSenderName: String? = null,
    val lastActivityAt: Long,           // epoch millis
    val lastSeenAt: Long? = null
)

// ChatMemberEntity (for groups)
@Entity(
    tableName = "conversation_members",
    primaryKeys = ["conversation_id", "user_id"]
)
data class ChatMemberEntity(
    val conversationId: String,
    val userId: String,
    val role: String,                   // "admin" | "member"
    val joinedAt: Long
)

// MessageEntity
@Entity(
    tableName = "messages",
    indices = [Index(value = ["conversation_id"])]
)
data class MessageEntity(
    @PrimaryKey val id: String,
    val conversationId: String,
    val body: String? = null,
    val mimeType: String? = null,
    val mediaUrl: String? = null,
    val thumbnailUrl: String? = null,
    val mediaMetadata: String? = null,  // serialized JSON for dimensions/duration
    val replyToMessageId: String? = null,
    val editedAt: Long? = null,
    val version: Int = 1,
    val status: String,                 // "sent" | "delivered" | "read"
    val senderId: String,
    val senderDisplayName: String? = null,
    val senderAvatarUrl: String? = null,
    val createdAt: Long,               // epoch millis
    @ColumnInfo(name = "is_deleted") val isDeleted: Boolean = false
)

// ReactionEntity
@Entity(
    tableName = "message_reactions",
    primaryKeys = ["message_id", "user_id", "emoji"]
)
data class ReactionEntity(
    val messageId: String,
    val userId: String,
    val emoji: String,
    val count: Int = 1,
    val createdAt: Long
)
```

### 7.2 Room DAOs

```kotlin
@Dao
interface ChatDao {
    @Query("SELECT * FROM conversations ORDER BY last_activity_at DESC")
    fun observeAllConversations(): Flow<List<ChatEntity>>

    @Query("SELECT * FROM conversations WHERE id = :id")
    suspend fun getConversation(id: String): ChatEntity?

    @Query("UPDATE conversations SET unread_count = :count WHERE id = :id")
    suspend fun updateUnreadCount(id: String, count: Int)

    @Query("UPDATE conversations SET is_pinned = :pinned WHERE id = :id")
    suspend fun setPinned(id: String, pinned: Boolean)

    @Query("SELECT * FROM conversations WHERE is_archived = 1 ORDER BY last_activity_at DESC")
    fun observeArchivedConversations(): Flow<List<ChatEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(chats: List<ChatEntity>)
}

@Dao
interface MessageDao {
    @Query("SELECT * FROM messages WHERE conversation_id = :convId AND is_deleted = 0 ORDER BY created_at DESC LIMIT :limit OFFSET :offset")
    fun observeMessages(convId: String, limit: Int = 50, offset: Int = 0): Flow<List<MessageEntity>>

    @Query("SELECT * FROM messages WHERE conversation_id = :convId AND created_at < :sinceTimestamp AND is_deleted = 0 ORDER BY created_at DESC")
    suspend fun getMessagesBefore(convId: String, sinceTimestamp: Long, limit: Int = 50): List<MessageEntity>

    @Query("SELECT * FROM messages WHERE id = :msgId")
    suspend fun getMessage(msgId: String): MessageEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMessages(messages: List<MessageEntity>)

    @Update
    suspend fun updateMessageStatus(msgId: String, status: String)

    @Query("UPDATE messages SET body = :newBody, edited_at = :editedAt, version = version + 1 WHERE id = :msgId")
    suspend fun editMessage(msgId: String, newBody: String, editedAt: Long)

    @Query("UPDATE messages SET is_deleted = 1 WHERE id = :msgId")
    suspend fun softDelete(msgId: String)
}

@Dao
interface UserDao {
    @Query("SELECT * FROM users WHERE id = :id")
    suspend fun getUser(id: String): UserEntity?

    @Query("SELECT * FROM users")
    fun observeCurrentUser(): Flow<UserEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertUser(user: UserEntity)
}
```

### 7.3 Retrofit API Service

```kotlin
@Multipart
interface ApiService {
    // === Authentication ===
    @POST("auth/otp/send")
    suspend fun sendOtp(@RequestBody request: SendOtpRequest): ApiResponse<OtpSendResponse>

    @POST("auth/otp/verify")
    suspend fun verifyOtp(@RequestBody request: OtpVerifyRequest): ApiResponse<AuthResponse>

    @POST("auth/otp/resend")
    suspend fun resendOtp(@RequestBody request: ResendOtpRequest): ApiResponse<OtpSendResponse>

    @POST("auth/token/refresh")
    suspend fun refreshToken(@Header("Authorization") token: String,
                             @RequestBody request: RefreshTokenRequest): ApiResponse<TokenResponse>

    @POST("auth/logout")
    suspend fun logout(@Header("Authorization") token: String): ApiResponse<Unit>

    @GET("auth/me")
    suspend fun getMe(@Header("Authorization") token: String): ApiResponse<CurrentUserResponse>

    @POST("auth/push-token")
    suspend fun registerPushToken(@Header("Authorization") token: String,
                                  @RequestBody request: PushTokenRequest): ApiResponse<Unit>

    // === Conversations ===
    @GET("chats")
    suspend fun getConversations(
        @Header("Authorization") token: String,
        @Query("limit") limit: Int = 20,
        @Query("cursor") cursor: String? = null,
        @Query("type") type: String = "all",
        @Query("unread_only") unreadOnly: Boolean = false
    ): ApiResponse<PagedConversationsResponse>

    @POST("conversations")
    suspend fun createConversation(
        @Header("Authorization") token: String,
        @RequestBody request: CreateConversationRequest
    ): ApiResponse<ConversationResponse>

    @GET("conversations/{conversationId}")
    suspend fun getConversation(
        @Header("Authorization") token: String,
        @Path("conversationId") conversationId: String,
        @Query("limit") limit: Int = 50,
        @Query("before") before: String? = null
    ): ApiResponse<ConversationDetailResponse>

    @GET("conversations/{conversationId}/search")
    suspend fun searchMessages(
        @Header("Authorization") token: String,
        @Path("conversationId") conversationId: String,
        @Query("q") query: String,
        @Query("limit") limit: Int = 20
    ): ApiResponse<SearchMessagesResponse>

    @PUT("conversations/{conversationId}/pin")
    suspend fun pinConversation(...): ApiResponse<Unit>

    @PUT("conversations/{conversationId}/mute")
    suspend fun muteConversation(...): ApiResponse<Unit>

    @PUT("conversations/{conversationId}/archive")
    suspend fun archiveConversation(...): ApiResponse<Unit>

    // === Messages ===
    @POST("conversations/{conversationId}/messages")
    suspend fun sendMessage(
        @Header("Authorization") token: String,
        @Path("conversationId") conversationId: String,
        @RequestBody request: SendMessageRequest
    ): ApiResponse<MessageResponse>

    @PUT("messages/{messageId}")
    suspend fun editMessage(...): ApiResponse<MessageResponse>

    @DELETE("messages/{messageId}")
    suspend fun deleteMessage(...): ApiResponse<Unit>

    @POST("messages/{messageId}/reactions")
    suspend fun addReaction(...): ApiResponse<ReactionResponse>

    @DELETE("messages/{messageId}/reactions")
    suspend fun removeReaction(...): ApiResponse<Unit>

    @POST("messages/read-all")
    suspend fun markAllRead(...): ApiResponse<Unit>

    // === Media Upload (Presigned URL flow) ===
    @POST("media/upload-url")
    suspend fun getUploadUrl(...): ApiResponse<UploadUrlResponse>

    @POST("media/upload-complete")
    suspend fun confirmUpload(...): ApiResponse<UploadCompleteResponse>

    @GET("media/{mediaKey}/thumbnail")
    suspend fun getThumbnail(...): Response<ByteArray>

    // === Users ===
    @GET("users/@me")
    suspend fun getProfile(...): ApiResponse<ProfileResponse>

    @PUT("users/@me")
    suspend fun updateProfile(...): ApiResponse<ProfileUpdateResponse>

    @Multipart
    @POST("users/@me/avatar")
    suspend fun uploadAvatar(...): ApiResponse<AvatarUploadResponse>

    @DELETE("users/@me/avatar")
    suspend fun deleteAvatar(...): ApiResponse<Unit>

    @GET("users/search")
    suspend fun searchUsers(...): ApiResponse<List<UserSearchResult>>

    // === Groups ===
    @POST("conversations/{conversationId}/members")
    suspend fun addGroupMembers(...): ApiResponse<MembersAddedResponse>

    @DELETE("conversations/{conversationId}/members/{userId}")
    suspend fun removeGroupMember(...): ApiResponse<Unit>

    @PUT("conversations/{conversationId}/members/{userId}/role")
    suspend fun changeMemberRole(...): ApiResponse<MemberRoleResponse>

    @PUT("conversations/{conversationId}")
    suspend fun updateGroupSettings(...): ApiResponse<GroupSettingsResponse>

    @POST("conversations/{conversationId}/leave")
    suspend fun leaveGroup(...): ApiResponse<Unit>

    @GET("conversations/{conversationId}/invite-link")
    suspend fun getInviteLink(...): ApiResponse<InviteLinkResponse>

    @POST("conversations/join")
    suspend fun joinViaInvite(...): ApiResponse<JoinResponse>

    @GET("conversations/{conversationId}/members")
    suspend fun getGroupMembers(...): ApiResponse<MembersListResponse>
}
```

### 7.4 DTOs (Moshi Serializers)

All request/response DTOs match the JSON schemas defined in `API_ENDPOINTS.md`. Key examples:

```kotlin
// Request DTOs
@JsonClass(generateAdapter = true)
data class SendOtpRequest(
    val phone_number: String,
    val channel: String = "sms"
)

@JsonClass(generateAdapter = true)
data class OtpVerifyRequest(
    val otp_request_id: String,
    val otp_code: String,
    val device_info: DeviceInfo
)

@JsonClass(generateAdapter = true)
data class SendMessageRequest(
    val body: String? = null,
    val mime_type: String? = null,
    val media_url: String? = null,
    val reply_to_message_id: String? = null
)

// Response DTOs
@JsonClass(generateAdapter = true)
data class ApiResponse<T>(
    val success: Boolean,
    val data: T? = null,
    val error: ApiError? = null,
    val meta: Meta? = null
)

@JsonClass(generateAdapter = true)
data class AuthResponse(
    val access_token: String,
    val refresh_token: String,
    val token_expiry: String,
    val user: AuthUser
)

@JsonClass(generateAdapter = true)
data class AuthUser(
    val id: String,
    val phone_number: String,
    val display_name: String?,
    val is_new_user: Boolean,
    val profile_complete: Boolean
)
```

---

## 8. Real-Time Messaging

### 8.1 WebSocket Connection Lifecycle

```
App Launched
    │
    ├─ Has valid access token? ── No ──► Go to Login Screen
    │       │ Yes
    │       ▼
    │  Generate clientId (UUID v4)
    │  Fetch short-lived socket token from POST /auth/me
    │       ▼
    │  io.socket.SocketIO.connect("wss://api.apichat.app/ws?token=<jwt>&clientId=<uuid>")
    │       ▼
    │  Connection Opened
    │       │
    │       ├── Receive welcome payload { serverTime, heartbeatInterval, capabilities }
    │       ├── Subscribe to all known conversation rooms
    │       │   emit("subscribe:{conversationId}" × N)
    │       ├── Receive subscribed ack + last 20 messages per room
    │       └── Start heartbeat ping/pong loop
    │
    │  App Goes To Background
    │       │
    │       ├── Pause heartbeat pings (OS may kill connection)
    │       ├── Keep connection alive with minimal pings
    │       └── Rely on FCM for push notifications when offline
    │
    │  App Returns To Foreground
    │       │
    │       ├── Check connection state
    │       ├── If disconnected: reconnect with new clientId
    │       ├── Resubscribe to all rooms
    │       └── Replay pending messages from local queue
    │
    │  Connection Lost (network drop)
    │       │
    │       ├── Socket.IO auto-reconnect with exponential backoff:
    │       │     Attempt 1: 1s ± jitter
    │       │     Attempt 2: 2s ± jitter
    │       │     Attempt 3: 4s ± jitter
    │       │     ...cap at 30s
    │       ├── While disconnected: buffer new messages in IndexedDB-like Room table
    │       └── On reconnect: flush buffered messages, acknowledge missing ones
    │
    │  Auth Expired (server sends auth_expired)
    │       │
    │       ├── Refresh JWT via POST /auth/token/refresh
    │       ├── Reconnect with new token
    │       └── If refresh fails: force logout
```

### 8.2 SocketIOManager Implementation

```kotlin
class SocketIOManager @Inject constructor(
    private val tokenProvider: TokenProvider,
    private val dispatcher: DispatcherProvider
) {
    private var socket: Socket? = null
    private val eventListeners = ConcurrentHashMap<String, List<(.socket.Event) -> Unit>>()
    private val roomSubscriptions = mutableSetOf<String>()

    fun initialize() {
        val baseUrl = Http.parse(BuildConfig.WS_BASE_URL)
        socket = IO.socket(baseUrl.toString())

        socket?.on(Socket.EVENT_CONNECT) { args ->
            emitSubscriptions()
            startHeartbeat()
        }

        socket?.on(Socket.EVENT_DISCONNECT) {
            stopHeartbeat()
        }

        // Map all known event types
        for (event in SocketEventType.values()) {
            socket?.on(event.fullName) { args ->
                handleServerEvent(event, args)
            }
        }

        socket?.connect()
    }

    fun subscribeToChat(conversationId: String) {
        roomSubscriptions.add(conversationId)
        socket?.emit("subscribe:$conversationId")
    }

    fun unsubscribeFromChat(conversationId: String) {
        roomSubscriptions.remove(conversationId)
        socket?.emit("unsubscribe:$conversationId")
    }

    fun sendMessage(conversationId: String, content: String, mimeType: String? = null) {
        val idempotencyKey = generateIdempotencyKey()
        socket?.emit("message:new", mapOf(
            "chatId" to conversationId,
            "content" to content,
            "messageType" to if (mimeType != null) "media" else "text",
            "mimeType" to mimeType,
            "idempotencyKey" to idempotencyKey
        ))
    }

    fun sendTypingStart(conversationId: String) {
        socket?.emit("typing:start", mapOf("chatId" to conversationId))
    }

    fun sendTypingStop(conversationId: String) {
        socket?.emit("typing:stop", mapOf("chatId" to conversationId))
    }

    fun disconnect() {
        socket?.disconnect()
    }

    private fun emitSubscriptions() {
        for (chatId in roomSubscriptions) {
            socket?.emit("subscribe:$chatId")
        }
    }

    private fun startHeartbeat() {
        // Emit ping every 25s (leaving 5s margin for pong response within 30s interval)
        heartbeatHandler.postDelayed(object : Runnable {
            override fun run() {
                socket?.emit("ping")
                heartbeatHandler.postDelayed(this, 25000)
            }
        }, 25000)
    }

    private fun stopHeartbeat() {
        heartbeatHandler.removeCallbacksAndMessages(null)
    }

    private fun handleServerEvent(type: SocketEventType, args: Array<Any>) {
        val payload = if (args.isNotEmpty() && args[0] is JSONObject) args[0] as JSONObject
        else return

        viewModelScope.launch(dispatcher.io) {
            when (type) {
                SocketEventType.MESSAGE_NEW -> parseMessageNew(payload)?.let { onNewMessage(it) }
                SocketEventType.MESSAGE_SENT -> parseMessageSent(payload)?.let { onMessageSent(it) }
                SocketEventType.MESSAGE_READ -> parseMessageRead(payload)?.let { onMessageRead(it) }
                SocketEventType.TYPING_START -> parseTypingStart(payload)?.let { onTypingStarted(it) }
                SocketEventType.TYPING_STOP -> parseTypingStop(payload)?.let { onTypingStopped(it) }
                SocketEventType.PRESENCE_UPDATE -> parsePresenceUpdate(payload)?.let { onPresenceUpdated(it) }
                SocketEventType.AUTH_EXPIRED -> handleAuthExpired()
                else -> {}
            }
        }
    }
}

enum class SocketEventType(val namespace: String, val action: String) {
    MESSAGE_NEW("message", "new"),
    MESSAGE_SENT("message", "sent"),
    MESSAGE_DELIVERED("message", "delivered"),
    MESSAGE_READ("message", "read"),
    MESSAGE_EDITED("message", "edited"),
    MESSAGE_DELETED("message", "deleted"),
    REACTION_ADDED("reaction", "added"),
    REACTION_REMOVED("reaction", "removed"),
    TYPING_START("typing", "start"),
    TYPING_STOP("typing", "stop"),
    PRESENCE_UPDATE("presence", "update"),
    USER_JOINED("user", "joined"),
    USER_LEFT("user", "left"),
    MEMBER_ADDED("member", "added"),
    MEMBER_REMOVED("member", "removed"),
    SUBSCRIBED("subscribed", ""),
    AUTH_EXPIRED("auth_expired", ""),
    WELCOME("welcome", "");

    val fullName: String get() = "${namespace}:${action}"
}
```

### 8.3 Offline Message Queue

When WebSocket is unavailable, messages are stored locally:

```kotlin
@Entity(tableName = "outbox_messages")
data class OutboxMessageEntity(
    @PrimaryKey val queueId: String,
    val conversationId: String,
    val body: String,
    val mimeType: String? = null,
    val mediaUrl: String? = null,
    val replyToMessageId: String? = null,
    val idempotencyKey: String,
    val createdAt: Long,
    val retries: Int = 0
)

@Dao
interface OutboxDao {
    @Query("SELECT * FROM outbox_messages WHERE retries < 5 ORDER BY createdAt ASC")
    fun observePendingMessages(): Flow<List<OutboxMessageEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertOutboxMessage(entity: OutboxMessageEntity)

    @Delete
    suspend fun deleteOutboxMessage(entity: OutboxMessageEntity)
}
```

The `OutboxProcessor` coroutine watches the queue and replays messages when `SocketIOManager` reconnects.

### 8.4 Online Presence Tracking

```
Client Perspective:
- Socket welcome payload includes `capabilities` array listing supported features
- Server broadcasts `presence:update` events with user ID, status (online/offline), lastSeen
- Chat list shows green dot when `is_online = true` and `last_seen` is within 2 minutes
- Offline users show grey dot or relative time ("seen 5 min ago")

Client Updates Own Presence:
- On app foreground: emit presence status update
- On app background: let timeout expire naturally (server marks offline after 3 missed pongs)
- On WebSocket connect: broadcast presence change

Display Logic:
- lastSeen < 2 min AND status = online → "● online" (green dot)
- lastSeen 2 min – 24h → "seen X min/hour ago" (grey text)
- lastSeen > 24h OR not connected → offline (no dot or grey dot per spec)
```

### 8.5 Read Receipt Flow

```
1. User opens ChatDetailScreen → ViewModel subscribes to room
2. All messages in view marked as read via POST /messages/read-all or individual WS events
3. For each new message received via WS, send `message:read` event back
4. Sender receives `message:read` event → updates bubble from ✓✓ to ✓✓ (blue)
5. Chat list updates unread_count from WebSocket `conversation.updated` events
6. Badge clears from chat list card when user enters that conversation
```

---

## 9. Authentication Flow

### 9.1 Complete Authentication Sequence

```
┌──────────────┐     ┌──────────────┐     ┌────────────────┐     ┌──────────────┐
│   User Open   │     │ Enter Phone  │     │  Receives SMS  │     │  Enters OTP  │
│   App         │────▶│ Number       │────▶│  OTP Code      │────▶│  Digits      │
└──────────────┘     └──────────────┘     └────────────────┘     └───────┬──────┘
                                                                        │
                                                          ┌───────────▼───────────┐
                                                          │  OTP Verified          │
                                                          │  Tokens Issued         │
                                                          │  Session Created       │
                                                          └───────┬───────┬───────┘
                                                                  │       │
                                        ┌─────────────────────────┘       │
                                        ▼                                 ▼
                              ┌──────────────────┐          ┌──────────────────┐
                              │ Store Tokens     │          │ Is New User?     │
                              │ (EncryptedPref)  │          └──────┬───────────┘
                              │ Register FCM     │                 │ Yes
                              │ Connect WS       │                 ▼
                              └──────────────────┘     ┌──────────────────┐
                                                       │ Complete Profile │
                                                       │ (Name, Avatar)   │
                                                       └──────────────────┘
                                                                 │
                                                                 ▼
                                                    ┌──────────────────┐
                                                    │ Navigate to      │
                                                    │ Chat List        │
                                                    └──────────────────┘
```

### 9.2 Token Management

```kotlin
class TokenStore @Inject constructor(
    private val context: Context,
    @Named("IoDispatcher") private val dispatcher: DispatcherProvider
) {
    companion object {
        const val PREFS_NAME = "apichat_tokens"
        const val KEY_ACCESS_TOKEN = "access_token"
        const val KEY_REFRESH_TOKEN = "refresh_token"
        const val KEY_USER_ID = "user_id"
        const val KEY_PHONE_NUMBER = "phone_number"
    }

    // EncryptedSharedPreferences for security
    private val securePrefs = EncryptedSharedPreferences.create(
        context, PREFS_NAME,
        MasterKeys.alwaysTrueMasterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )

    fun saveAccessToken(token: String) {
        securePrefs.edit().putString(KEY_ACCESS_TOKEN, token).apply()
    }

    fun getAccessToken(): String? = securePrefs.getString(KEY_ACCESS_TOKEN, null)

    fun saveRefreshToken(token: String) {
        securePrefs.edit().putString(KEY_REFRESH_TOKEN, token).apply()
    }

    fun getRefreshToken(): String? = securePrefs.getString(KEY_REFRESH_TOKEN, null)

    fun saveUser(userId: String, phoneNumber: String) {
        securePrefs.edit()
            .putString(KEY_USER_ID, userId)
            .putString(KEY_PHONE_NUMBER, phoneNumber)
            .apply()
    }

    fun getCurrentUserId(): String? = securePrefs.getString(KEY_USER_ID, null)

    fun clearAll() {
        securePrefs.edit().clear().apply()
    }
}
```

### 9.3 Token Refresh Strategy

Access tokens expire every 15 minutes. Refresh strategy:

```kotlin
// Two-tier approach: proactive + reactive refresh
class TokenRefresher @Inject constructor(
    private val apiService: ApiService,
    private val tokenStore: TokenStore
) {

    // Proactive: check expiry before each authenticated request
    suspend fun ensureValidAccessToken(): String {
        val stored = tokenStore.getAccessToken()
        if (stored != null && !isTokenExpiringSoon(stored)) {
            return stored
        }
        // Refresh synchronously
        return refreshAccessToken()
    }

    private suspend fun refreshAccessToken(): String {
        val refresh = tokenStore.getRefreshToken()
            ?: throw IllegalStateException("No refresh token available")

        val response = apiService.refreshToken("Bearer $refresh", RefreshTokenRequest("device-fingerprint"))
        if (response.success && response.data != null) {
            tokenStore.saveAccessToken(response.data.access_token)
            tokenStore.saveRefreshToken(response.data.refresh_token)
            return response.data.access_token
        }
        throw AuthException("Token refresh failed")
    }

    private fun isTokenExpiringSoon(token: String): Boolean {
        // Decode JWT payload, check exp claim against current time - 5min threshold
        ...
    }
}
```

### 9.4 OkHttp Auth Interceptor

```kotlin
class AuthInterceptor @Inject constructor(
    private val tokenStore: TokenStore,
    private val tokenRefresher: TokenRefresher
) : okhttp3.Interceptor {

    override fun intercept(chain: Interceptor.Chain): okhttp3.Response {
        var request = chain.request()

        // Attach access token
        val accessToken = tokenStore.getAccessToken()
        if (!accessToken.isNullOrEmpty()) {
            request = request.newBuilder()
                .header("Authorization", "Bearer $accessToken")
                .build()
        }

        var response = chain.proceed(request)

        // Handle 401 Unauthorized — try refreshing once
        if (response.code == 401) {
            response.close()
            try {
                val freshToken = tokenRefresher.ensureValidAccessToken()
                request = request.newBuilder()
                    .header("Authorization", "Bearer $freshToken")
                    .build()
                response = chain.proceed(request)
            } catch (e: AuthException) {
                // Force logout
                tokenStore.clearAll()
                throw AuthException("Session expired. Please log in again.")
            }
        }

        return response
    }
}
```

---

## 10. Error Handling & UX

### 10.1 Resource Result Pattern

```kotlin
sealed interface Resource<out T> {
    data class Success<T>(val data: T) : Resource<T>
    data class Error(val message: String, val code: String? = null) : Resource<Nothing>
    data object Loading : Resource<Nothing>
}

// Extension for convenient consumption in ViewModel
inline fun <T> Resource<T>.getOrElseOrThrow(): T = when (this) {
    is Resource.Success -> data
    is Resource.Error -> throw RuntimeException(message)
    Resource.Loading -> throw RuntimeException("Cannot unwrap Loading")
}
```

### 10.2 UI Error States

| Scenario | Visual Indicator | User Action |
|----------|-----------------|-------------|
| Empty chat list | `EmptyState` composable with illustration + "No conversations yet" | Tap to search for users |
| Network unreachable | Banner at top of screen: "No internet connection" + red dot | Auto-retries; user sees banner until connected |
| API error (4xx) | Snackbar at bottom with error message + "Retry" button | Tap retry for same request |
| API error (5xx) | Generic "Something went wrong" snackbar | Auto-dismisses after 4s |
| Auth expired | Toast + auto-redirect to login screen | Log in again |
| Image upload fails | Red exclamation on bubble; tap to retry | Tap shows retry progress |
| WebSocket disconnected | Quiet background reconnection; no UI disruption unless persistent > 30s | User unaware unless issue persists |
| Permission denied (camera/storage) | Dialog explaining why permission is needed + "Grant" button | User grants or denies; app degrades gracefully |

### 10.3 Loading Patterns

| Context | Loader Style | Duration |
|---------|-------------|----------|
| Screen initial load (first frame) | Shimmer skeleton on chat cards | Until data ready |
| Message load (pagination) | Circular spinner at top of message list | 1–3 typical |
| Send message (optimistic) | Pending spinner overlay on bubble | Until WS ack or REST fallback |
| Image upload | Progress ring over thumbnail placeholder | Depends on bandwidth |
| OTP verification | Full-screen indeterminate progress | 1–3 seconds |

### 10.4 Skeleton/Shimmer Design

```kotlin
@Composable
fun ChatListSkeleton() {
    val shimmer = rememberShimmerColor()  // from Accompanist or custom

    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        // Shimmer header bar
        Box(modifier = Modifier.size(width = 120.dp, height = 28.dp)
            .shimmer(shimmer)).background(Color(0xFF111B21), RoundedCornerShape(4.dp))

        // Shimmer search bar
        Box(modifier = Modifier.fillMaxWidth().size(height = 40.dp).padding(top = 12.dp)
            .shimmer(shimmer)).background(Color(0xFF1C262E), RoundedCornerShape(24.dp))

        // Shimmer chat cards
        repeat(8) {
            Spacer(modifier = Modifier.height(16.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                // Avatar skeleton
                Box(modifier = Modifier.size(56.dp).shimmer(shimmer))
                    .background(Color(0xFF111B21), CircleShape)
                Spacer(modifier = Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    // Name skeleton
                    Box(modifier = Modifier.size(width = 140.dp, height = 16.dp).shimmer(shimmer))
                        .background(Color(0xFF111B21), RoundedCornerShape(2.dp))
                    Spacer(modifier = Modifier.height(8.dp))
                    // Preview skeleton
                    Box(modifier = Modifier.size(width = 200.dp, height = 14.dp).shimmer(shimmer))
                        .background(Color(0xFF111B21), RoundedCornerShape(2.dp))
                }
                // Time skeleton
                Box(modifier = Modifier.size(width = 40.dp, height = 12.dp).shimmer(shimmer))
                    .background(Color(0xFF111B21), RoundedCornerShape(2.dp))
            }
        }
    }
}
```

---

## 11. Testing Strategy

### 11.1 Unit Tests (JUnit 5 + MockK)

Test every ViewModel, Repository, UseCase, and utility class.

```kotlin
class ChatListViewModelTest {
    private lateinit var viewModel: ChatListViewModel
    private val mockRepository = mockk<ChatRepository>()

    @BeforeEach
    fun setUp() {
        viewModel = ChatListViewModel(mockRepository, mockk(), SavedStateHandle())
    }

    @Test
    fun `loadConversations success updates state`() = runTest {
        val testChats = listOf(chatSummary("c1"), chatSummary("c2"))
        coEvery { mockRepository.getConversations() } returns flowOf(Resource.Success(testChats))

        viewModel.state.test {
            awaitItem()
            val second = awaitItem()
            assertEquals(0L, second.loadingState)  // Not loading
            assertEquals(testChats, second.chats)
        }
    }

    @Test
    fun `loadConversations error shows snackbar`() = runTest {
        coEvery { mockRepository.getConversations() } returns flowOf(Resource.Error("Network error"))

        viewModel.state.test {
            skipItems(1)
            val state = awaitItem()
            assertTrue(state.snackbarMessage.contains("Network"))
        }
    }
}
```

### 11.2 Integration Tests

Test Room database operations with actual DAOs.

```kotlin
@get:Rule
val roomTestRule = RoomTestUtil.getRoomTestRule(AppDatabase::class.java)

@Test
fun `insertMessages stores and retrieves correctly`() {
    val msgs = listOf(
        MessageEntity("m1", "c1", "Hello", senderId = "u1", createdAt = System.currentTimeMillis()),
        MessageEntity("m2", "c1", "Hi!", senderId = "u2", createdAt = System.currentTimeMillis() + 1000)
    )
    roomTestRule.database.messageDao().insertMessages(msgs)

    val retrieved = roomTestRule.database.messageDao().observeMessages("c1").value
    assertEquals(2, retrieved.size)
    assertEquals("Hello", retrieved[0].body)
}
```

### 11.3 UI Tests (Compose Testing)

```kotlin
@get:Rule
var composeTestRule = ComposeRule.create()

@Test
fun `login screen shows phone input initially`() {
    composeTestRule.setContent {
        ApichatTheme {
            LoginScreen(viewModel = fakeLoginViewModel(), onLoginSuccess = {})
        }
    }

    // Assert phone input exists
    composeTestRule.onNodeWithContentDescription("Enter mobile number")
        .assert(hasFocus())

    // Type a number
    composeTestRule.onNodeWithText("Enter mobile number").performTextInput("+919876543210")

    // Verify phone number appears in field
    composeTestRule.onNodeWithText("+919876543210").assert_exists()

    // Tap Get OTP
    composeTestRule.onNodeWithText("Get OTP").click()
}
```

### 11.4 Test Coverage Targets

| Layer | Target Coverage | Tool |
|-------|----------------|------|
| Domain (UseCases, Models) | 90%+ | JUnit 5 + MockK |
| Data (Repositories, DAOs) | 85%+ | JUnit 5 + MockK + Room testing |
| Presentation (ViewModels) | 85%+ | JUnit 5 + kotlinx.coroutines.test |
| UI (Composables) | 70%+ | androidx.compose.ui:ui-test-junit4 |
| Network (API parsing) | 90%+ | JUnit 5 + inline JSON fixtures |
| End-to-end (instrumented) | Key flows | Espresso + Compose Testing |

---

## 12. Build Configuration

### 12.1 Project-Level build.gradle.kts

```kotlin
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.hilt) apply false
    alias(libs.plugins.ksp) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.google.services) apply false
    alias(libs.plugins.firebase.crashlytics) apply false
}
```

### 12.2 App-Level build.gradle.kts (Key Sections)

```kotlin
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.devtools.ksp")
    id("dagger.hilt.android.plugin")
    id("com.google.gms.google-services")
    id("com.google.firebase.crashlytics")
}

android {
    namespace = "app.apichat"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.apichat"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables.useSupportLibrary = true

        buildConfigField("String", "API_BASE_URL", "\"https://api.apichat.app/v1\"")
        buildConfigField("String", "WS_BASE_URL", "\"https://api.apichat.app\"")
        buildConfigField("boolean", "DEBUG_MODE", "true")
    }

    signingConfigs {
        create("release") {
            storeFile = file("../keystore.jks")
            storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
            keyAlias = System.getenv("KEY_ALIAS") ?: ""
            keyPassword = System.getenv("KEY_PASSWORD") ?: ""
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("release")
            buildConfigField("boolean", "DEBUG_MODE", "false")
        }
        debug {
            isMinifyEnabled = false
            applicationIdSuffix = ".debug"
            isDebuggable = true
            buildConfigField("boolean", "DEBUG_MODE", "true")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.15"
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    // ... (as listed in Section 3.1)
}
```

### 12.3 proguard-rules.pro

```proguard
# Retrofit + Moshi
-keepattributes Signature, InnerClasses, EnclosingMethod
-keep class com.example.apichat.data.remote.dto.** { *; }
-keepclassmembers class com.example.apichat.data.remote.dto.** {
    <fields>;
}

# Hilt
-dontwarn com.example.apichat.Dependencies_
-keep class dagger.hilt.** { *; }
-keep class com.example.apichat.**_HiltModules.* { *; }

# Coroutines
-keepclassmembers,allowObfuscation,allowDeadCode class * extends kotlinx.coroutines.internal.CoroutineStackFrame {
    public synchronized protected int unravelAndReturn();
}

# OKHTTP
-keep class okhttp3.{*}{*; }
-dontwarn okio.**
```

### 12.4 AndroidManifest.xml

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res-auto">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <!-- Camera -->
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />
    <uses-permission android:name="android.permission.CAMERA" />

    <!-- Microphone for voice notes -->
    <uses-permission android:name="android.permission.RECORD_AUDIO" />

    <!-- Storage (for selecting images/documents) -->
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />

    <application
        android:name=".ApichatApplication"
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/Theme.Apichat"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".ui.MainActivity"
            android:exported="true"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
            <!-- Deep link for invite links -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="apichat" android:host="join" />
            </intent-filter>
        </activity>

        <!-- Firebase Cloud Messaging -->
        <service
            android:name=".service.ApichatFirebaseMessagingService"
            android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>

        <!-- Crashlytics non-analytics flag (optional) -->
        <meta-data
            android:name="firebase_crashlytics_collection_enabled"
            android:value="true" />

    </application>
</manifest>
```

---

## 13. Development Setup

### 13.1 Prerequisites Checklist

```bash
# Required Software
- Java 17 JDK (or newer)
  Windows: choco install openjdk17
- Android Studio Hedgehog (2023.1.1) or newer
- Android SDK 36 (API level 36)
- Android SDK Build Tools 35.0.0
- Android Emulator system image: arm64-v8a or x86_64, API 36
- Git
- Node.js 20+ (for testing against backend)

# Android Studio Configuration
1. File → Settings → Appearance & Behavior → System Settings → Android SDK
   - Ensure SDK Platform API 36, SDK Tools: Android SDK Build-Tools 35.0.0,
     Intel HAXM / Windows Hypervisor Platform are installed
2. AVD Manager → Create Virtual Device
   - Pixel 6 (or Pixel Tablet) → API 36 → Finish
3. Install additional packages if prompted
```

### 13.2 Repository Setup

```bash
# Clone the project
cd D:\PROJECTS\APICHAT
git clone https://github.com/<owner>/apichat-android.git
cd apichat-android

# Sync with Gradle (Open in Android Studio)
# File → Open → select the project root directory
# Wait for Gradle sync to complete

# Configure API base URL in local.properties or gradle.properties:
# API_BASE_URL=https://api.apichat.app/v1
# WS_BASE_URL=https://api.apichat.app
```

### 13.3 First Run

```bash
# Option A: From Android Studio
# 1. Select the 'debug' build variant
# 2. Select the emulator or connected device
# 3. Click Run (Shift+F10)

# Option B: From CLI
./gradlew assembleDebug    # Build debug APK
./gradlew installDebug     # Install on connected device/emulator
```

### 13.4 Environment Variables Setup

Create `local.properties` at project root:

```properties
sdk.dir=C:\\Users\\KAVIN SHARMA\\AppData\\Local\\Android\\Sdk
API_BASE_URL=https://api.apichat.app/v1
WS_BASE_URL=wss://api.apichat.app
```

Or inject via `gradle.properties`:

```properties
systemProp.API_BASE_URL=https://api.apichat.app/v1
systemProp.WS_BASE_URL=wss://api.apichat.app
```

### 13.5 Building for Release

```bash
# 1. Create keystore
keytool -genkeypair -v -keystore apichat-release.keystore \
    -storetype JKS -keyalg RSA -keysize 2048 -validity 10000 \
    -alias apichat-release

# 2. Set environment variables
$env:KEYSTORE_PASSWORD="your-password"
$env:KEY_ALIAS="apichat-release"
$env:KEY_PASSWORD="your-password"

# 3. Build release
.\gradlew assembleRelease

# Output: app/build/outputs/apk/release/app-release.apk
```

---

## 14. Code Examples

### 14.1 Sending a Text Message

```kotlin
// In ChatDetailViewModel.kt
fun sendMessage(text: String, conversationId: String) {
    if (text.isBlank()) return

    // Optimistic: create local message immediately for instant UI feedback
    val localMsg = Message(
        id = generateUuid(),
        conversationId = conversationId,
        body = text,
        status = MessageStatus.PENDING,
        senderId = currentUserId.value,
        createdAt = System.currentTimeMillis()
    )
    _messages.update { it + localMsg }

    // Send via WebSocket (primary path)
    viewModelScope.launch {
        socketIOManager.sendMessage(conversationId, text)

        // If WS ack not received within timeout, fall back to REST
        withTimeoutOrNull(5000) {
            awaitWsAck(localMsg.id)
        } ?: run {
            // Fallback: REST API
            apiService.sendMessage(
                token = "Bearer ${tokenStore.getAccessToken()}",
                conversationId = conversationId,
                request = SendMessageRequest(body = text)
            ).onSuccess { resp ->
                _messages.update { msgs ->
                    msgs.map { if (it.id == localMsg.id) it.copy(id = resp.data!!.id, status = MessageStatus.SENT) else it }
                }
            }.onFailure {
                _messages.update { msgs ->
                    msgs.map { if (it.id == localMsg.id) it.copy(status = MessageStatus.FAILED) else it }
                }
                // Enqueue for retry later
                outboxDao.insertOutboxMessage(OutboxMessageEntity(
                    queueId = generateUuid(), conversationId = conversationId,
                    body = text, idempotencyKey = generateIdempotencyKey(),
                    createdAt = System.currentTimeMillis()
                ))
            }
        }
    }
}
```

### 14.2 Receiving a Real-Time Message

```kotlin
// In ChatDetailScreen.kt — the composable observes messages
@OptIn(ExperimentalLifecycleComposeApi::class)
@Composable
fun ChatDetailScreen(viewModel: ChatDetailViewModel, conversationId: String) {
    val uiState by viewModel.state.collectAsStateWithLifecycle()
    val lazyListState = rememberLazyListState()

    // Auto-scroll to bottom on new messages
   LaunchedEffect(uiState.messages.size) {
        if (uiState.messages.isNotEmpty()) {
            lazyListState.animateScrollToItem(uiState.messages.lastIndex)
        }
    }

    // Observe typing indicators
    val isTyping by viewModel.isTyping.collectAsStateWithLifecycle()

    // Message list
    LazyColumn(
        state = lazyListState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        // Date separator items inserted between days

        items(uiState.messages, key = { it.id }) { message ->
            val isOwn = message.senderId == viewModel.currentUserId.value
            ChatBubble(
                message = message,
                isOwnMessage = isOwn,
                onClick = { /* preview image / show reply context */ },
                onLongPress = { /* context menu */ }
            )
        }

        // Typing indicator appears at bottom when other user is typing
        if (isTyping) {
            item {
                TypingIndicator(displayName = uiState.participantName ?: "Someone")
            }
        }
    }

    // Input bar sticks at bottom
    MessageInputBar(
        onSend = { text -> viewModel.sendMessage(text, conversationId) },
        onAttachClick = { /* open attachment picker */ },
        onVoiceRecord = { duration -> viewModel.sendVoiceNote(uri, duration) }
    )
}
```

### 14.3 Uploading an Image via Presigned URL Flow

```kotlin
// In MessageRepository.kt — domain layer
suspend fun uploadImage(conversationId: String, imageUri: Uri): Result<Message> {
    return try {
        val context = appContext.contentResolver
        val inputStream = context.openInputStream(imageUri)
        val originalBytes = inputStream.readBytes()

        // Compress on client: resize to max 1200px, convert to WebP at 75% quality
        val compressedBytes = compressImage(originalBytes, maxWidthPx = 1200, qualityPercent = 75)

        // Step 1: Get presigned upload URL
        val uploadUrlResp = apiService.getUploadUrl(
            token = "Bearer ${tokenStore.getAccessToken()}",
            request = UploadUrlRequest(
                file_name = "image_${System.currentTimeMillis()}.webp",
                mime_type = "image/webp",
                file_size_bytes = compressedBytes.size.toLong(),
                conversation_id = conversationId,
                media_category = "image"
            )
        )

        // Step 2: PUT file directly to R2
        val putResult = httpClient.put(uploadUrlResp.data!!.upload_url, compressedBytes)
        if (!putResult.isSuccessful) throw IOException("R2 upload failed: ${putResult.code}")

        // Step 3: Confirm upload with backend
        val confirmResp = apiService.confirmUpload(
            token = "Bearer ${tokenStore.getAccessToken()}",
            request = UploadConfirmRequest(
                media_key = uploadUrlResp.data!!.media_key,
                mime_type = "image/webp",
                file_size_bytes = compressedBytes.size.toLong(),
                conversation_id = conversationId,
                caption = null  // or allow user-provided caption
            )
        )

        MessageResponseWithData(confirmResp.data!!)

    } catch (e: Exception) {
        Result.failure(e)
    }
}

private fun compressImage(bytes: ByteArray, maxWidthPx: Int, qualityPercent: Int): ByteArray {
    val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
    val scaledBitmap = Bitmap.createScaledBitmap(
        bitmap,
        min(bitmap.width, maxWidthPx),
        (bitmap.height * min(bitmap.width, maxWidthPx).toFloat() / bitmap.width).toInt(),
        true
    )

    val baos = ByteArrayOutputStream()
    scaledBitmap.compress(Bitmap.CompressFormat.WEBP, qualityPercent, baos)
    return baos.toByteArray()
}
```

### 14.4 FCM Push Notification Handling

```kotlin
// service/ApichatFirebaseMessagingService.kt
class ApichatFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        // Register token with backend
        viewModelScope.launch {
            apiService.registerPushToken(
                token = "Bearer ${tokenStore.getAccessToken()}",
                request = PushTokenRequest(
                    platform = "android",
                    push_token = token,
                    device_model = Build.MODEL,
                    os_version = Build.VERSION.RELEASE
                )
            )
        }
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)

        if (remoteMessage.notification != null) {
            val notification = remoteMessage.notification!!
            val channelId = "apichat_messages"

            val intent = Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
                putExtra("deepleink_conversation_id", remoteMessage.data["conversation_id"])
            }

            val pendingIntent = PendingIntent.getActivity(
                this, 0, intent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )

            val builder = NotificationCompat.Builder(this, channelId)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(notification.title)
                .setContentText(notification.body)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            with(NotificationManagerCompat.from(this)) {
                notify(remoteMessage.messageId.hashCode(), builder.build())
            }
        }

        // Handle data-only messages (custom payload)
        remoteMessage.data.forEach { (key, value) ->
            Log.d("FCM", "Data: $key = $value")
        }
    }
}
```

### 14.5 Complete ViewModel → Screen Interaction Cycle

```kotlin
// ViewModel exposing clean state
class ChatDetailViewModel @Inject constructor(
    private val messageRepository: MessageRepository,
    private val userIdProvider: UserIdProvider
) : ViewModel() {

    private val _uiState = MutableStateFlow(ChatDetailUiState())
    val uiState: StateFlow<ChatDetailUiState> = _uiState

    private val _snackbarEvents = Channel<String>(Channel.BUFFERED)
    val snackbarEvents: Flow<String> = _snackbarEvents.receiveAsFlow()

    val currentUserId: StateFlow<String?> = userIdProvider.userId

    private var conversationId: String = ""

    fun initialize(convId: String) {
        conversationId = convId
        viewModelScope.launch {
            messageRepository.loadMessages(convId, limit = 50).collect { result ->
                _uiState.update { state ->
                    when (result) {
                        is Resource.Success -> state.copy(
                            messages = result.data.orEmpty().reversed(),
                            isLoading = false
                        )
                        is Resource.Error -> state.copy(
                            error = result.message,
                            isLoading = false
                        )
                        Resource.Loading -> state.copy(isLoading = true)
                    }
                }
            }
        }
    }

    fun sendTypingStart() {
        socketIOManager.sendTypingStart(conversationId)
    }

    fun sendTypingStop() {
        socketIOManager.sendTypingStop(conversationId)
    }

    fun sendMessage(text: String) {
        // ... see example 14.1
    }
}

// Screen consuming it
@Composable
fun ChatDetailScreen(viewModel: ChatDetailViewModel, conversationId: String) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()

    LaunchedEffect(conversationId) { viewModel.initialize(conversationId) }

    // Collect snackbar events
    LaunchedEffect(Unit) {
        viewModel.snackbarEvents.collect { msg ->
            // Show snackbar via SnackBarHostState
        }
    }

    if (uiState.isLoading && uiState.messages.isEmpty()) {
        ChatListSkeleton()
        return
    }

    // ... render message list and input bar (see example 14.2)
}
```

---

## Appendix A: Quick Reference — API Endpoint Checklist for Android

| # | Endpoint | Method | Purpose | Auth |
|---|----------|--------|---------|------|
| 1 | `/auth/otp/send` | POST | Send OTP | No |
| 2 | `/auth/otp/verify` | POST | Verify OTP | No |
| 3 | `/auth/otp/resend` | POST | Resend OTP | No |
| 4 | `/auth/token/refresh` | POST | Refresh JWT | Refresh token |
| 5 | `/auth/logout` | POST | Logout | Access token |
| 6 | `/auth/me` | GET | Get current user | Access token |
| 7 | `/auth/push-token` | POST | Register FCM token | Access token |
| 8 | `/chats` | GET | List conversations | Access token |
| 9 | `/conversations` | POST | Create DM/group | Access token |
| 10 | `/conversations/{id}` | GET | Get conversation + messages | Access token |
| 11 | `/conversations/{id}/search` | GET | Search messages | Access token |
| 12 | `/conversations/{id}/pin` | PUT | Pin/unpin | Access token |
| 13 | `/conversations/{id}/mute` | PUT | Mute/unmute | Access token |
| 14 | `/conversations/{id}/archive` | PUT | Archive/unarchive | Access token |
| 15 | `/conversations/{id}/messages` | POST | Send message | Access token |
| 16 | `/conversations/{id}/media/upload-url` | POST | Get presigned URL | Access token |
| 17 | `/conversations/{id}/media/upload-confirm` | POST | Confirm media upload | Access token |
| 18 | `/messages/{id}` | PUT | Edit message | Access token |
| 19 | `/messages/{id}` | DELETE | Delete message | Access token |
| 20 | `/messages/{id}/reactions` | POST | Add reaction | Access token |
| 21 | `/messages/{id}/reactions` | DELETE | Remove reaction | Access token |
| 22 | `/messages/read-all` | POST | Mark all read | Access token |
| 23 | `/users/@me` | GET | Get profile | Access token |
| 24 | `/users/@me` | PUT | Update profile | Access token |
| 25 | `/users/@me/avatar` | POST | Upload avatar | Access token |
| 26 | `/users/@me/avatar` | DELETE | Delete avatar | Access token |
| 27 | `/users/@me/privacy` | PUT | Update privacy | Access token |
| 28 | `/users/@me/notifications` | GET/PUT | Manage notifications | Access token |
| 29 | `/users/search` | GET | Search users | Access token |
| 30 | `/users/{id}/block` | POST/DELETE | Block/unblock | Access token |
| 31 | `/conversations/{id}/members` | POST | Add group members | Access token |
| 32 | `/conversations/{id}/members` | GET | List group members | Access token |
| 33 | `/conversations/{id}/members/{uid}` | DELETE | Remove member | Access token |
| 34 | `/conversations/{id}/members/{uid}/role` | PUT | Promote/demote admin | Access token |
| 35 | `/conversations/{id}` | PUT | Update group settings | Access token |
| 36 | `/conversations/{id}/avatar` | POST | Upload group avatar | Access token |
| 37 | `/conversations/{id}/leave` | POST | Leave group | Access token |
| 38 | `/conversations/{id}/invite-link` | GET | Get invite link | Access token |
| 39 | `/conversations/{id}/invite-link/regenerate` | POST | Regenerate invite link | Access token |
| 40 | `/conversations/join` | POST | Join via invite link | Access token |

## Appendix B: File Upload Size Limits

| Asset Type | Max Size | Format | Process |
|-----------|----------|--------|---------|
| Avatar | 5 MB | JPEG, PNG, WebP | Direct multipart upload to `/users/@me/avatar` |
| Group avatar | 10 MB | JPEG, PNG, WebP | Direct multipart upload to conversation |
| Image messages | 10 MB | JPEG, PNG, WebP | Presigned URL → R2 → confirm |
| Documents | 25 MB | PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX | Presigned URL → R2 → confirm |
| Audio/Voice | 20 MB | MP3, WAV, OGG, M4A | Presigned URL → R2 → confirm |
| Video messages | 100 MB | MP4, WebP | Presigned URL → R2 → confirm |
| Text files | 5 MB | TXT, CSV, MD, JSON, XML | Presigned URL → R2 → confirm |
| Archives | 50 MB | ZIP, RAR, 7Z, TAR.GZ | Presigned URL → R2 → confirm |

## Appendix C: Screen Navigation Graph

```
┌───────────── LOGIN SCREEN ─────────────┐
│                                         │
│          LOGIN_FLOW                     │
│                                         │
├──────────── CHAT LIST SCREEN ──────────┤
│                                         │
│   ┌──────────────┐  ┌───────────────┐  │
│   │  Chat Detail │  │  Group Info   │  │
│   │      ────────┤  │      ────────┤  │
│   │               │  │               │  │
│   │  ┌──────────┐ │  │  ┌──────────┐│  │
│   │  │Video Call│ │  │  │Group     ││  │
│   │  │ Detail   │ │  │  │Members   ││  │
│   │  └──────────┘ │  │  └──────────┘│  │
│   └──────────────┘  └───────────────┘  │
│                                         │
├──────────── SETTINGS SCREEN ───────────┤
│                                         │
│   Account · Privacy · Notifications ·   │
│   Language · Theme · Blocked Users ·    │
│   Storage & Data · Help & Support       │
└─────────────────────────────────────────┘

Back stack behavior:
- Login → Chat List: back press does nothing (app exits)
- Chat List → Chat Detail: back returns to Chat List
- Chat Detail → Video Call: back returns to Chat Detail
- Chat List → Settings: back returns to Chat List
- Any detail screen → back → parent screen → Chat List → back → exit
```

## Appendix D: Key Design Decisions Summary

| Decision | Chosen Approach | Reason |
|----------|----------------|--------|
| REST vs WS for message send | WS primary, REST fallback | WS gives instant delivery; REST handles reconnection gaps |
| Push vs Poll for notifications | FCM push + WS combined | FCM wakes app from killed state; WS delivers when app is running |
| Image compression | Client-side Canvas before upload | Saves bandwidth (~70% reduction), reduces R2 costs |
| Avatar display | Coil with local cache + placeholder | Auto-manages memory, handles async loading, supports GIFs |
| State management | StateFlow in ViewModel + collectAsStateWithLifecycle in Compose | Reactive, lifecycle-aware, avoids recomposition leaks |
| Token storage | EncryptedSharedPreferences | Encrypts at rest; Android Keystore-backed encryption |
| Offline support | Room cache + outbox queue | Messages persist across restarts; auto-flush on reconnect |
| Dark/Light mode | Dark default with Material 3 dynamic theming | Matches reference screenshots; easily extendable |
| Permissions | Accompanist permissions + Activity Result API | Modern, non-blocking permission requests with rationale |

---

*This document is the definitive specification for the APICHAT Android application. Developers should cross-reference `API_ENDPOINTS.md` for endpoint specifics, `WEBSOCKET_ARCH.md` for protocol details, and `DB_SCHEMA.md` for the PostgreSQL schema mapping. All color values, dimensions, and animations are derived from the 8 reference screenshots provided.*
