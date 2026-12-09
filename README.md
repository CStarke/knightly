# Knightly — Calvin University Student App

> **Current Version:** `v.0.10.0`

Knightly is a mobile application built for Calvin University students, providing a centralized hub for everyday campus life, student organizations, dining, safety, and campus resources.

---

## Vision Statement

> **Knightly envisions simplifying everyday campus life by giving Calvin students one convenient starting point for frequently used resources such as dining, printing, campus safety, news, and other student services, rather than requiring students to navigate multiple apps, websites, and platforms.**

---

## The Creators

David Idowu, Daniel Okereke, Caleb Starkenburg, Kellen Morford, and John Zhan

---

## Tech Stack & Architecture

- **Mobile Client (`client/`)**: Built on **Expo SDK 58** (React 19.3, React Native 0.88, Expo Router 58, Reanimated 4.7, Gesture Handler).
- **Backend API (`server/`)**: Express & Node.js backend with Supabase/PostgreSQL, separate business and data access layers, and offline seed fallbacks.
- **Design Tokens**: Standardized Calvin maroon (`#5E1A24`), gold (`#E8B019`), typography, and light/dark theme palettes in `client/src/constants/theme.ts`.
- **Testing**: Automated unit & integration tests covering tab navigation invariants, gesture state machines, stress lifecycles, and date/time formatting.

---

## Getting Started

### Prerequisites

