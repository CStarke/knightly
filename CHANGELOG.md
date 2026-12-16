# Changelog

All notable changes to the Knightly application will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to semantic application versioning defined in `AGENTS.md`.

## [0.13.0] - Unreleased

### Added

- Tap any post card in the feed, a club page or Saved to open a new Extended Post page (`/posts/[id]`). It shows the full banner, headline, When/Where, the complete description (selectable), and a details list: posting organization (tap to open the club), category, posted date (relative and calendar), and audience. It also has Save / View club actions and, for leaders, the Manage pill. The page reads the live post from the feed, so edits, cancellations and restores show immediately. Stale or deleted posts show a "Post not found" card with a way back to the feed.
- On iOS and Android, the Extended Post page opens as a phantom page inside the swipe pager, like Campus Map and Club Detail. It keeps the starfield moving continuously instead of pushing a stack screen. From the feed it slides into slot 1. From a club's page it slides into slot 3, and returning lands back on that club. Swipe right anywhere on the post, tap the floating back button, or press Android Back to return. The bottom bar hides while a post is open. Web, the Clubs directory and standalone screens keep using the `/posts/[id]` route.
- Feed cards now show a short description preview capped at 20 words (`POST_PREVIEW_WORD_LIMIT` in `client/src/utils/text-preview.ts`). Cut previews end in "…" followed by a **Read more** cue. This replaces the grid layout's 4-line clamp, so every layout previews the same amount of text.

- The Claim your club Quick Fill buttons now type the demo code one character at a time, with a random 0.3–0.6 s pause between characters, instead of filling it instantly. Typing by hand, tapping another Quick Fill, closing or reopening the dialog stops the current run. Verify Code unlocks once the last character appears. The new reusable `useTypewriter` hook (`client/src/hooks/use-typewriter.ts`) drives this.

- Share posts from the feed (a share icon beside the save star on every card) and from the Extended Post page (a **Share** button next to Save). This opens the iOS/Android share sheet with the headline, the club · when · where line, and a link that opens the post (`knightly://posts/<id>` in builds, the site URL on web). Canceled posts are shared as "[Canceled] …". On web browsers without a share sheet, the text is copied to the clipboard and the button briefly confirms "Copied". The logic lives in `client/src/utils/share-post.ts` and the `useSharePost` hook. No new dependencies.

### Changed

- The Extended Post page uses a social post layout instead of cards, and drops the banner image (the feed card already shows it). An author row comes first: club monogram, name (gold seal when followed), live "posted" time and audience, and a Follow button. Then the headline, the full description, and When/Where/category pills, followed by Save / View club / Manage and the posted date. The separate Details list is removed, since every fact now appears inline. The "Post not found" state is no longer a card.
- The Extended Post page has no maroon header. Only a round floating back button sits top-left, and it stays visible while scrolling. Content starts just below it. This new `FloatingBackHeader` template keeps the standard header's height (transparent and touch-through), so pages sliding underneath in the native pager never jump. `Screen` gains an optional `topInset` override for pages that use it. While a post slides closed, the parent's normal header returns.
- `usePhantomPage` accepts an owning `tabIndex` for phantom pages opened from another phantom page, plus a `parentBottomBarOffset` for parents that keep the bottom bar hidden. It now also returns a `contentGesture` for page bodies without horizontal content. Campus Map behaves the same as before.
- The bottom nav bar shows the selected page's title again, in the accent color under its icon. The selected icon lifts and shrinks slightly to make room, and the title fades in on the same spring. The other tabs stay icon-only. The title is hidden from screen readers because the tab button already announces its name. Sizing tokens are in `BottomTabBarSizing` (`client/src/constants/theme.ts`).
- The bottom nav bar is now the same Calvin maroon as the header bar, in both light and dark mode, at 60% opacity over a deep, dark frosted blur of the page content (`NavigationBarBlur`: intensity 80, thick dark material) (the same blur the glass material used, via the new `useNavigationBlurTarget` hook in `navigation-glass.tsx`). With iOS Reduce Transparency on, the bar is solid header maroon instead; the glass backdrop's existing check moved into a shared `useReduceTransparency` hook. Unselected icons are muted white, and the selected icon and title are gold, matching the header's white-and-gold contrast. The new `NavigationSolidBackdrop` (`client/src/components/ui/navigation-solid-backdrop.tsx`) and the `NavigationBarColors` tokens provide this. The light/dark glass material (`NavigationGlassBackdrop`, `NavigationGlass` and the blur provider/target in `app-tabs.tsx`) is unchanged and still wired up, so the bar can switch back with one line in `bottom-tab-bar.tsx`.
- The FERPA directory privacy dialog is shorter and cleaner. The description now reads "Calvin respects student privacy under FERPA. Choose how you would like to appear in the campus directory." The subtitles under Keep Unlisted and List in Campus Directory are gone. All body text shares one left edge, aligned with the header's shield icon, and the footer note is no longer centered. The two options are borderless filled rows (soft gold when selected) with a radio on the right that fills in instead of showing a checkmark. The Visible Directory Fields box uses the same filled style, with rounded gold checkboxes. The new reusable `RadioDot` and `Checkbox` templates are in `client/src/components/ui/selection-controls.tsx`.
- Move the post banner, organization badge, category tone, logistics row, timestamp and save star into `client/src/components/post-card-parts.tsx`, shared by `PostCard` and the new `PostDetailView`.

### Fixed

- Headers with a back arrow (Campus Clubs, View Club, Activity, Campus map and others) are no longer 2px taller than the tab headers. The back button's 4px bottom margin pushed the title row from 34px to 36px. `AppHeader` now pins its left slot to the title's 34px line height, so back-arrow headers match the tab headers.

