# APICHAT — Build Prompts (v3, matching OpenRouter-style reference UI)

**Architecture**: The app calls AI APIs directly using the user's own API key. No backend server needed. All chat history is saved locally on the device (SQLite). On launch: show logo + provider card grid → add/enter API key \& base URL per provider → enter chat mode. Chat history stored in local mobile storage. Support import/export JSON file.

\---

## PROMPT 1 — Android Native App (Kotlin + Jetpack Compose)

```
Build an Android chat app called "APICHAT" in Kotlin with Jetpack Compose.
UI matches an OpenRouter-style AI model aggregator interface exactly.

REFERENCE UI PATTERNS (from screenshots):
- Left sidebar with sections: New Chat, Models, Server, Analytics, Create Image
- Provider card grid showing each provider with status badges (free/premium/trial)
- Bottom-sheet slide-up panel for model selection with search filter
- Model rows showing name | context window | speed indicator | status badge
- Analytics page showing request count, success rate, avg response time, tokens used
- Empty states with clear CTAs when no data exists
- Dark/light theme support throughout

CORE  \& FLOW:

===  ONBOARDING / PROVIDER SELECTION (first launch only) ===
- Full-screen intro with APICHAT logo (two overlapping speech bubbles in coral #E8604A and teal #1A8D7C)
- Tagline: "Connect any AI model. Your conversations stay on your device."
- Card grid of available providers, each card shows:
  • Provider icon/logo
  • Provider name
  • Number of supported models
  • Status badge: ✅ Free / 🟡 Trial / 🔒 Premium
  • Short description of free tier limits
- Also include "Custom" card for self-hosted endpoints
- Tap card → goes to that provider's configuration panel

===  PROVIDER CONFIGURATION (slide-up panel / dialog) ===
- Header with back button
- Fields for selected provider:
  • Base URL (pre-filled from provider selection; NVIDIA default = https://integrate.api.nvidia.com/v1)
  • API Key (masked input, stored securely in Android Keystore)
  • Model selector dropdown or free-text input
  • Optional system prompt template (editable)
- Buttons: "Save Configuration" (validates, saves, navigates to chat)
           "Test Connection" (pings endpoint, shows result toast)
- Note: "Key will be stored in secure keychain and sent only to the provider"

=== MAIN CHAT SCREEN (default after config) ===
- Layout: Left sidebar (collapsible) + Main content area
- Sidebar sections (expandable/collapsible):
  • New Chat (+ icon button)
  • Models (opens model selector)
  • Server (provider settings)
  • Analytics
  • Create Image (future feature placeholder)
- Main area header: hamburger menu (toggle sidebar) | current model name | settings gear
- Message list: user messages right-aligned (teal #1A8D7C), AI responses left-aligned (slate gray)
  • Each bubble shows timestamp below
  • Auto-scroll to newest message
  • Pull-to-refresh to reload conversation
- Input bar pinned to bottom (SafeArea-aware):
  • Multi-line text field with placeholder "What's on your mind?"
  • Send button (disabled while streaming, enabled when text present)
  • Stop button replaces send during active stream
- Empty state when no conversations: illustration + "Start your first chat" button

===  CONVERSATION LIST (sidebar or FAB triggers this) ===
- Search bar at top (filter by title/content)
- List cards showing: title (from first message), date, last message preview
- Swipe left on row → Delete with confirmation
- Long-press → Rename dialog
- Floating Action Button: "+ New Chat" → opens blank conversation
- When empty: friendly illustration + CTA text

===  MODEL SELECTOR BOTTOM SHEET ===
- Triggered by tapping model name in top bar OR Models section in sidebar
- Modal slides up from bottom (\~75% screen height)
- Search box at top to filter models by name
- Models grouped by provider sections with collapsible headers
- Each model row displays:
  • Model name (e.g., "meta/llama-3.1-8b-instruct")
  • Context window size badge
  • Speed indicator (fast/medium/slow)
  • Status badge: ✅ Ready (key configured) / 🟡 Free tier available / 🔒 Premium
  • Toggle switch to enable/disable provider
- Selected model highlighted with checkmark
- Close button or tap outside to dismiss

===  ANALYTICS PAGE ===
- Summary cards at top:
  • Total Requests (last 24h / 7d / 30d)
  • Success Rate (%)
  • Average Response Time (seconds)
  • Total Tokens Used (input/output breakdown)
- Request activity chart (simple line/bar chart by day)
- Failed requests counter
- Stopped/cancelled requests counter
- Note: "Up to 30 days of data. No prompts, replies or keys are recorded here."

===  SETTINGS / HAMBURGER MENU ===
Sections in hamburger drawer:
• Profile: avatar placeholder, app version, last sync
• Chat History: total conversations, total messages, Clear All button
• Data Management:
  - Export Conversations (JSON file download)
  - Import Conversations (file picker + merge into DB)
  - Import JSON schema validation with summary after import
• Provider Settings: edit active provider key/base\_url/model
• Connection Tools:
  - Fetch Models (calls GET {base\_url}/models)
  - Test Connection button per provider
• Appearance: Light / Dark / System auto-detect toggle
• About: app version, open-source notice, licenses

CHAT MECHANICS:

- Streaming responses via SSE (OkHttp streaming + BufferedReader reading data: lines)
- Typing indicator (three-dot animation) while waiting for response
- Partial response rendered live as tokens arrive
- Stop button cancels in-flight request (call.cancel())
- Conversation context window: keep last N messages (configurable, default 40)
- Full conversation history sent with each request

ERROR HANDLING (Toast/Snackbar):
- Invalid API key → "API key invalid. Check your provider settings."
- Rate limit (429) → "Rate limited. Please wait before sending again."
- Network timeout → "Connection timed out. Check your network."
- Malformed response → "Unexpected response format. Check provider config."
- Empty response → "No response received. Try again."

DATA STORAGE (Room database, SQLite):

Tables:
- Conversations { id: UUID, title: String, created\_at: Long, updated\_at: Long, model\_used: String }
- Messages      { id: UUID, conversation\_id: FK, role: "user"|"assistant", content: String, timestamp: Long }
- Analytics     { id: UUID, event\_type: String, timestamp: Long, details: String } // request stats

Use Room + Coroutines + ViewModel. StateFlow/LiveData for reactive UI updates.

DESIGN SPECIFICATIONS:

Material You aesthetic with dynamic color. Same color palette throughout:
- Primary teal: #1A8D7C
- Accent coral: #E8604A  
- Background light: #FAFAFA | dark: #121212
- Surface light: #FFFFFF | dark: #1E1E1E
- Text primary: #1A1A1A | dark: #EEEEEE
- Text secondary: #666666 | dark: #AAAAAA

Details:
- Clean typography, comfortable spacing, bubble max-width \~85%
- Fade/slide animations on new messages (ViewPropertyAnimator)
- SafeArea handling for notches and home indicator
- Ripple effect on all interactive elements
- Elevation/shadow on cards and floating elements
- Rounded corners on all cards and inputs (8dp radius)

TECH STACK:

- Kotlin, Jetpack Compose
- Navigation Compose
- Room for SQLite persistence
- Hilt for dependency injection
- Retrofit + OkHttp for HTTP (streaming + SSE parsing)
- EncryptedSharedPreferences for secure credential storage
- Coil for future image loading
- MPAndroidChart for analytics charts
- WorkManager optional for background tasks

DELIVERABLES:

- Clean folder structure with package naming: com.apichat.app
- README including build/run instructions
- proguard-rules.pro optimized for production
- App icon generated from APICHAT logo (adaptive icon, round + square variants)
- splash\_screen.xml for branded boot screen with logo animation
```

