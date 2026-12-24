<div align="center">
  <img src="src/app/icon.svg" alt="Polka Logo" width="84" height="84" />

  <h1>Polka</h1>

  <p>
    <strong>Self-hosted board game shelf, rulebook reader, card sleeve tracker, and game night planner.</strong>
  </p>

  <p>
    <a href="https://github.com/rsx-xxx/polka/releases/latest">
      <img src="https://img.shields.io/github/v/release/rsx-xxx/polka?style=flat-square&color=f59e0b" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/Next.js-App%20Router-000000?style=flat-square&logo=next.js" alt="Next.js" />
    <img src="https://img.shields.io/badge/Android-Jetpack%20Compose-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android Jetpack Compose" />
    <img src="https://img.shields.io/badge/SQLite-Drizzle-C5F74F?style=flat-square&logo=sqlite&logoColor=black" alt="SQLite Drizzle" />
  </p>

  <p>
    <a href="#features">Features</a> ·
    <a href="#quick-setup">Quick Setup</a> ·
    <a href="#android-app">Android App</a> ·
    <a href="#tech-stack">Tech Stack</a>
  </p>
</div>

---

## Features

| Area | Web App | Android App |
| :--- | :---: | :---: |
| **Multi-user Shelves & Wishlists** — BGG & Tesera one-click import | ✅ | ✅ |
| **Expansions** — grouped by cover, summed player capacity & combined sleeves | ✅ | ✅ |
| **PDF & Markdown Rulebooks** — Book mode, 2-in-1 spread split, highlighted search & OCR | ✅ | ✅ |
| **Game Nights** — scheduling, RSVPs, game voting & cover previews | ✅ | ✅ |
| **Comments, Replies & Notifications** — threaded replies, avatars, likes & alerts | ✅ | ✅ |
| **Auth & Localization** — Passkeys (WebAuthn), Telegram login, RU/EN UI | ✅ | ✅ |

---

## Quick Setup

### 1. Configure Environment

```bash
git clone https://github.com/rsx-xxx/polka.git
cd polka
cp .env.example .env
```

Set at minimum in `.env`:

```env
NEXT_PUBLIC_APP_URL=https://polka.example.com
AUTH_SECRET=replace-with-a-random-32-char-secret
```

Optional integrations: `TELEGRAM_POLKA_AUTOBOT_API_KEY` (or `TELEGRAM_BOT_TOKEN`), `TG_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` (for Telegram login & notifications).

### 2. Run with Docker (Recommended)

```bash
docker compose up -d --build
```

The SQLite database and uploaded rulebooks persist in `./data`.

### 3. Or Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## Android App

Download the latest signed APK from [**GitHub Releases**](https://github.com/rsx-xxx/polka/releases/latest).

### Building for Your Own Server

Set the `POLKA_APP_URL` repository variable in GitHub Actions (or pass it locally):

```bash
cd android
POLKA_APP_URL="https://polka.example.com" ./gradlew assembleRelease
```

---

## Tech Stack

- **Web**: Next.js (App Router), React, TypeScript, Tailwind CSS, Drizzle ORM, SQLite
- **Android**: Kotlin, Jetpack Compose, Material 3, OkHttp, Coil, PDFBox-Android, ML Kit Text Recognition v2
- **CI/CD**: GitHub Actions (automated signed APK builds on `v*` tags)