## [0.12.0] - Unreleased

### Added

- Club leaders and post authors can restore a canceled post. In the Manage menu, a canceled post shows **Restore post** in place of **Mark as canceled**. It confirms with a non-destructive button, then removes the Canceled label for everyone. New endpoint `PATCH /api/posts/:id/restore` (body `{ studentId }`) mirrors cancellation's authorization, validation, idempotency and missing-migration handling.

### Fixed

- Replace the three full-width Edit / Mark as canceled / Delete buttons on club leaders' post cards with a single compact Manage pill in the card footer. It opens one dialog with an action list (edit details, mark as canceled, delete). Each choice swaps that dialog's content instead of opening a second modal, which avoids iOS modal-stacking glitches.
- Track cancel/restore per post so a slower edit response can no longer overwrite a newer canceled or active state.
- Polish the edit post form with labeled fields, character counters and required markers, an inline error message styled for light and dark mode, and equal-width Back / Save changes actions.
- Consolidate the duplicate cancel and delete confirmation dialogs into one shared panel that follows the standard alert layout: a left-aligned title, one sentence naming the post in bold and what will happen, and paired Keep / confirm actions. The Manage menu uses plain full-width rows with hairline dividers, and all steps share consistent dialog padding and title sizes.
- Fix post Edit, Mark as canceled and Delete failing for every request: the club leadership lookup selected `clubs.hero_image_url` and `clubs.updated_at`, which the schema never defines, so PostgREST rejected the query. Club queries now select `image_url`, matching `001_initial_schema.sql`, which also restores the server club directory. A new server test keeps the selected columns in sync with the migrations.
- Let a club post's author manage (edit, cancel, delete) it even without a server-side leadership grant. The app unlocks posting from its local claim-code registry, so leaders of clubs without a seeded claim code could publish posts but never manage them.
- Return a clear 503 and log the fix (`server/db/migrations/005_post_cancellation.sql`) when the database lacks `posts.is_cancelled`, instead of an opaque 500.
- Show the server's actual reason when deleting a post fails (for example, not a leader or the post changed) instead of a generic connection message. Remove duplicated `updatePost` / `cancelPost` definitions in the posts DAL.
- Restyle the feed's Clear filters pill as a soft gold capsule with a gold reset badge, using theme tokens for light and dark modes instead of a red cancel icon. The Feed screen now uses the shared `FeedClearPill` template rather than its own inline copy.
- Clear filters now also resets the top Following / All Campus / Saved toggle to All Campus, in addition to the search text and category.
- Apply Expo SDK 58 patch updates from `npx expo install --fix` (`expo`, `expo-router`, `@expo/ui`, `react-native`).

## [0.11.0] - Unreleased

### Changed

- Link Knightly to the new Expo project `@edidiife/knightly` (ID: `44b57eae-8ccd-4658-8695-4aca1d74fe78`) with `edidiife` as the explicit owner, replacing the inaccessible project association.
- Make Knightly's floating bottom tabs a compact 56px icon-only dock inspired by Instagram, with larger 30px icons, 24px side insets, muted inactive icons, and heavier selected icons in the theme accent color. Light mode uses a fully opaque white surface; dark mode retains the borderless glass background. Native and mobile web share the bar, accessible tab names, navigation handling, and safe-area docking.

### Fixed

- Show the FERPA directory privacy prompt immediately after sign-in, including while the profile request is pending or unavailable. Keep it open until Save Preferences is selected; profile responses, backdrop taps, and Android Back cannot dismiss it. Preserve saved choices against late responses and ignore responses from signed-out sessions.
- Reduce redundant tab-switch rendering by isolating the existing icon animations, memoizing unchanged glyphs and the navigation backdrop, and keeping the selected icon's font configuration stable. Preserve navigation, animation timing, live blur, themes, accessibility, and background/foreground behavior.

## [0.10.1] - Unreleased

### Changed

- Feed cards now come exclusively from the posts API or cached API responses. Removed bundled demo/seed posts from feed initialization and failure fallbacks, preserved API posts for offline browsing, and treat successful empty responses as an empty feed. Publishing waits for server confirmation and keeps failed drafts for retry.
- Update the Expo SDK 58 packages and required Expo plugins to their compatible patch versions.

### Fixed

- Start the backend and the client's Expo SDK directly with the root `npm run dev` command, using normal LAN mode and forwarding optional Expo arguments. Stop both owned processes when either exits or the terminal is interrupted, preventing intermediate shells from leaving stale servers on restart.
- Prevent Reanimated native dependency warnings in the shared page header and club-claim animations by passing explicit dependency arrays only on web.
- Report missing Supabase configuration at server startup and preserve cached API posts when the database is unavailable.

## [0.10.0] — Unreleased

### Added

- **Edit Post**: Club leaders can edit their club's published post title, description, date/time text, and location. Successful edits update the displayed post while preserving its identity and publication timestamp. Failed saves preserve the draft for retry.
- **Cancel Post**: Club leaders can mark their club's posts as canceled after confirmation. Canceled posts remain visible with a Canceled label and retain their saved bookmarks. Canceled posts can still be edited, but cancellation cannot be undone in this release.
- **Delete Post**: Club leaders can permanently delete active or canceled posts after confirmation. Successful deletion removes the post and its associated saved bookmarks. Failed requests retain the post and display an error.
- Added database migration `005_post_cancellation.sql` to store cancellation status, with existing posts defaulting to active.
- Added client and server tests covering post management requests, input validation, club leadership checks, failure handling, and deletion retries.

