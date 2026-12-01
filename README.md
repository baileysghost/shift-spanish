# Shift Spanish

A mobile Spanish practice app for a Los Angeles restaurant worker. The app bundles 300 restaurant phrases and 500 everyday phrases. You can try the curriculum immediately. Sign in to keep your progress, sync between devices, or use private features.

## First shift

1. Open the production site in Safari. Tap the profile icon and request a sign-in email with the approved owner address.
2. Open the emailed link. If it redirects to the wrong site, request a fresh email, copy the unopened sign-in link, and paste it in **Use a sign-in link on this device** in the app. For seamless links, set the production URL as Supabase Authentication → URL Configuration → Site URL and add it to Redirect URLs.
3. On iPhone, open Safari’s Share menu, choose **Add to Home Screen**, enable **Open as Web App** if offered, and tap **Add**. Sign in inside the installed app if needed.
4. Start Daily Training or try the placement check under Learn. Mark a phrase urgent to prioritize it before your shift. Open Audio Training and configure the playlist before driving. Use a device with an installed Spanish voice. Physical iPhone playback with the screen locked has not been verified.

## Deployment and costs

GitHub main deploys to the dedicated Vercel Hobby project. The dedicated Supabase project belongs to a Free organization. Gemini runs exclusively on the server. Configure GEMINI_API_KEY as a sensitive production variable in Vercel using a Google project with billing disabled. Redeploy after changing variables. GEMINI_MODEL selects gemini-3.1-flash-lite. Actual project-specific limits appear in Google AI Studio. No paid fallback exists. Default application limits are five new requests per minute and 25 daily. Set AI_DAILY_LIMIT for the server ceiling and choose a lower limit in Profile. Provider rejection counts as an attempted request. Cache hits skip quota reservation. Without credentials or quota, bundled study and saved learning materials continue to work.

## Data and authentication

The dedicated project's registration trigger permits only an email preconfigured by its administrator. Email verification and an owner check guard private reads and writes. A public visitor can study the bundled curriculum in transient memory. Their practice is discarded on refresh. An authenticated owner’s IndexedDB cache supports offline practice on a trusted device. Explicit sign-out removes the local owner cache. Offline speech depends on the available device voices. Browser speech recognition can require internet access.

SQL migrations live in supabase/migrations. An administrator provisions exactly one email in shift_private.owner. The production address is deliberately absent from source control. Run scripts/seed.mjs after changing the curriculum, then apply supabase/seed.sql. Re-running the seed upserts by stable ID. Study documents hold owner settings, phrase edits, FSRS cards, attempts, journals, chat history, game records and progression. Each document has a version for optimistic concurrency. Concurrent additions merge, conflicting fields prefer the local edit and scheduling state prefers the most recent review. Failed writes stay queued. Private AI tables store cache entries and usage events.

## Development

Install the pinned dependencies with npm ci. Copy .env.example to .env.local and configure the dedicated project. Use npm run dev, npm run typecheck, npm run lint, npm test and npm run build. For browser checks against a running production build, run tests/mobile.mjs and tests/offline.mjs with Node. TEST_BASE_URL sets the origin and CHROMIUM_PATH optionally selects a supported browser executable.

## Implementation checklist

- [x] Owner registration guard, row-level security, authentication UI and versioned storage.
- [x] Bundled curriculum, translator and conversation server routes, searchable personal phrasebook, manual editing, JSON/CSV phrase and review backups.
- [x] Persistent FSRS learning items, five competencies, adaptive daily sessions and six exercise games.
- [x] Bundled restaurant roleplay, on-demand scenario generation, conversation tutor, placement, patterns and two guided programs.
- [x] Hands-free playlists, shift journal, goal and streak tracking, XP, achievements, weekly challenges, progress analytics, installable app shell and offline study.
- [x] Curriculum uniqueness, review scheduling, backup round-trips, three-way data merge and mobile navigation checks.
- [ ] Verify real Gemini translation, tutor and generated scenario using the owner's free-tier key.
- [ ] Complete a real owner mailbox sign-in and verify learning progress synchronizes between two owner devices.
- [ ] Verify iPhone installation, microphone, speaker quality and locked-screen audio on a physical device.

## Verification and limitations

The database was seeded and its 300/500 counts verified. Transactional database checks verified blocked registration, owner-only study records, AI cache reuse and quota refusal. Browser tests used a 390 × 844 Chromium viewport, plus isolated audio tests with simulated speech. Automated tests cannot grade the quality of an actual device's Spanish voices or validate Google's live tutor without a key. Timed scores do not certify proficiency. Free-text grading compares accepted forms rather than recognizing every possible paraphrase. Study time in Profile measures time answering exercises. The 30-day and 90-day programs advance by successful practice days and can be resumed after missed days.
