# Syroo — Global, DM & Group Real-Time Chat

**Syroo** is a pure monochrome black-and-white (`#000000` / `#ffffff`) real-time messaging platform featuring **Global Chat**, **Direct Messages by `@username`**, **WhatsApp-style Group Chats**, **Admin Account Approval**, and a dedicated **Admin Console** (`/admin`) built with **React, Vite, TypeScript, Supabase, and Vercel Serverless Functions**.

---

## Features

- **Monochrome Black & White Design** — Pure `#000000` canvas, crisp `#ffffff` surfaces, subtle hairline dividers, live `#22c55e` online indicators, and custom Syroo branding & favicon.
- **Global Chat, Personal DMs & WhatsApp-Style Groups**
  - **Global Chat** pinned at the top for everyone in the workspace.
  - **Direct Messages** started by searching or typing any approved member's `@username`.
  - **Group Chats** with custom group names, member picker, group info drawer, member management, and leave-group controls.
- **Responsive Desktop & Mobile Experience**
  - **Desktop (`md+`)** — Split-pane layout with a persistent left conversation sidebar (filter by All / DMs / Groups, search conversations, start a DM, or create a group) paired with the live message thread.
  - **Mobile** — Dedicated Chats & People screens with a fixed bottom navigation bar (`Chats`, `People`, `Admin`, `Settings`) and full-screen conversation threads with a Back header.
- **Account Approval Workflow (No Time PIN)**
  - Direct Sign In & Create Account flow using **username or email** + password (no HHMM time PIN step) with an updated auth loading skeleton.
  - The **first registered account** is atomically granted `is_admin = true` and `approval_status = 'approved'` at the database level.
  - Every subsequent signup enters **`pending`** status and sees the **Waiting for Admin Approval** screen until an admin approves or rejects the account.
- **Fully Visible 1st Admin** — The founder/admin account is completely visible to every approved member across online counts, member directory, typing indicators, last active status, profile cards, and message read receipts ("Seen").
- **Dedicated Admin Console (`/admin`)** — Full-page administration dashboard for managing pending account approvals (`Pending` / `Approved` / `Rejected`), muting/unmuting or banning/unbanning members, monitoring live online members, and clearing chat/storage.
- **Rich Messaging & Mini-Games** — Real-time presence, read receipts, replies, edit history, emoji reactions, media sharing (images, GIFs, stickers, videos, voice notes, documents, view-once & spoiler media), and multiplayer mini-games (`/rps`, `/ttt`, `/chess`, `/leaderboard`).
- **Syroo AI & Video Calls ("Coming soon")** — Both **Syroo AI** (header button, slash commands, and `@ai` / `@ai-image` mentions) and **Video Calls** display a clean **Coming soon** status until enabled.
- **User Profile & Account Settings (`/settings`)** — Update avatar (upload or URL), display name, username, email, and password in-app.
- **Full Serverless Vercel Architecture** — Static Vite SPA + Vercel Serverless API routes (`/api/*`) including silent real-time Discord backups and Supabase keepalive pings.

---

## 1. Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. **Automatic Migrations on Vercel Deploy (Recommended):**
   - In Supabase Dashboard -> **Connect** -> **Session Pooler** (port `5432`), copy the PostgreSQL URI and add it as `DATABASE_URL` in **Vercel -> Settings -> Environment Variables**.
   - Every Vercel deploy runs `npm run build`, which automatically applies all pending SQL files in `supabase/migrations/` before building the app.
   - *(Alternatively, run the SQL files in `supabase/migrations/` in chronological order—ending with `20260820000000_syroo_conversations_and_approvals.sql`—directly in the Supabase SQL Editor.)*

   Key database capabilities provisioned by the migrations:
   - `public.profiles` with an atomic advisory-lock trigger so **only the 1st signed-up user** receives `is_admin = true` and `approval_status = 'approved'`, while all later signups default to `approval_status = 'pending'`.
   - Row-level security (RLS) blocking pending/rejected accounts from reading or writing chat data, restricting DM/group threads to participants, and ensuring only verified admins can approve/reject/moderate accounts.
   - `public.conversations`, `public.conversation_members`, and `messages.conversation_id` supporting Global Chat, deterministic 1:1 DMs, and Groups.
   - `public.chat_read_receipts` for live seen status across users (including the 1st Admin).
   - `public.resolve_login_email(identifier text)` RPC enabling login via **username or email**.
   - Storage buckets: `avatars`, `chat-images`, and `chat-files`.