### Changed

- Added edit, cancel, and delete controls to eligible server-backed club post cards.
- Updated feed state and cached posts after successful changes, with protection against outdated refresh responses overwriting confirmed changes.
- Updated the package, lockfile, Expo app configuration, and displayed application version to `0.10.0` for the combined post management release.

### Security

- Added server-side club leadership checks for editing, cancellation, and deletion.
- Replaced the previous unguarded deletion endpoint with a route that checks club leadership.
- Leadership checks currently use the supplied prototype student identity. Verified authentication is still required before production use.
- Club leaders can edit a published club post's title, description, date/time text and location from its card.
- The server checks club leadership and editable fields, preserving publication timestamps and post identity.
- Failed saves retain the draft. Successful saves update feed cards, saved posts and cached authored posts.
- Editing uses the existing prototype student identity. Verified sign-in remains required for production identity assurance.
- The shared version bump for editing, cancellation and deletion will be applied with the final feature PR.
- Club leaders can confirm cancellation of a server-backed post. Canceled posts stay visible with a Canceled label in feed, club and saved-post cards.
- Added migration 005_post_cancellation.sql for the is_cancelled flag, defaulting existing posts to active.
- Cancellation checks club leadership, preserves publication timestamps and bookmarks, and supports safe retries. Failed requests show an error without reporting success.
- Text editing remains available for canceled posts. Cancellation cannot be undone in this release.
- Club leaders can edit a published club post's title, description, date/time text and location from its card.
- The server checks club leadership and editable fields, preserving publication timestamps and post identity.
- Failed saves retain the draft. Successful saves update feed cards, saved posts and cached authored posts.
- Editing uses the existing prototype student identity. Verified sign-in remains required for production identity assurance.
- The shared version bump for editing, cancellation and deletion will be applied with the final feature PR.

## [0.9.0] - Unreleased

### Added
- **US-N06 (Pull-to-Refresh & Manual Refresh Actions)**:
  - Added template-level Calvin-branded pull-to-refresh (`RefreshControl`) to `Screen` and `ScreenFlatList` in `client/src/components/ui/screen.tsx` using centralized theme tokens (`Brand.gold`, `Brand.maroon`).
  - Added consolidated, accessible `RefreshButton` component in `client/src/components/ui/refresh-button.tsx` with tactile micro-spring bounce and Reanimated rotational spin animation.
  - Implemented `FeedContext` refresh coordination (`refreshFeed()`, `isRefreshing`) with pull-to-refresh on `ScreenFlatList` (mobile) and `Screen` (web), plus a manual `RefreshButton` in `listHeader`.
  - Implemented `DiningContext` (`useDining()`, `refreshDining()`, `isRefreshing`) coordinating student swipe balances (`KnightIdCardSection`) and venue operating windows (`DiningHallsSection`), with pull-to-refresh in `DiningMobileView` / `DiningWebView` and manual `RefreshButton` in `DiningHallsSection`.
  - Implemented `SafetyContext` (`useSafety()`, `refreshSafety()`, `isRefreshing`) coordinating active safety advisories and emergency contacts with `client/src/services/safety-api.ts` and `GET /api/safety/alerts` in `server/server.js`, with pull-to-refresh in `SafetyMobileView` / `SafetyWebView` and manual `RefreshButton` in `SafetyAlertsSection`.
  - Added 50 comprehensive invariant tests in `client/tests/refresh-actions-us-n06.test.ts`.
- **US-N07 (Loading, Empty, and Request-Failure States with Retry)**:
  - Added reusable Reanimated loading skeleton templates in `client/src/components/ui/skeleton.tsx` (`Skeleton`, `SkeletonLine`, `SkeletonCard`, `PostCardSkeleton`, `FeedLoadingSkeleton`) featuring declarative breathing opacity pulse animation (0.38 <-> 0.85), responsive single-column mobile / multi-column web grids, and WCAG AA accessibility compliance (`accessibilityRole="progressbar"`).
  - Added consolidated request-failure error templates in `client/src/components/ui/error-banner.tsx` (`ErrorBanner`) supporting compact alert banner and centered card variants, actionable retry buttons (`RefreshButton`), dismiss actions, and centralized palette tokens (`Brand.brightRed`, `Brand.gold`, `theme.dangerSoft`).
  - Added standardized feed empty states in `client/src/components/feed-controls.tsx` (`FeedEmptyState`) distinguishing 4 distinct scenarios (`no-following-posts`, `no-filter-matches`, `no-saved-posts`, and `no-posts`) with tailored guidance and interactive CTAs.
  - Implemented detailed error reporting in `client/src/services/posts-api.ts` (`fetchFeedPostsDetailed`, `FetchPostsOptions.onError`) and integrated loading, error, and retry coordination in `FeedContext` (`isLoading`, `error`, `retryFeed()`, `clearError()`, `refreshFeed()`).
  - Added 38 comprehensive invariant tests in `client/tests/loading-error-states-us-n07.test.ts`.

### Fixed
- **Screen Header Spacing**: Tightened scroll view top padding from `headerInset + Spacing.three` to `headerInset + Spacing.two` and configured `contentInsetAdjustmentBehavior="never"` across `Screen`, `ScreenFlatList`, and `ScreenScrollView` in `client/src/components/ui/screen.tsx`, eliminating iOS double-inset dead space between the top title card and page content.
- **Refresh Spinner Centering**: Centered the rotating refresh glyph inside a dedicated square `iconWrapper` container in `client/src/components/ui/refresh-button.tsx`, removed unconditional flex gaps in icon-only mode, and set medium size to 42px to align flush with `SearchField` in the Knightly feed search row.
- **Refresh Button Label Alignment**: Centered label text vertically within small and medium refresh button pills by setting `type="caption"`, applying explicit tight `lineHeight: 14` / `16`, disabling Android font padding (`includeFontPadding: false`), and removing vertical padding constraints in `client/src/components/ui/refresh-button.tsx`.