\---

## PROMPT 2 — Flutter Version (cross-platform optional, same UI spec)

```
Build "APICHAT" as a Flutter app in Dart targeting Android (also runs on iOS).
Replicate the exact UI pattern from the reference screenshots (sidebar nav,
card-grid provider selection, bottom-sheet model picker, analytics dashboard,
clean chat interface).

Provider support (card grid on setup):
1. NVIDIA NIM   base\_url: https://integrate.api.nvidia.com/v1   models from GET {base\_url}/models
2. OpenAI   base\_url: https://api.openai.com/v1   models: gpt-4o, gpt-4o-mini
3. Anthropic base\_url: https://api.anthropic.com   models: claude-sonnet-\*, claude-haiku-\*
4. Custom    free-form base\_url + model name

Key Flutter packages:
- go\_router (navigation with nested routes for drawer/main pattern)
- hive ^2.2.0 or sqflite (local DB — Hive simpler for this size)
- flutter\_secure\_storage (keep API key encrypted at rest)
- dio (HTTP client with streaming support)
- flutter\_riverpod or bloc (state management)
- share\_plus (export/import conversations as JSON)
- file\_picker (for importing JSON files from device storage)
- fl\_chart (analytics charts)
- flutter\_launcher\_icons + flutter\_native\_splash (build native icon + branded splash)

SCREENS (match Android spec exactly):

1. ONBOARDING: Card-grid provider selection → tap → slide-up config panel → save → main chat
2. MAIN CHAT: collapsible left sidebar + message list + sticky bottom input bar
3. MODEL PICKER: bottom sheet with search, grouped by provider, status badges
4. ANALYTICS: dashboard with request counts, success rate, token usage charts
5. SETTINGS: hamburger drawer with sections (History, Data Management, Providers, Appearance, About)
   - Import/Export buttons fully functional
   - Test connection button per provider

Import/Export JSON:
- Export: serialize entire conversations collection to .json file via share\_plus
- Import: file\_picker → read → validate schema → merge into existing DB → show summary
- Schema: { "version": 1, "conversations": \[{ "id": "...", "title": "...", "created\_at": 0, "updated\_at": 0, "messages": \[{ "role": "user|assistant", "content": "...", "timestamp": 0 }] }] }

Streaming:
- Use Dio with Stream<List<int>> on response body.
- Parse "data:" SSE lines manually (split by newline, prefix-strip, decode JSON).
- Append chunk.content.delta.text to StringBuffer in UI stream builder.

Storage schema (Hive boxes):
Box "conversations": MapAdapter<String, Conversation> — id, title, createdAt, updatedAt, messageIds, modelUsed
Box "messages":      MapAdapter<String, Message> — id, conversationId, role, content, timestamp
Box "analytics":     MapAdapter<String, AnalyticsEvent> — id, eventType, timestamp, details

UI:
- Match Material 3 design language with same color palette (#1A8D7C teal, #E8604A coral)
- Rounded message bubbles, auto-scroll to newest, SafeArea-aware input bar
- Animated transitions between screens matching Android's fade/slide feel
- Dark/light theme toggle synced with system preference option
- Sidebar navigation matching reference exactly

DELIVERABLES:
- Complete Flutter project with pubspec.yaml.
- README with flutter run steps, how to swap provider/base\_url/model, how to import/export chats.
```

\---

## Suggested build order

1. Start with Prompt 1 (Android native) since you said Android-only.
2. After the app builds, install on device/emulator and test streaming 
3. Add other providers once the basic loop works.
4. Test import/export JSON by exporting a few conversations, then re-importing on a fresh install.
5. Verify analytics page populates correctly from chat usage.