- Node.js compatible with Expo SDK 58 (see the [versioned Expo documentation](https://docs.expo.dev/versions/v58.0.0/))
- npm

### Installation & Launch

```bash
# 1. Install dependencies across both client and server
npm run install:all

# 2. Start the backend and Expo together over your local network
npm run dev
# Scan the new QR code with Expo Go; keep this terminal running.
# Press 'a' for Android, 'i' for iOS simulator, or 'w' for Web

# Alternatively, start Expo over LAN and the backend in separate terminals
npm start
npm --prefix server start
```

For phone access, connect your computer and phone to the same Wi-Fi network and allow
Node.js through Windows Firewall. The network must allow connections between devices;
some campus or guest networks block them. A personal hotspot is an alternative for
local development on those networks. The backend uses port 3000 and Expo normally uses
port 8081. Optional Expo flags can be passed with `npm run dev -- <options>`.

### Running Tests

```bash
# Run all tests (server + client)
npm test

# Run client tests specifically
npm --prefix client test

# Run server tests specifically
npm --prefix server test

# Check strict TypeScript types
npm --prefix client run typecheck
```

---

## What's in the App

### 1. Authentication & Onboarding
- **Interactive Login (`client/src/components/login-screen.tsx`)**: Prototype sign-in with local username/password validation and demo student profiles (e.g. `jmd42`); credentials are not authenticated against Calvin systems.
- **Keyboard-Aware Elevation**: Smooth physics-based input lift animation (`formRaise`) ensuring input fields remain centered and clear of the virtual keyboard.
- **Subtle Version Watermark**: Displays the current application version (`v.0.8.4`) in the bottom-right corner.

### 2. Tabs & Navigation
The application features a custom bottom tab bar with fluid horizontal follow-my-finger pan gestures and a 340ms bidirectional ease-in-out cubic-bezier lateral camera glide:

- **Knightly Feed (`client/src/app/(tabs)/index.tsx`)**:
  - In-place announcement cards that can be read fully without nested page transitions.
  - **For You**: Aggregates updates from followed organizations alongside verified campus-wide news.
  - **All Campus**: Complete catalog featuring instant search and category filter pills (*Faith, Academics, Athletics, Music, The Arts, Career, Outdoors, Service, Wellness, Social, Culture, Official, Gaming*).
  - Quick-access Campus Clubs banner for instant club discovery.
  - Campus events fetched from the backend scraper, with a bundled seed fallback when the backend is unavailable.

- **Campus Clubs Ecosystem**:
  - **Clubs Directory (`client/src/components/clubs-directory-view.tsx`)**: Searchable and filterable directory of student organizations.
  - **Follow Context (`client/src/context/club-follow-context.tsx`)**: Follow/unfollow actions with local persistence, dynamic feed updates, and background database synchronization.
  - **Club Claiming (`client/src/components/claim-club-modal.tsx`)**: Student leaders can claim organization ownership via passcodes.
  - **Profile Completion (`client/src/components/complete-club-profile-view.tsx`)**: Guided onboarding for leaders to customize organization details.
  - **Dynamic Post Tab**: Verified club leaders automatically unlock the 5th **Post** tab in the navigation bar.

- **Post Creation Studio (`client/src/app/(tabs)/post.tsx`)** *(Club Leaders)*:
  - **Banner Media**: Interactive cropper (`inline-image-cropper.tsx`) locked to standard 16:9 banner dimensions with photo picker integration.
  - **Organization Selector**: Switch between managed clubs for posting.
  - **Scheduling & Details**: Segmented date/time input components (`segmented-date-input.tsx`, `masked-time-input.tsx`) and calendar modal (`date-picker-modal.tsx`).
  - **Publishing Confirmation**: Server-authoritative publication timestamps, local authored-post caching, and an instant post confirmation modal (`post-success-modal.tsx`) with a "View in Feed" smooth navigation shortcut.

- **Dining & Digital Knight Card (`client/src/app/(tabs)/dining.tsx`)**:
  - **Digital Student ID (`client/src/app/card.tsx`)**: Full-screen modal presenting an on-device vector-rendered Code 39 barcode (`barcode.tsx`), brightness auto-elevation via `expo-brightness`, and tap-to-dismiss.
  - **Venue Hours & Status**: Time-based status indicators and configured service windows for Commons, Knollcrest, Uppercrust, Johnny's, and Peet's Coffee; Knollcrest is currently closed.
  - **Meal Counters & Dash Meters**: Database-backed dining balances, meal swipes, and guest passes with seed fallbacks when the API is unavailable.
  - **Dining Activity Ledger (`client/src/components/dining-activity.tsx`)**: Sample transaction history showing meal swipe usage and dining dollars; this screen currently uses local demo transactions. Backend dining services separately support an immutable transaction ledger.

- **Campus Safety (`client/src/app/(tabs)/safety.tsx`)**:
  - One-touch emergency calling (`tel:`) connecting directly to Campus Safety dispatch.
  - Placeholder entries for Safe Walk requests, incident reporting, and Blue Light locations.
  - Sample campus alerts and an essential campus contact directory.
  - Bundled campus building map with zoom and pan controls (`client/src/app/campus-map.tsx`).

- **Campus Directory (`client/src/app/(tabs)/directory.tsx`)**:
  - Searchable, filterable directory of Calvin faculty and staff with one-tap email composition.

---

## Shared UI & Offline Reliability

- **Shared templates**: `Screen`, `ModalDialog`, and form controls centralize keyboard handling, safe areas, dismissal, and theme behavior.
- **Floating headers**: Shared rounded headers overlay scrolling pages; the news header fades after extended downward scrolling and reveals on upward scrolling.
- **Phantom pages**: Native club and campus-map views open within the pager with swipe-back navigation.
- **Starfield**: Three directly rendered parallax layers preserve area-based density and the 5:3:1 depth ratio while keeping the background stable during keyboard resizing and scrolling.
- **Offline limits**: Seed data and local caches preserve browsing when the API is unavailable. Database writes and authentication remain subject to the prototype limitations described in the [codebase guide](docs/CODEBASE_GUIDE.md#21-offline-behavior-and-current-limits).

## Native Reliability & Gesture Engine

- **Decoupled Intent Interception (`client/src/app/+native-intent.ts`)**: Drops spurious unrouted root intents (`/`) triggered when returning from external Android native activities (e.g. system image picker) while preserving genuine deep links.
- **Gesture Priority & Edge Snapping**: Follow-my-finger horizontal swiping coordinates between inner scroll views and root pager gestures to eliminate gesture conflicts.
- **Cinematic Easing**: Utilizes an ease-in-out curve (`Easing.bezier(0.4, 0.0, 0.2, 1.0)`) with zero initial derivative, preventing frame drops during concurrent slot mountings.

## Documentation

- **[Codebase Guide](docs/CODEBASE_GUIDE.md)**: Current feature map, data flows, offline limits, and contributor verification.
- **[Architecture](docs/ARCHITECTURE.md)**: System structure and implementation design.
- **[Database Design](docs/DATABASE_DESIGN.md)**: PostgreSQL schema, permissions, and transaction rules.
- **[Multi-Developer Workflow](docs/MULTI_DEV_WORKFLOW.md)**: Branching, collaboration, and version reconciliation.

- **[Coding Standards & Guidelines](docs/CodingStandard.md)**: Engineering practices, TypeScript invariants, pure SVG standards, commenting standards, and platform lifecycle handling.
- **[Backend REST API Specification](docs/api.md)**: Server endpoint contracts, payload schemas, and server-authoritative timestamp policies.

---

## Application Versioning Policy

Knightly uses strict semantic application versioning defined in `client/src/constants/version.ts`, package manifests, and displayed on the Login Screen:

- **Current Version:** `v.0.10.0`
- **Feature Push:** Increment the **center digit** (`0.#.0`) and reset the last digit to 0 (e.g., `v.0.1.0` → `v.0.2.0`).
- **Bugfix / Hotfix:** Increment the **last digit** (`0.0.#`) (e.g., `v.0.1.0` → `v.0.1.1`).
- **Major Release:** Increment the **first digit** (`#.0.0`) when major application overhauls occur (e.g., `v.0.9.0` → `v.1.0.0`).


All contributors and AI agents must update `client/src/constants/version.ts` and `client/package.json` according to these rules before pushing changes.