### Changed
- **Database Schema Streamlining**:
  - Removed academically-focused fields (`residence` and `advisor`) from `students` table, client models, and authentication context.
  - Simplified FERPA directory privacy visibility preferences to two fields (`email`, `phone`), removing `residence`.
  - Dropped unused `dining_stations` and `dining_menu_items` tables and queries, consolidating dining architecture around venues, operating hours, and autonomous student ledger balances.
  - Removed `audit_logs` table stub and references.
  - Removed legacy `tagline` column from `clubs` table to match client UI.
  - Authored standalone DDL migration script `server/db/migrations/004_streamline_schema.sql` and updated existing migrations and seeds.
- **Documentation & ERD**:
  - Updated `docs/DATABASE_DESIGN.md` specification, Mermaid diagram, and data dictionary to match the streamlined schema.
  - Exported comprehensive relational Entity-Relationship Diagram to [`docs/DATABASE_ERD.svg`](docs/DATABASE_ERD.svg).
  - Updated `docs/api.md` student endpoints and FERPA directory contracts.
## [0.8.6] - Unreleased

### Added
- Added tests verifying that a claim code remains usable after a wrong-club attempt and that it succeeds one millisecond before expiration but is rejected exactly at expiration.

## [0.8.5] - Unreleased

### Fixed
- Balance news-card footer spacing by grouping wrapping metadata beside a fixed-size save control; keep desktop card content naturally spaced and long logistics text within the card. Use compact 16px bundled outline/solid star assets for reliable filled saved states on every platform in a 32px control with an expanded touch area; keep the event scope grouped beside the timestamp.
- Restore the pre-cleanup starfield appearance from commit 7488016: outlined foreground diamonds, round distant and midground stars, and original layer-specific glow. Retain keyboard-resize and long-scroll stability. Remove the unused cached SVG cross renderer and add regression coverage for the active diamond renderer and shared background integration.

## [0.8.4]

### Changed
- Refresh the README for current data integration, shared UI, offline behavior, contributor documentation, and type checking.
- Synchronize the application version, client package and lockfile, and Expo configuration at 0.8.4, one bugfix increment above main.

### Fixed
- Fix startup crashing with undefined starfield image variables by rendering the generated stars directly in all three parallax layers.

## [0.8.3]

### Fixed
- Let feed category chips scroll through the page gutters to the screen edges, with end spacing inside the scrolling content.
- Restore directly rendered background stars after the cached SVG-image conversion made them disappear; preserve density, depth ratios, glow, parallax, and keyboard/scroll stability.

## [0.8.2]

### Changed
- Update the application version to 0.8.2 and synchronize the displayed version, package metadata, lockfile, and Expo configuration.
- Refresh the codebase guide for database integration, phantom pages, shared header fading, the modular composer, offline limits, and verification; use repository-relative links.
- Remove unused client imports, obsolete demo and storage helpers, and stale declarations; clean up changelog merge markers without changing app behavior. Enforce unused-code checks in TypeScript and add `npm --prefix client run typecheck`.
- Enable shared scroll fade and upward reveal for all page headers by default, including tabs and standalone pages; restore visibility when navigating.
- Extend native headers across the full screen width and to the top edge, with square top corners, rounded lower corners, and safe-area padding for controls; align login docking and initial content spacing.
- Give native headers 16px side gaps and a quicker scroll fade (64px grace, then 160px fade); align login docking and preserve web geometry and pacing.
- Shorten the native floating navigation bar with balanced vertical padding; keep the home-indicator safe area outside its surface to center icons and labels.
- Keep one stationary header above the pager; update its title, subtitle, and controls when swiping between tabs or navigating phantom pages.
- **Performance and scroll stability:** Batch starfield rendering into three cached image layers while preserving density/depth ratios; keep the sky stable during keyboard resize and long scrolling. Reserve header space before first paint and avoid restarting fade animations on every scroll event. Share a foreground-only timestamp clock, isolate timestamp/bookmark rendering, memoize post cards, cache/recycle banners, virtualize mobile-web feeds, retain stable card keys, and defer unvisited tab screens. Keep the rendered feed unchanged on offline refresh, skip redundant follow/account updates, parse timestamps once per sort, and always release network deadline timers. Align the root TypeScript configuration with the client for the documented verification command.
- Keep rounded floating headers across pages, with scroll fade/reveal enabled only on News. Reset visibility on navigation and keep headers visible on other tabs and standalone pages.
- Measure login's wordmark destination in the shared floating header and crossfade into exact-size text during the final glide, removing the abrupt end-of-flight text swap.
- Share login's gentle easing with the header fade/reveal, including a subtle lift and scale; morph login into the floating header's inset, radius, and wordmark position on mobile and align desktop docking radius.
- Keep the news-feed header fully visible for 192px of downward travel, then fade over another 1000px; reveal it after just 20px upward anywhere in the feed, with a smooth transition and touch-through while hidden.
- Float native and mobile-web tab headers over the scrolling page with shared measured content insets, exposing page content through the rounded corners and surrounding gaps.
- Remove the gold separator bars from shared headers and native/mobile-web bottom navigation.
- Inset shared headers and bottom navigation with rounded corners on all four sides across native and mobile web; align desktop masthead and sidebar rounding with the same theme radius.
- Make dining BLL transaction tests use a fixed clock and cover swipes immediately before, exactly at, and immediately after the current Sunday-midnight UTC reset. Campus timezone policy remains to be confirmed.