3. In **Database -> Replication**, ensure Realtime is enabled for:
   - `messages`
   - `message_reactions`
   - `conversations`
   - `conversation_members`
   - `chat_read_receipts`
   - `profiles`
   - `user_presence`
   - `game_sessions`
   - `game_scores`
   - `mute_status`
   - `banned_users`
4. In **Authentication -> Providers -> Email**, keep Email/Password enabled and toggle **Confirm email** **OFF** (or set `SUPABASE_SERVICE_ROLE_KEY` on Vercel so `/api/signup` auto-confirms users) so new signups land straight on the Approval screen.
5. Copy your **Project URL** and **anon / publishable key** from **Settings -> API**.

---

## 2. Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```env
# --- Supabase (Required for live database, auth & realtime) ---
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_anon_or_publishable_key
VITE_SUPABASE_PROJECT_ID=your-project-id
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
DATABASE_URL=postgresql://postgres:your_password@db.your-project-id.supabase.co:5432/postgres

# --- Chat & Media (Optional) ---
VITE_CHAT_SECRET=
VITE_GIPHY_API_KEY=

# --- Discord Backup Webhooks (Optional, Server-Side Only) ---
DISCORD_WEBHOOK_URL=
DISCORD_IMAGES_WEBHOOK_URL=
DISCORD_VIDEOS_WEBHOOK_URL=
DISCORD_AUDIO_WEBHOOK_URL=
DISCORD_FILES_WEBHOOK_URL=

# --- Keepalive & Future AI Endpoints (Optional, Server-Side Only) ---
PING_SECRET=
GROQ_API_KEY=
GEMINI_API_KEY=
```

> **Local Preview Mode:** If `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are left blank, Syroo automatically runs in an offline browser preview mode (`localStorage`) pre-populated with a demo founder account, members, pending signup request, and conversations so you can explore the full UI immediately.

---

## 3. Discord Backup Setup (Optional)

Syroo includes a serverless Discord Backup API (`/api/discord-backup`) that silently backs up new messages and attachments in real time.

1. Create a private Discord server and one or more backup channels (a single `#syroo-backup` channel via `DISCORD_WEBHOOK_URL`, or split channels by media type using `DISCORD_IMAGES_WEBHOOK_URL`, `DISCORD_VIDEOS_WEBHOOK_URL`, `DISCORD_AUDIO_WEBHOOK_URL`, and `DISCORD_FILES_WEBHOOK_URL`).
2. In each channel, go to **Edit Channel -> Integrations -> Webhooks -> New Webhook** and copy the Webhook URL.
3. Add the webhook URLs as server-side environment variables (never prefix them with `VITE_`). Every request to `/api/discord-backup` validates the caller's Supabase JWT before forwarding data to Discord.

---

## 4. Deploying on Vercel

Syroo is pre-configured in `vercel.json`:
- **Build Command:** `npm run build` (runs pending migrations via `scripts/migrate.mjs` when `DATABASE_URL` is set, then builds the Vite SPA)
- **Output Directory:** `dist/public`
- **Serverless API Routes:** `/api/signup`, `/api/discord-backup`, `/api/ping`, `/api/pinterest-preview`

### Deploy Steps
1. Push this repository to GitHub, GitLab, or Bitbucket.
2. Import the repository at [vercel.com/new](https://vercel.com/new).
3. Configure the environment variables listed in Section 2 under **Settings -> Environment Variables**.
4. Click **Deploy**.

---

## 5. Local Development & Verification

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template
cp .env.example .env

# 3. Start the dev server on port 3000
npm run dev

# 4. Typecheck / lint
npm run lint

# 5. Run unit tests for chat, DM, group & approval logic
npx tsx --test src/lib/chatLogic.test.ts
```

Open `http://localhost:3000`. The first account created becomes the sole Admin with access to `/admin`; subsequent accounts await approval in `/admin`.

---

## 6. Keep Supabase Alive with UptimeRobot (`/api/ping`)

Supabase free-tier projects pause after 7 days of inactivity. Syroo includes `/api/ping`, backed by `public.keepalive_pings`, which logs each ping and automatically keeps only the 10 newest rows.

1. Ensure `supabase/migrations/20260816000000_keepalive_pings.sql` has been applied.
2. In [uptimerobot.com](https://uptimerobot.com) -> **Add New Monitor**:
   - **Monitor Type:** `HTTP(s)`
   - **Friendly Name:** `Syroo Supabase Keep-Alive`
   - **URL:** `https://YOUR-DOMAIN.vercel.app/api/ping` (or `https://YOUR-DOMAIN.vercel.app/api/ping?token=YOUR_PING_SECRET` when `PING_SECRET` is configured)
   - **Interval:** `5 minutes` (or up to `24 hours`)
