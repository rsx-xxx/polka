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
    <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js" alt="Next.js" />
    <img src="https://img.shields.io/badge/Android-Jetpack%20Compose-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android Jetpack Compose" />
    <img src="https://img.shields.io/badge/PostgreSQL-Prisma-2D3748?style=flat-square&logo=prisma" alt="Prisma" />
  </p>

  <p>
    <a href="#features">Features</a> ·
    <a href="#android-app">Android App</a> ·
    <a href="#quick-start">Quick Start</a> ·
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
| **Auth & Sync** — Passkeys (WebAuthn), Telegram login, RU/EN localization | ✅ | ✅ |

---

## Android App

Download the latest signed APK from [**GitHub Releases**](https://github.com/rsx-xxx/polka/releases/latest).

- Built with **Kotlin** & **Jetpack Compose** (`minSdk 26`, `targetSdk 36`).
- Native PDF rulebook reader with focal pinch-to-zoom, book paging, 2-in-1 landscape spread splitting, highlighted text search (`PDFBox` + on-device `ML Kit` OCR), and automatic topic detection.
- Automatic background release checks & in-app APK updates.

---

## Quick Start

### Web App (Local / Docker)

```bash
git clone https://github.com/rsx-xxx/polka.git
cd polka
cp .env.example .env
npm install
npx prisma db push
npm run dev
```

Or run with Docker:

```bash
docker compose up -d --build
```

### Android Build

```bash
cd android
POLKA_APP_URL="https://your-polka-domain.example" ./gradlew assembleRelease
```

---

## Tech Stack

- **Web**: Next.js (App Router), React, TypeScript, Tailwind CSS, Prisma, PostgreSQL
- **Android**: Kotlin, Jetpack Compose, Material 3, OkHttp, Coil, PDFBox-Android, ML Kit Text Recognition v2
- **CI/CD**: GitHub Actions (automated signed APK builds on `v*` tags)