## [0.8.0] - 2026-10-31

### Added
- **Campus Map Phantom Page**: Safety opens the bundled map inside the native p\
ager. Swipe right on the header, tap Back, or use Android Back to return to Saf\
ety; map dragging remains independent.
- **Phantom Page Lifecycle Tests**: Cover transition completion, rapid reopen, \
gesture cancellation and thresholds, rotation, activity resume, parent navigati\
on, and trailing-slot visibility.

### Changed
- Reuse the standard header and map body across the native phantom page and the existing web/direct-link route. Preserve map pan/zoom controls, offline data, and the existing load-error message.
- Isolate the new subpage lifecycle in a reusable hook; keep the map rendered until its close animation finishes.

## [0.7.1] - 2026-10-29

### Fixed
- **Login Screen Password Handler Syntax & Build Recovery**: Repaired corrupted `handlePasswordChange` callback in `client/src/components/login-screen.tsx` where an accidental code fragment duplication caused TypeScript syntax compilation errors (`TS1005`, `TS1128`) and broke application startup and bundling. Restored password masking logic with `processPasswordMaskInput`.

## [0.7.0] - 2026-10-28

### Added
- **Relational Database Model & Supabase Architecture (SD2)**: Designed and implemented a production-grade 3NF relational data model on PostgreSQL/Supabase documented in `docs/DATABASE_DESIGN.md`. Authored initialization migrations `server/db/migrations/001_initial_schema.sql` (17 tables, triggers, and full-text search indexes) and `server/db/migrations/002_rls_policies.sql` (PostgreSQL Row-Level Security policies enforcing data isolation by `auth.uid()`).
- **Autonomous Dining Engine & Ledger Triggers**: Implemented self-authoritative dining replacement for Calvin's legacy Transact system with an immutable transaction ledger (`dining_transactions`), atomic balance trigger (`apply_dining_transaction`), time-windowed weekly swipe calculations (`date_trunc('week')`), and support for weekly Core plans and semester block plans.
- **Layered Backend Architecture (DAL & BLL)**: Built clean separation of concerns with Database Access Layer (`server/dal/`: student, dining, clubs, posts, safety, directory) and Business Logic Layer (`server/services/`).
- **Cryptographic Club Claim Codes & Role-Free Authorization**: Added salted SHA-256 claim code verification and normalization for club claiming. Completely removed club roles: claiming a club grants posting authorization as that organization directly via `club_memberships` without role hierarchy. Post accountability is strictly enforced via database check constraint and RLS requiring `author_student_id` on all club announcements. Restricted system roles in `students.role` to `'student'`, `'moderator'`, and `'admin'`.
- **FERPA Directory Onboarding & Privacy**: Added `DirectoryOnboardingModal` inheriting `ModalDialog` to prompt students on initial sign-in, keeping student records unlisted by default in compliance with FERPA.
- **BLL Unit Test Suite & In-Memory Mock DAL (VV7, VV10)**: Created 4 comprehensive BLL test suites in `server/__tests__/bll/` using Node's native test runner (`node --test`) and an in-memory test double `mock-dal.js`.
- **Live Supabase Cloud Connection & Non-Social Privacy Invariant**: Verified live cloud connectivity via `server/scripts/test-db-connection.js` with Data API privilege grants (`003_grant_api_privileges.sql`). Enforced strict omission of `follower_count` across all DAL projections to ensure Knightly remains informative and free of social media metrics. Added `server/.env.example`.
- **Unified Posts & Supabase Feed Client Integration (Workstream 1)**: Integrated Expo client with backend Unified Posts API (`/api/posts`). Created `client/src/services/posts-api.ts` and `client/src/utils/post-database-adapter.ts`. Connected `FeedContext` to fetch real posts from Supabase on mount and persist newly authored club flyers directly to the database with server-authoritative timestamps and student author accountability (`author_student_id`). Preserved offline resilience with fallback to isolated seed data (`defaultPosts` & `CALVIN_EVENTS_SEED`). Added automated background synchronization of scraped Calvin Drupal events on server startup, added `DELETE /api/posts/:id` and `POST /api/events/sync` routes, and expanded test suite with `client/tests/posts-api-and-db-sync.test.ts`.
- **Club Claiming & Follow Subscriptions Database Integration (Workstream 2)**: Added `client/src/services/clubs-api.ts` providing client interfaces for `fetchClubsApi`, `claimClubApi`, `fetchFollowedClubsApi`, `followClubApi`, and `unfollowClubApi`. Connected `ClubFollowContext` to synchronize followed organizations to the `club_follows` table in Supabase in the background while preserving synchronous O(1) Set lookups. Connected `ClubLeadershipContext` to persist claim code authorizations to Supabase. Connected `ClubsDirectoryView` to asynchronously refresh directory listings from the cloud database while preserving instant initial render from `CALVIN_CLUBS`. Added follow and membership REST endpoints in `server/server.js` (`GET/POST/DELETE /api/clubs/follow`, `GET /api/clubs/memberships`), and created comprehensive invariant test suite `client/tests/clubs-api-and-claim-sync.test.ts`.
- **Student Profile & FERPA Directory Onboarding Database Integration (Workstream 3)**: Added `client/src/services/student-api.ts` with `fetchStudentProfile` and `updateDirectoryPreferenceApi`. Connected `AuthContext` to asynchronously synchronize student profile attributes (academic standing, major, minor, class year, physical card barcode) with Supabase while maintaining instant synchronous first-frame sign-in. Connected `_layout.tsx` to mount `DirectoryOnboardingModal` whenever a student has not yet consented to campus directory preferences (`directory_prompted = false`), adhering to FERPA by keeping student records private by default. Connected `card.tsx` to dynamically render authenticated student credentials and variable-length barcodes (`00000{studentId}00`). Updated `student-dal.js` and in-memory mock DAL to transparently resolve both UUIDs and 7-digit student IDs. Added comprehensive invariant tests in `client/tests/student-api-and-ferpa-sync.test.ts`.
- **Autonomous Dining Services & Meal Swipes Integration (Workstream 4)**: Created `client/src/services/dining-api.ts` providing `fetchDiningVenuesApi`, `fetchDiningSummaryApi`, and `recordDiningTransactionApi`. Integrated `KnightIdCardSection`, `MealPlanStats`, and `DiningHallsSection` to dynamically read live account balances, remaining meal swipes (synchronized to the Sunday 12:00 a.m. weekly reset cycle), KnightBucks, and Dining Dollars from Supabase `student_dining_accounts` and `dining_venues`. Updated `dining-dal.js` to automatically resolve 7-digit student IDs to primary account UUIDs. Preserved complete offline resilience with automatic fallback to isolated seed data (`diningHalls`, `mealPlan`, `CALVIN_MEAL_PLANS`). Added comprehensive invariant tests in `client/tests/dining-api-and-transactions.test.ts`.

### Fixed
- **Post Persistence Across Sessions & Offline Resilience**: Fixed issue where authored flyers were lost across sessions by integrating persistent local storage caching (`knightly_local_authored_posts`) in `client/src/context/feed-context.tsx` alongside backend REST API synchronization. Authored posts now persist immediately upon creation and survive app reloads even during network dropouts, seamlessly synchronizing with Supabase when online.
- **Express Payload Size & Server Diagnostics**: Increased Express JSON body limit in `server/server.js` from 100KB to 50MB (`express.json({ limit: '50mb' })`), resolving `PayloadTooLargeError` HTTP 413 rejections when uploading high-resolution cropped flyer banners. Added structured server-side and client-side logging for post creation, retrieval, and error diagnostics.
- **Synchronous Follow State Persistence**: Added user-scoped local storage persistence (`knightly_followed_club_ids_${accountId}`) in `client/src/context/club-follow-context.tsx` so followed club subscriptions (and newly authored club affiliations) are available synchronously on the first frame of app reload, ensuring authored club flyers are never hidden by the default "Following" feed scope.
- **Universal API Dynamic Resolution**: Enhanced `client/src/services/api-config.ts` to dynamically resolve `window.location.hostname` on web browsers and safely unwrap `expo-constants` across physical mobile devices and local dev machines.
- **Development Process Runner Hardening**: Hardened `scripts/dev.js` to isolate `stdin` from the backend process, monitor for child process exits, and clearly report port conflicts (EADDRINUSE) or server exceptions.
- **Dynamic Relative Timestamp Ticker & Scraped Event Age Preservation**: Added a dynamic 30-second relative timestamp ticker in `client/src/components/post-card.tsx` so card footer timestamps continuously transition in real time ("Just now" -> "X minutes ago" -> "1 hour ago" -> "X days ago") without requiring app reloads. Scraped Drupal events now record the server clock on initial ingestion and preserve their original `posted_at` and `created_at_ms` timestamps indefinitely across subsequent scraper intervals in `server/dal/posts-dal.js`, preventing duplicate post entries via `onConflict: 'external_event_id'`.
- **Clubs Directory Search & Tagline Removal**: Removed `tagline` from the `Club` model and directory cards across client, server, and seed datasets, standardizing exclusively on `name`, `category`, and `description`. Updated multi-vector search predicate in `clubs-directory-view.tsx` with safe null-coalescing guards (`(club.name ?? '')`, `(club.description ?? '')`, `(club.category ?? '')`, `(club.location ?? '')`), resolving unhandled `toLowerCase` exceptions.
- **Universal Student Profile & Persona Deprecation**: Migrated John Doe from mock fixture UUID `00000000-0000-0000-0000-000000000042` to a genuine cryptographically random Version 4 UUID (`9b919086-788b-48de-85c6-df9a204f05c5`) in the live Supabase PostgreSQL database, updating all relational foreign keys across `student_dining_accounts`, `club_follows`, `posts`, and `club_claim_codes`. Completely eliminated all hardcoded `isJohn` code branches from `AuthContext`, `LoginScreen`, `ClubLeadershipContext`, and `ClubFollowContext`. Implemented automatic student auto-provisioning in `server/dal/student-dal.js` (`provisionStudent`) so that logging in as any Calvin student automatically provisions a personal profile with random v4 UUID, 7-digit ID, barcode, and Core 14 meal plan in Supabase. Converted static fallback constants in `client/src/data/student.ts` into a neutral generic guest template (`"Calvin Student"`, `"2400001"`).
- **Profile Modal Student ID Resolution**: Fixed profile sheet (`client/src/components/header-avatar.tsx`) and card view (`client/src/app/card.tsx`) displaying internal PostgreSQL primary key UUIDs (`00000000-0000-0000-0000-000000000042`) instead of 7-digit student numbers by prioritizing `user.studentId` / `user.cardNumber` and suppressing hyphenated UUID strings.
- **Client API Dynamic Resolution**: Corrected platform and test environment detection in `client/src/services/api-config.ts` so web browsers and mobile devices reliably resolve the active Express backend (`http://localhost:3000/api` or LAN IP) instead of falling back to isolated test ports.
- **Feed Timestamp Authority & Student Post Ordering**: Fixed `server/dal/posts-dal.js` `upsertScrapedEvent` to preserve original `posted_at` and `created_at_ms` timestamps during automated Drupal syncs, preventing re-scraped campus calendar events from displacing newly authored student club flyers at the top of the feed. Seeded all 23 Calvin clubs into the Supabase database and added polymorphic UUID student ID resolution to `server/dal/clubs-dal.js`.
- **Desktop Web Login Input Focus**: Resolved issue where username and password text inputs could not be focused on desktop web by only rendering `TouchableWithoutFeedback` on native platforms and assigning `zIndex: 20` to the login form container.
- **Login Footer Text Encoding**: Replaced corrupted bullet character mojibake (`Â·`) in the campus address footer with Unicode escape `\u2022`.

### Reverted
- **Login Screen Modularization Revert**: Reverted `client/src/components/login-screen.tsx` back to its pre-modularization single-file implementation (commit `1a5ea85` / `b4fbc66~1`), consolidating login flight animation shared values, layout measurements, masked password inputs, and container shrinking into a unified component. Removed modular subcomponent files (`login-flight-container.tsx`, `login-form-fields.tsx`, `login-footer.tsx`, and `use-login-flight.ts`) and aligned Suite 10 tests in `auth-and-student.test.ts` to enforce Reanimated worklet thread-boundary invariants directly on `login-screen.tsx`.

## [0.6.1] - 2026-10-27

### Changed
- **Expo SDK 58 & React Native 0.88 Upgrade**: Upgraded core framework dependencies: Expo SDK to 58.0.19, React Native to 0.88.0, React to 19.3.0, React Native Reanimated to 4.7.1, React Native Gesture Handler to 3.3.0, Expo Router to 58.0.26, and React Native WebView to 14.0.1.
- **React Native 0.88 Type Conformance**: Updated ref typing and event handlers to native instance types (ViewInstance, TextInputInstance, ScrollViewInstance, TextInputContentSizeChangeEvent, TextInputKeyPressEvent) across form components, modal dialogs, and navigation triggers.
- **Anti-Monolith Invariant Test Relaxation**: Updated test assertions across `auth-and-student.test.ts`, `dining-and-services.test.ts`, and `post-composer.test.ts` to enforce the universal `< 1000` line anti-monolith limit without brittle sub-caps.
- **Clarified Versioning Policy**: Updated `AGENTS.md`, `MULTI_DEV_WORKFLOW.md`, and `version.ts` to explain baseline anchoring and single increment rules clearly without examples.

---

## [0.6.0] - 2026-10-15

### Added
- **Campus Map**: Added an in-app campus building map with zoom controls, panning, keyboard controls, and Fit Map button.
- **Separate Web & Native Viewers**: Created `campus-map-view.tsx` and `campus-map-view.web.tsx` using bundled SVG map data.
- **SRS Document Comprehensive Overhaul**: Extensively overhauled `docs/SRS_Document.md` to cover all subsystems, domain invariants (13-category taxonomy, server timestamps, placeholder fingerprinting, 16:9 crop geometry, starfield density, phantom tabs), database schemas, and hardware interfaces.

---

## [0.5.1] - 2026-10-11

### Added
- **Campus Safety Anti-Monolith Modularization**: Refactored `safety.tsx` into a 24-line router delegating between `SafetyMobileView` and `SafetyWebView`. Extracted `safety-sections.tsx` (`SafetyEmergencyButton`, `SafetyQuickAssistCard`, `SafetyAlertsSection`, `SafetyNumbersSection`) shared across web and mobile with zero code duplication.
- **Campus Dining Anti-Monolith Modularization**: Refactored `dining.tsx` from a 387-line monolith into a 22-line router delegating to `DiningMobileView` and `DiningWebView`. Extracted shared sections (`KnightIdCardSection`, `DiningHallsSection`, `DiningMenuSection`).
- **Campus People Directory 1â€“5 Column Responsive Grid**: Upgraded `DirectoryScreen` to scale dynamically from 1 to 5 columns matching Home Feed breakpoints and integrated `FeedEmptyState`.
- **Campus Clubs 5-Column Parity**: Aligned `ClubsDirectoryView` to scale from 1 to 5 columns using `resolveFeedColumnCount` and dynamic container widths.
- **Favorite Posts Functionality**: Added ability for students to favorite posts via heart icon and filter by favorites.
- **Safety Domain Invariant Test Suite**: Added Suite 12 to `dining-and-services.test.ts` verifying router brevity, shared section imports, and desktop layout constraints.

### Fixed
- **Campus Clubs & Card Back Navigation Resilience**: Eliminated unhandled `GO_BACK` warning and unresponsive back buttons across Campus Clubs and Student ID screens by checking `router.canGoBack()` and safely falling back to root tabs.
- **Dining & Safety Monoliths**: Eliminated 500+ lines of monolithic inline layouts across `dining.tsx` and `safety.tsx`.

---

## [0.5.0] - 2026-10-10

### Added
- **Reusable Input Template (`FormTextInput`)**: Consolidated text input primitive across web and mobile with Calvin Gold borders, gold carets, and browser outline suppression.
- **Feed Tab Search & Category Filter Chips**: Integrated canonical `SearchField` and 13-category `ChipRow` directly into feed controls for 0-click keyword and category filtering.
- **Unified Post Form Controls**: Extracted shared `PostTitleSection`, `PostDescriptionSection`, and `PostLocationSection` to keep placeholders and length limits in parity across mobile and web.
- **Shared Feed Page Controls (`feed-controls.tsx`)**: Consolidated `FeedSearchField`, `FeedFilterChips`, `FeedFollowingBanner`, and `FeedEmptyState` templates for single-source-of-truth feed search, chips, and empty states.
- **Campus Clubs 2-Column Desktop Studio**: Added 2-column desktop layout (profile & logistics on left, announcements stream on right) to `ClubDetailView`.
- **Enterprise Test Infrastructure (1,015+ Tests / 143+ Suites)**: Doubled automated test coverage with headless E2E user journeys, human interaction fuzzing, and concurrency stress tests. Consolidated 22 fragmented test files into 11 cohesive domain suites.
- **Template Architecture Invariant**: Mandated template-level consolidation across repeated controls (buttons, inputs, modals, tabs) in `AGENTS.md` and `docs/CodingStandard.md`.

### Fixed
- **Motionless Home-Swipe Tab Desynchronization**: Resolved tab desync between content, header, and bottom bar on app resume by establishing a single source of truth (`activeTabIndex`), pure derived headers, and safe screen dimension resolution.
- **Claim Club Setup Success Header Latency**: Resolved delay where top header stayed stuck on "Complete Profile" after tapping "Got it" by synchronously resetting `claimSetupState.isOpen`.
- **Feed & Directory Empty State Consolidation**: Replaced duplicate inline empty cards and reset buttons across Feed, Campus Clubs, and People Directory with the unified `FeedEmptyState` template. Added web outline suppression and gold carets to `SearchField`.
- **Web Form Focus Outlines & Carets**: Standardized text carets and focus rings across post composer fields on web to match mobile brand styling.
- **Mobile & Web Input Divergence**: Purged duplicated inline text inputs across `PostMobileView` and `PostWebView` in favor of shared template sections.

---

## [0.4.4] - 2026-10-05

### Added
- **Mobile Feed Scope Toggle**: Added "Following" and "All Campus" toggle with contextual search bar and "All" category filter.
- **Centralized Feed Filter Helper**: Added `filterFeedPosts` supporting category sets, keyword search, and following-scope campus-wide inclusions.

### Fixed
- **Feed Virtualization & Performance**: Optimized mobile feed rendering with `ScreenFlatList` virtualization and deferred search filtering to eliminate toggle lag.
- **Feed Card Margins**: Added standard 16px horizontal card margins on mobile.

---

## [0.4.2] - 2026-10-05

### Fixed
- **Desktop Sidebar Hover Expansion**: Fixed label text wrapping artifacts during sidebar expansion and eliminated visual duplication during the web login flight handoff.

---

## [0.4.1] - 2026-10-05

### Added
- **Desktop Web Collapsible Sidebar**: Added hover expansion (76px to 270px) and pin toggle for the desktop navigation rail.
- **Sign-in Flight Animation**: Added smooth masthead docking transitions from the login screen to the desktop sidebar.

---

## [0.4.0] - 2026-10-05

### Added
- **Calvin Events Scraper & REST API**: Live crawler for `calvin.edu/events/all` with caching and `GET /api/events` endpoint.
- **Offline Seed Resilience**: Pre-scraped fallback dataset (`calvin-events-seed.ts`) and sync CLI tool for zero-crash offline operation.
- **Placeholder Image Fingerprinting**: Detects generic Calvin line-art graphics via SHA-256 hashes, replacing them with preset banners while preserving custom photos.
- **Event Time Range Inputs**: Added optional start and end time fields with chronological validation.

### Changed
- **Starfield Area Density**: Converted starfield to standard 1.3 stars per 10,000 pxÂ² with 5:3:1 depth scaling.
- **Expo Framework Update**: Patched Expo core from `~57.0.24` to `~57.0.26`.

---

## [0.3.0] - 2026-10-01

### Added
- **Decoupled Banner Colors & Patterns**: Expanded simple banners to 16 collegiate colors and 16 vector patterns (256 combinations) with symmetrical 8Ã—2 selector grids.
- **Layered Feed Rendering**: Added vector pattern overlays on cards with companion accent tinting.

---

## [0.2.2] - 2026-10-01

### Added
- **Animated Follow Button**: Added 3D roll and color interpolation on club follow actions.

### Fixed
- **Success Modal Centering**: Ensured checkmark halo stays centered cross-platform using native `Icon` components.

---

## [0.2.1] - 2026-10-01

### Added
- **Dynamic Post Timestamps**: Added relative time formatting ("Just now", hours, days) with timezone support.
- **Feed Chronological Sorting**: Implemented `sortPostsByDate` ensuring announcements order newest first.
- **Auto-Commit Photo Crop**: Switching tabs in the composer automatically commits active photo crops.

---

## [0.2.0] - 2026-10-01

### Added
- **Claimable Demo Clubs**: Added Knights Robotics and Abstraction claim codes in the Club Claim modal.
- **Directory Staff & Faculty Catalog**: Added 11 department profiles with privacy-compliant filtering.
- **Split Banner Selection**: Added side-by-side photo upload and preset banner pickers.

---

## [0.1.0] - 2026-09-18

### Added
- Baseline Knightly application launch.
- 4-tab bottom navigation with smooth camera glide and horizontal pager state machine.
- Dining swipe and Knight Dollars dash meters.
- Interactive post creation with banner image upload and 16:9 cropping.
- Club claim modal with Calvin Maroon and Gold brand identity system.
- Campus clubs feed and following system.
