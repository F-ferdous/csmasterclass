@AGENTS.md

# CS Masterclass — project notes & progress log

Website + admin/student dashboards for a Computer Science teacher (Cambridge IGCSE/O Level
0478/2210, Class 9–12, Cambridge & Edexcel) who coaches at **Mirpur Academia** and **Uttara QED**
(Dhaka) and sells their own books. Owner's name is a placeholder ("Your Name" in `lib/site.ts`) and
must **never appear on the Home page**.

**Keep this file current:** when a task is finished, update "Status" and "Next up" below.

## Stack

- **Next.js 16.4.6 (App Router, Turbopack)** with `cacheComponents: true` + `partialPrefetching: true`.
  This is NOT the Next.js in training data — read `node_modules/next/dist/docs/` before using an API.
- React 19, TypeScript, **Tailwind CSS v4** (tokens in `app/globals.css` `@theme inline`).
- **Motion** (`motion/react`) for animation, **Lenis** smooth scroll, `lucide-react` icons.
- **Firebase** (client SDK v13): Auth (**admins only**, sign in at **/admin-login**), Firestore, Storage, Analytics. Students have
  **no Firebase Auth** — they sign in at **/login** with **email (username) + mobile number (password)**; see "Student accounts" below.
  **Storage** enabled 2026-10-14 (bucket `cs-masterclass.firebasestorage.app`, rules deployed from `storage.rules`).
- Font: **Roboto only** (user's choice). Light/dark theme toggle (`data-theme` on `<html>`, saved in localStorage).

## Run / build / deploy

- Dev server: `npm run dev` — the user wants it **kept running in a Terminal tab** until they say stop
  (the Browser-pane preview server gets killed when idle). Local: http://localhost:3000.
- **Never run `npm run build` while the dev server is running** (Turbopack font errors). Stop it, `rm -rf .next`, build, restart.
- If styles/fonts look stale: stop server, `rm -rf .next`, restart.
- Checks: `npx tsc --noEmit` and `npx eslint .` (both must be clean).
- Firestore rules: edit `firestore.rules`, validate with
  `npx firebase-tools deploy --only firestore:rules --project cs-masterclass --dry-run`, then deploy without `--dry-run`.
  CLI is logged in as the owner. `.firebaserc` default project = `cs-masterclass`.
- Config: `.env.local` (git-ignored) holds the Firebase web config, `SESSION_SECRET` and the VAPID keys.
- **Hosting: Firebase App Hosting**, backend **`csmasterclass`** in **`us-east4`**, created 2026-10-23 in the console and connected
  to GitHub `F-ferdous/csmasterclass`, branch `main`, root `/`. **Every push to `main` deploys automatically.**
  **Custom domain `cs-masterclass.com`** live 2026-10-23 (= `site.url`). The old App Hosting address
  csmasterclass--cs-masterclass.us-east4.hosted.app 308-redirects to it via `proxy.ts` (checks Host / X-Forwarded-Host /
  Forwarded; a next.config `has: host` redirect did NOT fire on App Hosting). `www.cs-masterclass.com` added to App Hosting 2026-11-19 (via the API) as a 301 redirect to the apex — **waiting on the owner's DNS**: at the registrar remove the `www` CNAME → cs-masterclass.com, add `www` A 35.219.200.198 and `www` TXT `fah-claim=023-02-4e58b2a8-99b2-4991-bc48-20cb1a19be28` (ownership was OWNERSHIP_MISMATCH until then; cert already covers *.cs-masterclass.com).
  `apphosting.yaml` holds the public `NEXT_PUBLIC_*` values (BUILD + RUNTIME) and references the Secret Manager secrets
  `SESSION_SECRET` (random, never change — signs every student out) and `VAPID_PRIVATE_KEY` (same as `.env.local`); the backend
  was granted access with `apphosting:secrets:grantaccess --backend csmasterclass --location us-east4`. Leave the console's
  env/secrets section empty — everything lives in `apphosting.yaml`. Server credentials = the App Hosting compute service account
  (`firebase.sdkAdminServiceAgent`). Earlier attempts (2026-10-22: CLI-created App Hosting backend, Firebase Hosting web frameworks)
  were removed; `cs-masterclass.web.app` is disabled. The hosted.app address is in Firebase Auth → Authorized domains (added 2026-10-23,
  cs-masterclass.com too). Firebase Hosting's web-frameworks mode only supports Next ≤ 16.0.
- Git: work on **`main`** (`site-build` is an old branch at the same commit as of 2026-10-23). Remote `origin` =
  https://github.com/F-ferdous/csmasterclass (**public** repo); `main` tracks `origin/main`. Commit and push only when the
  user asks. Never commit `.env*` (except `.env.example`) or `service-account*.json` — both are git-ignored.

## Conventions (follow these)

- Route groups: `app/(site)` public pages (navbar+footer), `app/(auth)` login/signup/forgot-password
  (split layout with inspirational side panel — no books there), `app/admin/*` admin dashboard,
  `app/dashboard/*` student dashboard.
- Auth-gated client pages: every page + layout under `/admin` and `/dashboard` exports
  `export const instant = false;` (otherwise Next 16 "instant-unrendered-segment" dev error).
- Pages using `useSearchParams` are wrapped in `<Suspense>`.
- Never pass icon components/functions from a server page to a client component (look them up client-side).
- Redirects belong in `next.config.ts` `redirects()` (e.g. `/account → /dashboard/profile`), not in a page.
- Shared dashboard chrome: `components/dashboard/frame.tsx` (`DashboardFrame`). The sidebar menu (`SidebarNav`) scrolls on short
  screens: compact spacing below 820px height, current page kept in view, "More" hint when links are hidden (2026-10-23 —
  on 768–900px-tall laptops Orders/Payments/Reports were below the fold with no hint). Content max width `max-w-7xl`. Nav configs:
  `components/admin/nav.ts`, `components/dashboard/student-nav.ts` (`soon: true` → placeholder page via `[section]`).
- Admin UI primitives: `components/admin/ui.tsx` (PageHeader, Drawer/DrawerBody/DrawerFooter, Field, Segmented, buttons, EmptyState).
- All clickable elements get `cursor: pointer` globally (base layer in globals.css).
- **Deploy version skew (2026-10-24):** a tab opened before a deploy calls Server Functions the new build doesn't have → server logs
  "Failed to find Server Action" (409) and the form shows a network error. `components/layout/update-watcher.tsx` (root layout) compares
  the build it started on with `/api/version` (reads `.next/BUILD_ID`; empty in dev = watcher off) when the tab comes back into view:
  reloads if nothing was typed (once per build), else shows a Refresh bar. Forms can call `checkForUpdate()` after a failed call.
  Not using `next.config` `deploymentId` (needs one id shared by build and runtime; App Hosting gives none).
- **Never use the bare `hidden` class with a breakpoint to show something** (`hidden lg:block`). Write `block max-lg:hidden`
  instead. Browser extensions inject `.hidden{display:none!important}`, which kept the dashboard sidebar hidden and squeezed the
  page into a 272px column on the owner's desktop (fixed 2026-10-23 across 23 places).
- Charts: plain SVG in `components/admin/charts.tsx`, following the dataviz skill. Series colours are
  validated tokens `--series-1..4` (green, ember, blue, gold; separate dark values). Re-run the palette
  validator before changing them. Every chart has a table view + tooltip.
- After writes that affect public cached pages call `refreshBooks()` / `refreshCoaching()` from `components/admin/refresh.ts`
  (they pass the admin's ID token to the admin-checked server actions in `app/actions.ts` → tags `books` / `coaching`).
- Student data hooks (`useStudentData`) only fetch once `useStudentSession()` has a student — never call student Server
  Functions for signed-out visitors. Modules the server imports (`app/student-data.ts`) must not be marked `"use client"`.
- SEO files: `app/robots.ts`, `app/sitemap.ts` (books from `getBooks()`; /about only once `ownerName` is set),
  `app/opengraph-image.tsx` (default share preview). All absolute URLs come from `site.url`.
- **SEO (added 2026-10-23):** every public page exports `pageMetadata({ title, description, path })` from `lib/seo.ts` (canonical link,
  Open Graph/Twitter card; setting openGraph drops the file-based OG image, so the helper names `/opengraph-image` itself).
  Structured data via `<JsonLd>` (`components/seo/json-ld.tsx`) + builders in `lib/seo.ts`: Home = EducationalOrganization (centres
  as Places) + WebSite + FAQPage; course pages = Course + Breadcrumb + FAQPage; /books = ItemList; book pages = Book(+Product with
  BDT offers when priced). FAQ section component `components/sections/faq.tsx` (Home FAQs in `lib/content.ts` `faqs`).
  Course guide pages `/o-level-computer-science` and `/a-level-computer-science` (content in `lib/courses.ts`, layout
  `components/sections/course-page.tsx`, linked from Teaching + footer "Courses"). Login/forgot-password and placeholder About are noindex.
  `site.googleVerification` (lib/site.ts) = optional Search Console HTML-tag code.

## Admin access

- Admins sign in at **/admin-login** (Firebase Auth email + password; `components/auth/admin-login-form.tsx`). `/admin` redirects
  signed-out visitors there. Admin password reset: /forgot-password (email link). Students never use Firebase Auth.
- Owner admin account: **admin@cs-masterclass.com** (always admin by email — `lib/admins.ts` + `isAdmin()` in rules).
- Anyone else becomes admin by creating them in Firebase Auth and setting `users/{uid}.role = "admin"` (console). `users` holds admins only.
- After sign-in: admins → `/admin`, students → `/dashboard` (unless `?next=`). An admin email typed on /login gets "this is an admin account".

## Firestore data model (see `firestore.rules`)

| Collection | Purpose | Access |
|---|---|---|
| `users/{uid}` | **admin** profiles only (Firebase Auth uid) | own read; admin write |
| `students/{id}` | id = registration id. name, **email** (lowercase, unique — the username), phone, **phoneKey** (8801… — the password is compared against this), parentPhone, classLevel, locationId, batchId (= confirmed batch), photoURL, **booksOwned**, status (active/disabled), **sessionVersion** | admin read/write; students go through the server |
| `students/{id}/private/auth` | old scrypt hashes from before 2026-10-23 — **no longer used** (left in place, not deleted) | **server only** |
| `loginAttempts/{sha256(studentId or email)}` | failed sign-in count / lock until | server only |
| `locations` | coaching centres | public read, admin write |
| `batches` | classLevel, locationId, name, board, `sessions[{day,start,end}]` (per-day times), seats, **fee** (BDT/month), status, notes | public read, admin write |
| `enrollments` | registrations (`uid: ""`, source signup, phoneKey, parentPhone — server-written) and batch-change requests (source profile): pending → confirmed/waitlisted/rejected/cancelled | students create own `profile` requests only; admin decides (registrations via server) |
| `enrollmentSecrets/{id}` | old: password hashes from registrations before 2026-10-23 — **no longer written**; deleted when that registration is confirmed | server only |
| `attendance/{batchId}_{YYYY-MM-DD}` | register: `records{uid: present/late/absent/excused}`, note | admin only |
| `studentAttendance/{uid}` | student's own copy: `records{sessionId: {batchId,date,start,end,mark}}`, written with each register save | own read; admin write |
| `tests/{id}` | title, type (class-test/mock/quiz), paper, date, maxMarks, batchIds, `marks{uid: number\|"absent"}`, published | admin only |
| `quizzes/{id}` | online quiz: title, instructions, batchIds, opensAt/closesAt (Timestamps), timeLimit (min, 0 = none), `questions[{id, type mcq\|short, text, options, correct, marks, answer}]`, published, **testId** (linked `tests` doc, type quiz) — `lib/quizzes.ts` | admin only (has the answer key); students go through `app/quiz-actions.ts` |
| `quizzes/{id}/attempts/{studentId}` | startedAt, savedAt, submittedAt, answers{qid: choice index\|text}, autoScore, shortMarks, feedback, score (null until written answers marked), markedAt | admin only; server writes for students |
| `settings/site` | Admin → Settings: `payment{bkash,nagad,rocket,bank,note}`, `fees{9..12}` (monthly tuition), `socials[{label,href}]`, `testimonials[{quote,name,detail}]` — `lib/settings.ts`, read by `getSettings()` (tag `settings`) | public read, admin write |
| `studentResults/{uid}` | `results{testId: {title,type,paper,date,max,score(null=absent),classAverage,highest}}` — synced by `syncResults()` in `lib/tests.ts` on publish/unpublish/save/delete | own read; admin write |
| `homework/{id}` | title, instructions, link, batchIds, dueDate, maxMarks (null = feedback only), visible, **audienceKeys** (`batch:<id>`, empty when hidden) | students of those batches read; admin write |
| `homework/{id}/submissions/{uid}` | link, note, file (Storage `homework/{id}/{uid}/…`), submittedAt; admin adds mark, feedback, markedAt | own read/write until marked; admin all |
| `syllabusProgress/{uid}` | `topics{topicId: {confidence 1-3}}` — topics defined in `lib/syllabus.ts` (0478/2210 for 9–10, 9618 AS/A2 for 11–12) | own read/write; admin read |
| `pastPapers/{uid}` | `papers{"2024-s-12": {score, max, at}}` — catalogue in `lib/past-papers.ts` | own read/write; admin read |
| `pushSubscriptions/{uid}` | `subs{key: {endpoint, keys, device}}` web-push subscriptions | own write; admin read/write |
| `adminPush/{admin uid}` | `subs{key: {endpoint, keys, device, at}}` — admin devices that turned on alerts | **server only** (saved via `saveAdminPush` with the admin's ID token) |
| `parentReports/{YYYY-MM}_{uid}` | month, uid, comment, sentAt (WhatsApp report log) | admin only |
| `announcements` | title, body, category, priority, audienceType/Values, pinned, status, expiresOn | published readable by signed-in users; admin write |
| `payments` | tuition/book/admission/other, month, amount (BDT), method, reference, receivedOn, **bookSlugs** (book payments recorded since 2026-11-19) | own + admin; admin write |
| `resources` | study materials: title, description, kind (pdf/doc/image/video/link), url **or** file{path,name,size,contentType} (Storage `resources/{id}/…`), audienceType/Values, **audienceKeys** (`all`, `class:10`, `batch:<id>`, `location:<id>`; empty when hidden), visible | students read only docs whose audienceKeys match their profile (query must be `array-contains-any` of exactly their keys); admin write. Same check in `storage.rules` |
| `freeResources` | free material for /free-resources: title, description, kind, url **or** file + **fileUrl** (download link, Storage `free-resources/{id}/…`; empty for HTML — served by `/api/free-files/{id}`), **classes** `["9","10"…]`, visible — helpers `lib/free-resources.ts` | public read of visible docs only (query must filter `visible == true`); admin write |
| `books` | book catalogue (falls back to `lib/seed-books.ts` when empty); **forClasses** `{"9": "must"\|"optional"}` (missing → built-in plan by slug); **level** `o-level`\|`a-level` | public read, admin write |
| `orders/{id}` | ref (`CS-YYMMDD-XXXX`), uid (linked student or ""), name, phone, email, address, note, `items[{slug ("bundle" for the bundle), title, kind, price, qty}]`, subtotal, deliveryFee, discount, status (new/confirmed/sent/delivered/cancelled), source (website/whatsapp/phone/in-person), paymentStatus, paymentMethod, paymentRef, paidOn, **paymentId** (matching `payments` doc, type book, `orderId`), adminNote — helpers in `lib/orders.ts` | admin only (every order is placed through the server; `validWebOrder` rule removed 2026-11-19) |
| `mockRegistrations/{id}` | mock exam sign-ups from /mock-registration: name, phone, phoneKey, parentName, parentPhone, parentPhoneKey, classLevel, session, **option** (per-mock/revision/monthly), status pending/approved/rejected, note, welcomedAt — `lib/mock.ts` | admin only (written by the server, `app/mock-actions.ts`) |
| `mockStudents/{id}` | id = registration id. Same fields + status active/disabled, sessionVersion. **Not** in `students` — never shows in batch lists, fees or attendance | admin only; students go through the server |
| `mockExams/{id}` | number (1–14), title, paper, classLevel, session, date, start, end, venue, maxMarks, notes, `marks{mockStudentId: number\|"absent"}`, published | admin only |
| `mockAnnouncements/{id}` | title, body, classLevels (empty = all), session ("" = all), pinned, published | admin only |
| `messages`, `subscribers` | contact form, newsletter | public create, admin read |

## Status — completed

**Public site:** Home (motion hero with an animated CS "machine" — CPU chip + live pseudocode, logic gate, binary and bubble-sort cards in `components/sections/hero-machine.tsx`, velocity marquee, stats (400+ students, 90% A & A*, book count live — `stats` in `lib/content.ts`), pinned horizontal book
showcase with O Level / AS & A Level toggle (`book.level`, editable in Admin → Books), bundle offer, Batches & locations
(`batches-locations.tsx`: shared `CentreCards` + live `BatchSchedule`), pseudocode card, testimonials, newsletter), Teaching — **menu label "Batches"** since 2026-11-19, URL still `/teaching` (coaching centres,
live batch timetable from Firestore with "Join this batch", benefits, Edexcel note), Success, Books (filters since 2026-11-19 in `components/books/book-grid.tsx`: level, "Books for Class N" (books ticked for that class, else that class's level), type, search; no exit animations — they got stuck)
(+ detail page with 3D flip front/back covers, editions & prices, bundle), About (unlisted in nav/footer),
Contact, 404. Favicon, dark/light toggle, Roboto font, pointer cursors.

**Books & prices** (`lib/seed-books.ts`; covers rendered from `book-cover pages/` PDFs, stored in Firebase Storage
`covers/<slug>-front|back.jpg` (public read) and referenced with `coverImage()` in `lib/books.ts` — no local copies):
Handbook 499/1499 BDT, Topical Question Bank 399/999, Past Paper QP 399/999, Topical Notes 150/chapter
or 1200 combined, Mock Exam 449/1399, **AS Computer Science Handbook (9618)** — **Hardcover 1,500 BDT only** (set live in Firestore 2026-11-19); Bundle (the five
0478/2210 books in `bundle.slugs`, not the AS book) 1999 soft / 4500 hard (savings computed by `bundleTiers()`).
- **Per-class book lists** (`suggestBooks()` in `lib/books.ts`, editable per book in Admin → Books → "Suggested on student dashboards"):
  Class 9 must = Handbook + Topical QB, optional = Topical Notes; Class 10 must = Handbook + Topical QB + Past Paper + Mock,
  optional = Topical Notes; Class 11 must = AS Handbook; Class 12 none (sees the whole library).
- Admin → Students → student → **Books bought** ticks (`students.booksOwned`) hide those books from the student's suggestions.
- **Bundle popup** — **turned off 2026-11-19** at the owner's request (removed from `app/(site)/layout.tsx`; component kept, re-add `<BundlePopup>` there to bring it back). Was: 400×300, opens 2.5 s into a visit on
  public pages, once per browser session (sessionStorage `bundle-popup-seen`); headline says "All five O Level books" + "O Level & IGCSE 0478 / 2210".

**Student accounts (no Firebase Auth; changed 2026-10-23 at the owner's request — username = email, password = mobile number):**
- `/signup` → `registerStudent` (`app/student-actions.ts`) writes `enrollments/{id}` (pending, `uid: ""`). **Email is required** (it's the
  username; lowercased; must not belong to another student, an admin, or another open registration). Name, email, mobile number and
  **parent's mobile number are all required** (form + server). No password fields anywhere. The parent's number must differ from the
  student's (compared by `phoneKey`; form, `registerStudent` and the student's own Profile edit — admins can still set anything; added 2026-10-24).
- Admin → Enrollments → Confirm → `decideRegistration` (checks admin ID token) creates `students/{id}`. A registration without an email
  can't be confirmed — the row shows "No email — add it in Review", and Review has an Email field (`placement.email`).
- Sign-in at **/login** (`signInStudentAccount` in `lib/auth.ts` → `signInStudent(email, phone)`): finds `students` by email and compares
  `phoneKey(phone)` (so 017…, +88017…, 017-… all work), then sets a **signed HttpOnly cookie** `__session` (HMAC with `SESSION_SECRET`,
  30 days, `lib/server/session.ts`) + readable flag `cs_student=1`. 5 wrong tries lock the account 10 min (`loginAttempts`). Unconfirmed
  registrations get pending / waitlisted / declined (+ note) messages; disabled students get the generic "don't match".
- Admin → Students: email and phone are editable (`signInProblem()` checks a valid email, unique among students, not an admin, and a valid
  BD mobile) and a "Sign-in details" box shows username + password (= mobile number). Student Profile shows "How you sign in"; only the
  teacher can change either. `changeMyPassword` / `setStudentPassword` / `lib/server/passwords.ts` were removed.
- Welcome WhatsApp message (`lib/welcome.ts`) lists "Email: …" and "Password: your mobile number (…)".
- Tested 2026-10-23: `e2e` script (puppeteer, emulator copy, prod build) — 33 checks × 3 fresh rounds, all passed (signup, duplicate email,
  pending, /admin-login, admin email on /login, confirm + welcome text, phone spellings, profile, sign-out, wrong number, lock, declined,
  disabled, no-email confirm via Review, admin edit duplicate email, phone change).
- Current student: `currentStudent()` / `requireStudent()` in `lib/server/students.ts`. Browser: `StudentSessionProvider` /
  `useStudentSession()` (`components/auth/student-session.tsx`, in the root layout); admins: `useAuth()`.
- **All student data goes through the server**: `app/student-data.ts` (reads + saves, each starts with `requireStudent()`), cached in
  the browser by `useStudentData()` (`components/dashboard/use-student-data.ts`, refetch on focus + every 60 s; `setStudentData` /
  `refreshStudentData` after saves; cleared on sign-out). Files: `/api/student/files/{resource|homework}/{id}` (audience-checked,
  `no-store`). Homework uploads go via a Server Function (bodySizeLimit 26mb in next.config).
- Rules: every student collection is admin-only from the browser; Storage `resources/` and `homework/` are admin-read only.
- Server credentials: `service-account.json` (project root, git-ignored) or `FIREBASE_SERVICE_ACCOUNT_KEY`, else host ADC.
  `SESSION_SECRET` in `.env.local` (git-ignored). Dev logs don't print Server Function args (`logging.serverFunctions: false`).
- Migration 2026-10-14: the one existing student (Fahim Ferdous) moved from `users` + Firebase Auth to `students` (password kept).

**Student dashboard (`/dashboard`):** Overview (next-class countdown, batch + seat status, centre,
week timetable, latest announcements, books, attendance % + latest result), Schedule, Announcements, Attendance (rate, counts,
per-month list), Progress (stat tiles, score trend chart, results vs class average, approx. grade from `approxGrade()`), Homework (submit link/file,
see mark + feedback; nav badge for to-do), Syllabus (rate topics Need help/Getting there/Confident), Past papers (grid by session,
log score), App & notifications (Profile; install card on Overview), Study materials (filter by type, YouTube plays in a lightbox), Books, Payments, Profile
(change batch → new enrollment request). 

**Admin dashboard (`/admin`):** Overview, Batches (per-day times, fee, seats, student counts),
Locations, Students (search/filter/edit/admin toggle/books bought/CSV), Enrollments (confirm/waitlist/decline,
capacity, bulk; confirming a new registration opens a **Send welcome** drawer — one-tap WhatsApp welcome to student and parent,
text in `lib/welcome.ts`, editable per student in the drawer before sending (edits not saved), sent ticks in `enrollments.welcomedStudentAt/welcomedParentAt`, "Welcome" button on confirmed sign-ups), Attendance (take register, history grid, rates, CSV), **Class / centre / batch filters** (2026-11-19, shared `components/admin/audience-filters.tsx`: `useAudienceFilters` + `AudienceFilters` + `FilterSummary`) on Tests & marks and Homework (item matches if one of its batches is in the selection; Homework also got search) and Announcements (what students there can see, tab counts follow, "Hide Everyone notices"), Tests & marks (create test for batches,
enter marks with absent toggle, publish/unpublish), Homework (set for batches, submissions, mark + feedback, WhatsApp
reminder), Revision (per-batch syllabus weak topics + past-paper practice table), Parent reports (month picker, per-student attendance/tests/fee summary,
comment, one-tap WhatsApp send, sent tracking + "Next" flow),
Books, Resources (upload PDF/Word/PPT/Excel/image up to 50 MB, or video/other links; target class/batch/centre; hide/show; **filters by class / centre / batch** (2026-11-19) = what students there can see, incl. "Everyone" items unless "Hide Everyone items" is ticked), Announcements (targeted by class/batch/centre, pin, expiry, preview), Messages, Subscribers,
Orders (`orders-manager.tsx`: Open/New/Confirmed/Sent/Delivered/Cancelled tabs, stats, search, CSV; drawer with status, customer,
student link (auto-suggested by phone), items editor, delivery charge + discount, mark paid → writes/updates/deletes the matching
book payment, Delivered + linked student → ticks `booksOwned`, WhatsApp confirm/paid/sent messages; New order for WhatsApp/phone/
in-person; sidebar badge = new orders), Payments (**Fee sheet** tab, first — `components/admin/fee-sheet.tsx`, added 2026-11-19: pick class + batch → table of students with the month, an editable fee box (default 3,500 BDT Class 9–10 / 4,500 Class 11–12, `defaultMonthlyFee()` in `lib/payments.ts` — not the batch fee) and a Paid switch that writes / deletes `payments/tuition-YYYY-MM-uid` (`sheetPaymentId`); students paid via Record payment show locked as paid; WhatsApp icon → drawer with editable receipt/reminder text (`feeMessage()`), send to parent or student. Tested on the emulator copy; monthly dues, record payments, WhatsApp reminders, WhatsApp receipts to parents after recording + send icon in ledger, ledger, CSV), Reports (KPIs + charts).
**Settings** (`/admin/settings`, `components/admin/settings-manager.tsx`, 2026-11-19): payment details (bKash/Nagad/Rocket/bank/note → order page after placing,
order-confirm + fee-reminder + overdue WhatsApp texts via `paymentLines()`), monthly fee per class (fee sheet + overdue default), social links (footer +
Organization `sameAs`), testimonials (Home carousel + /success; sections hide when empty). Admin hook `useSiteSettings()`; nothing placeholder left in the "soon" list
(the `app/admin/[section]` placeholder route was removed). WhatsApp number is still `site.whatsapp` in code.
**Payments → Overdue** (`components/admin/overdue-list.tsx`): every unpaid/part-paid tuition month from "From" (default 2 months back) to the page's month,
never before the student's first enrollment; fee = fee-sheet amount, else batch fee, else Settings fee; class/centre/batch filters, one WhatsApp reminder
listing all months (`overdueMessage()`), Record button for the oldest month. **Record payment → Book** ticks the book(s) (bundle = its 5 slugs) in `booksOwned` (checkbox, on by default).
**Online quizzes** (`/admin/quizzes`, `components/admin/quizzes-manager.tsx`; student `/dashboard/quizzes`, `components/dashboard/student-quizzes.tsx`, 2026-11-19):
MCQ (2–6 choices, auto-marked on the server) + written questions (teacher marks in a drawer, with feedback); opens/closes times, optional time limit
(server deadline = start + limit, never after close, 90 s grace; later answers ignored, last autosave counts), answers autosave every 4 s + localStorage,
countdown auto-submits; answer key / model answers only sent after closing (Review page). Each quiz creates a linked `tests` doc (type quiz) — final
scores are written into its marks (server `recordScore` / admin `writeTestMarks`), results reach students when that test is published in Tests & marks
(re-synced if already published). Editing a published quiz re-marks submitted MCQs. Results page: stats, Mark/View, "Close out" (hand in saved answers of
students who didn't submit, mark never-started absent), Publish/Unpublish, Duplicate, Delete (also deletes the linked test + results). Student nav badge = open quizzes not handed in.
Tested 2026-11-19 on the emulator copy, 3 fresh rounds × 55 checks (`part1-3` scripts): filters, settings → public pages, book tick, overdue sums, quiz build/publish,
4 students (submit, wrong, autosave-only, other batch), key not leaked, marking, re-mark, close out, review, time-limit auto-submit, late answers ignored, order-page payment box.

**Mock exam registration (2026-12-09):** public `/mock-registration` (`app/(auth)/mock-registration`, `components/auth/mock-registration.tsx`) with
Register / Sign in tabs. Register: student name, mobile, parent's name, parent's mobile (must differ), class 9–12, exam session (`mockSessions` in
`lib/mock.ts` — add new series there) → Submit opens a pop-up "Total 14 mock exams": Option 1 = 1,000 BDT/mock (feedback), Option 2 = 1,500 BDT/mock
(feedback + revision), Option 3 = monthly fee like regular students (shows the Settings fee for the class) → Submit registration → "admin will confirm"
message. Text/prices in `mockOptionInfo`. Server: `registerMockStudent` (duplicate number blocked, admin push alert). **Sign-in: student's mobile
number + parent's mobile number as password** (`signInMockStudent`; same 5-tries lock; cookie id `mock:<id>` so `currentStudent()` ignores it —
`currentMockStudent()` in `lib/server/mock-students.ts`). /login links to it.
Admin → **Mock exams** group: **Mock registrations** (pending badge in the sidebar; Approve / Review (edit, reject with note) → `decideMockRegistration`
creates `mockStudents`; Approved tab: WhatsApp sign-in details (`mockWelcomeMessage`) to student/parent, Edit, disable — changing numbers or disabling
signs them out), **Mock dates & marks** (per class + session; "Create Mock 1–14", edit date/time/venue/paper/total, Marks drawer with Absent, Publish
results), **Mock notices** (class/session targeted, pin, draft/publish). Mock student dashboard `/mock-dashboard` (`components/mock/`): Overview (next
mock countdown, stats, coming up, notices), Mock dates, My marks (own mark, %, class average, highest — published mocks only), Notices.
Tested 2026-12-09 on the emulator copy, 3 rounds × 34–36 checks (puppeteer): validation, pop-up options + monthly fee, duplicate, pending/rejected/
wrong-number sign-in, approve, 14 mocks, mark validation + publish, unpublished marks hidden, class-targeted notices, mock student can't open
/dashboard, disable signs out, 375 px fits. **Firestore rules for the 4 collections are in `firestore.rules` (dry-run OK) — deploy before using the
admin pages live.** Not built: payments for mock students (record them by hand), push to mock students.

**Site pop-up + batch registration changes (2026-12-09):** `components/sections/mock-popup.tsx` (in `app/(site)/layout.tsx`): "Exam May/June 2027 —
Mock exam registration is open", button → /mock-registration; opens 2.5 s into a visit, once per browser session (sessionStorage `mock-popup-seen`),
not on /order or /free-resources. `/signup`: Step 3 has a **Flexible timing** card (`allowFlexible` on `EnrollmentPicker`; batchId = `FLEXIBLE_BATCH`
"flexible" in `lib/coaching.ts`, also offered when a centre has no batch for the class). Pressing Send registration opens a **fees pop-up**
(Registration Fee 1,000 BDT, Book Purchase Fee 2,000 BDT*, "* Subject to discussion if needed" — `REGISTRATION_FEE` / `BOOK_FEE` in
`lib/enrollments.ts`); only **I Agree** sends it (`agreedToFees`, stored as `enrollments.fees{registration, books, agreedAt}`), then "Submitted for
approval". Admin → Enrollments: flexible rows say "Flexible timing — choose a batch in Review"; Confirm (row, bulk or server) is refused until a real
batch is picked in Review. Tested on the emulator copy, 3 rounds × 18 checks.

**Installable app + push (PWA):** `app/manifest.ts` (start_url /dashboard, icons in `public/icons/` made from `app/icon.svg`
with sharp), `public/sw.js` (push + notificationclick only, no caching; no-cache headers in next.config), registered by
`useAppSetup()` in the student shell. Push = standard web-push with VAPID keys in `.env.local` (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY`); `app/push-actions.ts` `sendPush` (admin-checked, only known push-service hosts), `components/admin/notify.ts`
`notifyStudents()` fires on: announcement published, resource shared, test results published, homework set (toggle).
iPhone: notifications only work after "Add to Home Screen" (iOS 16.4+).
- **Admin app** (2026-10-23): `app/admin.webmanifest/route.ts` ("CS Masterclass Admin", id + start_url `/admin`), linked by
  `metadata.manifest` in `app/admin/layout.tsx` and /admin-login (other pages keep the student `app/manifest.ts`). Install logic shared
  in `components/layout/use-install.ts` (`useAppSetup` in both shells). Admin top bar: **Install app** (`components/admin/install-button.tsx`
  — browser prompt when offered, else instructions) and **Alerts** bell (`components/admin/notify-button.tsx`).
- **Admin notifications**: `notifyAdmins()` in `lib/server/webpush.ts` (shared sender: allowed push hosts, one retry on network
  blips/429/5xx, removes gone endpoints, logs `[admin-push] "tag": sent n, failed n`). Messages in `lib/server/admin-alerts.ts`.
  Fired with `after()` on: new registration (`registerStudent`), batch-change request (`requestBatchChange`), book order
  (`placeOrder` in `app/order-actions.ts`, once per order). Tested on emulator copy with a real FCM subscription (headless Chrome); batch-change path not
  driven through the UI.

**Free Resources + WhatsApp (2026-10-25; tsc + eslint clean; rules deployed; public page tested on dev with a test doc written via
firebase-admin — class pick, `?class=` links, popup per class/toggle, WhatsApp texts, no overflow at 375/768/1024. Admin UI tested
signed in as the owner: upload PDF → "choose a class" check → publish → shows on public page at once (refresh tag) → link downloads
(403 without token) → hide removes it from the page → delete removes doc + Storage file. Nothing left behind):**
- Navbar/footer "Free Resources" → `/free-resources` (`app/(site)/free-resources/page.tsx`, `components/sections/free-resources.tsx`):
  pick Class 9–12 (kept in `?class=`), see that class's items (ResourceCard, type filter), books/WhatsApp band below.
  Data: `getFreeResources()` in `lib/data.ts` (cache tag `free-resources`, refreshed by `refreshFreeResources()` after admin edits).
- Admin → Publishing → **Free resources** (`components/admin/free-resources-manager.tsx`): upload file / video / link, tick classes, hide/show, delete.
- `components/sections/premium-popup.tsx`: opens 150 s into a visit to /free-resources (once per session, `premium-popup-seen`),
  books for the chosen class (9–10 → O Level, 11–12 → A Level, toggle inside), "Premium services" list (`premiumServices` in
  `lib/content.ts` — owner should confirm the wording), WhatsApp buttons. The bundle popup no longer shows on /free-resources.
- WhatsApp **01917712336** = `site.whatsapp` / `site.phone`: floating button on public pages (`components/layout/whatsapp-button.tsx`, hidden on /order),
  footer, contact page, batch timetable waiting-list links, Organization JSON-LD telephone, order success page.
- Navbar link pills now show from **lg (1024px)** up; below that the menu button (5 links didn't fit at 768px).
- Class switch / popup level swap don't use AnimatePresence `mode="wait"` exits (an exit that never finishes left the old list on screen).
- Contact email = **csit.masterclass@gmail.com** (`site.email`, 2026-10-25).
- Gotcha: a cached Firestore read that failed (e.g. before rules deploy) returns [] and stays cached for ~1 min (`cacheLife("minutes")`).

**Interactive study pages (`study-resources/`, untracked in git; 2026-10-26; sorted 2026-10-29 into `study-resources/O Level/` (`*-olevel.html`) and `study-resources/A Level/` (AS + A2), build.py writes there; printable PDFs sit next to their pages, print layouts in `study-resources/_print/`):** standalone HTML notes for students (site colours,
Roboto, light/dark, phone-friendly, answers shown when printed). Hand-written: `databases-as-level.html` (live SQL playground via
sql.js from cdnjs + self-checking DDL/DML/INNER JOIN practice), `input-output-devices-olevel.html` (incl. sensor-based applications
simulator). Built from `study-resources/_source/` (see its README; `python3 study-resources/_source/build.py`): computer architecture
and Boolean logic (Class 9), arrays and scenario questions (Class 10, with an in-browser Cambridge pseudocode interpreter —
`pseudo.js`), OS & translators (AS), processors & parallel, Boolean algebra (K-maps), translation software (A2). Content from
`Book/` (O Level handbook, Hodder AS & A Level). The old PDFs in that folder show the previous design.
  Added 2026-10-27: Class 9 data transmission/error checking/encryption and data storage; Class 10 functions & procedures and a
  logic-gates practice lab (random questions; builds on the Class 9 page); Class 11 algorithm design (auto flowchart from
  pseudocode) and software development; Class 12 Chapter 17 security (RSA, BB84, TLS, SHA-256 signatures) and Chapter 20 further
  programming (assembly addressing simulator, OOP playground, mini Prolog). 18 pages in total.
  Added 2026-10-28: `boolean-logic-basics-olevel.html` (partial `pages/logic9-basics.html`) — a beginner version of Class 9 Boolean
  logic (everyday examples per gate with switches + bulb, shape game, quick-fire, fill-in truth tables, 15 self-checking practice
  questions from the handbook's Chapter 10 set). The original `boolean-logic-olevel.html` stays.
  Added 2026-10-28: `scenario-pseudocode-practice-olevel.html` (partial `pages/scenario-qa.html`, answers in `sc/pq/s1-6.txt`) — the
  owner's Word doc "Scenario Based Pseudocode Q&A" (copy in `Book/`): 6 scenarios, questions shown, answers hidden behind
  Show/Hide (+ Show all), mark-yourself checklist and common mistakes. The doc's own answers had bugs (AND for out-of-range,
  Total_Point/Total_Points, hard-coded name, no rounding), so the page has corrected answers, each run in pseudo.js with test data. 20 pages in total.
  Added 2026-10-29 (Class 11, AS chapters 1–7 of the Hodder book; ch 5 already existed as os-translators): `information-representation-as-level.html`
  (`inforep.html`: bit flipper, two's complement adder, KiB/KB, hex colour + memory dump, BCD clock + money adder, Bangla Unicode table,
  pixel editor, file-size/ppi calculators, sound sampler with WebAudio playback, RLE text + image), `communication-as-level.html` (`comms.html`:
  topology simulator — send packets, cut cables, hub vs switch, mesh re-routing; CSMA/CD, streaming buffer, IPv4/CIDR/subnet, IPv6 ::, URL, DNS),
  `hardware-logic-as-level.html` (`hw.html`, modules logic: DRAM leak, PROM/EPROM/EEPROM, HDD fragmentation, optical, printer order games,
  street light hysteresis, gates, book examples 3.1–3.3 + 9608/13 J15 Q6, scenario→expression checker, NAND builds),
  `processor-fundamentals-as-level.html` (`cpu.html`: two-pass assembler + CPU simulator with RTN micro-steps, buses, trace table — runs the
  book programs and 9608/32 J16 Q6 intruder alarm; flags, interrupts with priorities, shifts, masks), `security-integrity-as-level.html`
  (`sec.html`: access rights, password crack time, firewall rules, phishing email hunt, DNS poisoning, validation form, modulo-11/ISBN-13,
  checksum, parity bit/block locating the error, ARQ), `ethics-ownership-ai-as-level.html` (`ethics.html`: judge scenarios, Mikhail clauses,
  Tom 9608/12 N17, licence finder, AI bias demo). All tested in headless Chrome (no errors, 375 px fits, dark mode).
  Added 2026-10-29 (AS ch 10–11, so every AS chapter now has a page): `data-structures-as-level.html` (`datastruct.html`: records, arrays,
  linear search + bubble sort steppers, “spot the bug” — the book prints the bubble sort with `swap ← FALSE` inside the FOR loop, which stops
  after 2 passes unsorted — text files with EOF task, stack / circular queue / linked list simulators that reproduce Activities 10J–10L) and
  `programming-as-level.html` (`programming.html`: sphere + Activity 11A, DIV/MOD + string functions, password Example 11.2, CASE calculator,
  REPEAT vs WHILE stepper, procedures, BYVAL/BYREF, Fahrenheit function, 9608/21 N15 car-value task). `pseudo.js` gained records
  (`TYPE … ENDTYPE`, `x.field`, arrays of records), `SQRT`, and `OTHERWISE` with or without a colon — old model answers/examples re-run
  identically. 28 pages in total.
  Added 2026-11-17 (A2 ch 18): `artificial-intelligence-a2.html` (`ai.html`: Dijkstra stepper with the book's working/final value boxes
  (Fig 18.1, A→G = 17) + hotel network practice (end-of-chapter Q4b, C→Q = 515 s, self-checking), A* grid simulator on the book's 8×6
  grid (g/h/f per square, Dijkstra h=0 comparison, editable blocks — finds a different route of the same cost 90 as the book),
  supervised kNN / k-means / semi-supervised demos, Q-learning robot, ANN + face + pixel diagrams, XOR network trained by back
  propagation, regression line fitting, 15 exam questions, terms + quiz). `window.__ai` exposes the solvers for automated checks.
  Tested in headless Chrome: no errors, 375 px fits, dark mode. 29 pages in total.
  Added 2026-11-19 (A2 18.1): `dijkstra-astar-a2.html` (`pathfinding.html`): Dijkstra and A* run side by side on the same graph
  (synced Next/Play, race bar, compact value pills side by side, full book-style boxes in single mode, working tables), worked
  example 1 (S→G, Dijkstra explores 10, A* 5) and 2 (A→J, 12 vs 5, replaced working values), 5 self-checking practice questions
  (Q1 Dijkstra by hand; Q2–Q5 on one map with h: first f values, full A* order/path/cost, Dijkstra vs A* count, road C–D closed),
  10-question quiz. All graphs checked: unique shortest paths, admissible + consistent h, no A* ties in the examples. `window.__sp`
  exposes the solver. Tested in headless Chrome (correct answers pass, wrong fail, no errors, 375/768 fit, dark). 30 pages in total.
  Added 2026-11-19 (A2 ch 13 + 14, so A2 now has ch 13–15, 16.3, 17, 18, 20): `data-representation-a2.html` (`datarep-a2.html`: enumerated
  type demo, pointer-through-memory diagram, set operations, file lab (serial/sequential/random, sequential vs direct access with read
  counts), hash address calculator (Activity 13D) + open/closed hash table, floating-point bit editor (8+8/10+6/12+4, normalise button),
  denary→normalised float converter with steps/truncation/overflow/underflow, range table, 0.1 rounding demo) and
  `communication-internet-a2.html` (`protocols-a2.html`: clickable TCP/IP stack, encapsulation stepper, email journey, POP3 vs IMAP demo,
  HTTP order game, TCP handshake + PAR sequence diagram, Ethernet frame, BitTorrent swarm simulator with leech, circuit vs packet
  switching animation on one router network (cut link / busy link), hop-number demo). Past-paper practice adapted (wording shortened)
  from 9618/31 May/June 2024 Q1–4 and 9618/32 May/June 2023 Q1, 2, 6(a), 7 — self-checking where numeric. Book error found: it says
  5.88 is stored as 5.75 with an 8-bit mantissa; truncation actually gives 5.875 (page uses 5.875). 32 pages in total.
  Added 2026-11-19 (A2 19.2 + 20.2.2, Python): `recursion-exceptions-a2.html` (`recursion-python.html`): base/general case, winding/
  unwinding, call stack simulator (5 functions incl. the book's factorial + compound interest, frames with return address, Table
  19.27-style trace table), Fibonacci call tree with memoisation, Towers of Hanoi, iterative vs recursive (5 code pairs + table +
  sort game), trace-table practice, exceptions (causes, try/except/else/finally animated flow, built-in exceptions + family tree,
  raise, custom exceptions, robust patterns), Python playground, 7 self-checking coding tasks, 14 exam questions, 12-question quiz.
  **Runs real Python** via Pyodide 0.29.3 from cdn.jsdelivr.net (cdnjs lacks the stdlib files) in a blob Web Worker (8–20 s
  timeout → worker restarted; `input()` fed from an inputs box; tests via `_feed/_recursive/_raises/_uses` helpers). Needs internet
  (~10 MB first load); all diagrams work without it. Tested in headless Chrome inside an iframe with the viewer's
  `sandbox allow-scripts` CSP: every playground example, all model answers pass, starters/wrong answers fail, infinite loop times out
  and Python restarts, 375 px fits, dark mode. Not yet uploaded. 33 pages in total.
  Added 2026-12-06 (Class 9 **chapter notes**, owner asked for “chapter wise notes … html only” from the 2210 syllabus + handbook; notes-style:
  syllabus table, definitions, comparison tables, exam-focus model answers, summary, practice Qs with mark schemes, 10-question quiz, plus a few
  widgets): `text-sound-images-compression-olevel.html` (`media-notes.html`: 1.2 + 1.3 — live ASCII/Unicode encoder, sound sampling sliders,
  canvas image resolution/colour-depth demo with pixel codes, units ladder, file-size calculator with working, random file-size practice
  that spots ÷1000 / forgot ÷8, RLE picture + text encoder, lossy/lossless sort), `data-storage-notes-olevel.html` (`storage-notes.html`:
  1.3.1 units + unit converter, 3.3 RAM/ROM, magnetic/optical/solid-state diagrams, HDD vs SSD, virtual memory step diagram, cloud) and
  `data-transmission-notes-olevel.html` (`transmission-notes.html`: packets, animated packet switching, serial/parallel/duplex chooser, USB,
  parity bit setter + flip bits, parity-block “find the flipped bit”, checksum demo, ISBN-13 check digit, ARQ timing diagrams, encryption).
  The older interactive `data-storage-olevel.html` / `data-transmission-olevel.html` stay. Tested in headless Chrome (no errors, 375 fits,
  dark mode, every button clicked, calculators/parity block/practice checked). Not yet uploaded. 36 pages in total.
- **HTML study materials (2026-10-26):** Admin → Resources accepts `.html` (kind `html`, "Interactive"; homework still refuses HTML). Stored like other files at Storage `resources/{id}/…` (storage.rules allows `text/html` on that
  path only — deployed 2026-10-26). Students open it in a full-screen pop-up (`HtmlViewer` in `components/dashboard/resource-card.tsx`,
  iframe `sandbox="allow-scripts"`). `/api/student/files/resource/{id}` serves HTML only to iframes (`Sec-Fetch-Dest`), with a
  `sandbox` CSP and an injected script/style that blocks select/copy/right-click/save/print (not editors) and hides `.copy` buttons.
  Tested on the emulator copy: admin upload to a batch works; the student-side viewer was not yet driven end to end.
- **HTML free resources (2026-10-29):** Admin → Free resources accepts `.html` too (storage.rules allows `text/html` on
  `free-resources/` — deployed 2026-10-29). HTML items save **no `fileUrl`**; visitors open them in the same `HtmlViewer` via
  `/api/free-files/{id}` (`freeFileUrl()`; visible docs only, iframe-only, same sandbox CSP + copy protection — shared in
  `lib/server/html-viewer.ts`, also used by the student route). Admin "Open file" asks Storage for a link on demand.
  Tested on dev with a firebase-admin test doc in headless Chrome: viewer loads, scripts run, sandbox blocks the parent, direct tab
  → 403. The Claude browser pane blocks HTML in sandboxed iframes (ERR_BLOCKED_BY_CLIENT) — test viewers in real Chrome. Admin upload
  form not driven (pane not signed in).

**Exam timetable page (2026-11-07):** `/exam-timetable` (`app/(site)/exam-timetable/page.tsx`, data `lib/exam-timetable.ts`, countdown
chip `components/sections/exam-days-left.tsx`): Cambridge **June 2027** CS papers grouped O Level & IGCSE (2210/0478) / AS (9618) /
A Level (9618) — subject, paper name, date, AM/PM session, duration; cards below 1280px, table above. Source = June 2027 **Zone 4**
PDF (Bangladesh's zone — it lists Bangladesh Studies/Bengali; variants /12 /22 /32 /42, O Level AM, 9618 PM; Paper 4 = test-date
window 19 May, time set by centre; Paper 4 duration 2h 30m from the syllabus, not the PDF). The owner's link was the March 2027
Zone 4 PDF (India-only series, IGCSE 0478 only). Linked in footer "Courses" + sitemap, not the navbar. tsc + eslint clean; checked at
375 / 1024 / 1440, no overflow. Update the rows for each new series.

**Promo posters (2026-11-05/07, `motion/posters/<slug>/`, untracked):** one HTML page per poster rendered to PNG at 2× with headless Chrome
(`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --force-device-scale-factor=2 --window-size=1080,1350
--virtual-time-budget=8000 --screenshot=<abs png> file://<abs html>`). `topical-question-bank/`: 4:5 poster + 9:16 story (1,000 → 700 BDT
for students). `as-computer-science-handbook/`: 4:5 poster with the owner's four features (2,000 → 1,500 BDT). Covers copied from the promo assets.

**Promo video (2026-10-29, `motion/cs-masterclass-promo/`, untracked):** 32 s, 1920×1080, 30 fps MP4 made in the
NullMotion / HyperFrames style (github.com/blixvip/NullMotion: one HTML page + a paused GSAP timeline, rendered frame by frame).
`index.html` = the composition (open with `#play` to watch live), `render.cjs` = renderer (puppeteer-core + Chrome, WebCodecs +
mp4-muxer, no ffmpeg needed; `--stills 1,8.6` for test frames), output `out/cs-masterclass-promo.mp4` (22 MB, no sound).
Scenes: hook (binary → "CS" → Home headline), Picture/Explain/Practise (AND gate, pseudocode, bubble sort), stats, six books +
bundle BDT 1,999, Mirpur Academia / Uttara QED, end card (cs-masterclass.com, WhatsApp). Covers in `assets/` from Storage.
  On Home right after the hero: `components/sections/promo-video.tsx` (muted loop, plays when half on screen, pauses when scrolled
  away or when the visitor pauses it; no autoplay with reduced motion). Web copy `public/videos/cs-masterclass-promo.mp4`
  (3.5 Mbps, 12.6 MB: `node render.cjs --mbps 3.5 --out web.mp4`) + poster `public/videos/cs-masterclass-promo.jpg`.

## Next up / open items

**Pre-launch check 2026-10-22** (tsc, eslint, build, every page, register → confirm → sign-in → dashboards on emulators).
Fixed: dashboard called student Server Functions while signed out (500s); enrollment/seat status never loaded
(`lib/enrollments.ts` was `"use client"`); `/\host` open redirect in `safeNext`; SVG/odd file types now download instead of
opening inline; cache-refresh actions were callable by anyone; bundle popup no longer covers `/order`; added robots, sitemap,
share image. Next.js upgraded 16.4.0 → **16.4.2** (critical image-optimizer RCE + Server Actions DoS advisories). Upgraded again 2026-11-19 → **16.4.6** (security advisory shown by `next dev`; eslint-config-next too; tsc + build clean).
**Live on App Hosting since 2026-10-23** (see Run / build / deploy); custom domain cs-masterclass.com + SEO pass the same day.
**SEO to-do (owner):** verify cs-masterclass.com in Google Search Console (Domain property, DNS TXT) and submit
`https://cs-masterclass.com/sitemap.xml`; create a Google Business Profile (cs-masterclass.com was added to Firebase Auth →
Authorized domains on 2026-10-23 via the Identity Toolkit admin API); finish www.cs-masterclass.com — the redirect exists in App Hosting, the owner must update DNS (records under Run / build / deploy).
Real testimonials/results matter for rankings too (placeholders in `lib/content.ts`). `results` now holds only "240+ admitted to CS degrees" (1,800+ A*/A and 4.9/5 from 900+ reviews removed 2026-11-19 — too high for 400+ students); the 2021 "1,000 A* grades" milestone removed the same day). Still to replace (needs the owner): owner name (About page says "Your Name"), social links (point at youtube.com etc.),
`site.whatsapp`, placeholder testimonials/results in `lib/content.ts`. 

- Public **order form** `/order` (`components/books/order-form.tsx`): every "Order now"/"Get the bundle" button links to it via
  `orderLink()` in `lib/pricing.ts` (`?book=slug&kind=hard` or `?bundle=soft`). **Since 2026-11-03 every order (guest or signed-in
  student) goes through the Server Function `placeOrder` (`app/order-actions.ts`)**: prices re-read from the catalogue, doc id = the
  form's attempt id (a retry of the same order returns the saved one — no duplicates), 25 s timeout, offline check, and on connection
  errors a "send this order on WhatsApp" button. Before this the browser wrote guest orders to Firestore itself, and on a bad
  connection the button could spin forever (2026-11-03: a student said they ordered, but no order had ever arrived — 0 in Firestore). `placeMyOrder` and
  `notifyNewWebOrder` were removed. The unused `validWebOrder` rule was removed 2026-11-19. Payment details come from Admin → Settings
  (until filled in, the confirm message says "we'll share the payment details").
- Ideas not built: students seeing their orders in the dashboard (rules already allow own read); push/email alert to admin on a new order.
- Payment details (bKash/Nagad numbers) — owner fills them in Admin → Settings (empty until then).
- Uploading files to Storage from the CLI: the firebase CLI login works (script used on 2026-10-14 got a token via
  firebase-tools' `lib/auth.js` `getAccessToken` and POSTed to the GCS JSON API). Admin → Books cover upload works in the browser.
- `service-account.json` is in place (added 2026-10-14) — the server needs it for registration, sign-in and all student data.
- Batch change requests keep the student in their confirmed batch until an admin confirms (`requestSeat` only cancels
  pending/waitlisted; `decideEnrollment` confirm closes the old confirmed seat). Old "Sync existing students" button removed.
- Manual end-to-end testing without touching live data: copy the project (`cp -Rc`), give the copy a `.env.local` with
  `NEXT_PUBLIC_FIREBASE_EMULATORS=1`, project id `demo-cs`, `FIRESTORE_EMULATOR_HOST=127.0.0.1:8181`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9399`,
  run `npx firebase-tools@13.35.1 emulators:start --only auth,firestore,storage --project demo-cs` there (ports in firebase.json), seed with
  firebase-admin, and `next dev --port 3100`. Tested 2026-10-13: register → pending msg → confirm/waitlist/decline → phone & email sign-in →
  materials per batch → batch change → password reset → tampering blocked (all passed).
- Admin UI screenshots at any width (2026-10-23): emulator copy as above + seed script (locations, batches, 24 students,
  enrollments, payments, orders, tests, attendance, homework, announcements) + `puppeteer-core` driving the installed Google Chrome
  headless (sign in with the emulator admin, `setViewport`, screenshot each `/admin/*` route). Widths checked: 375, 1024, 1280,
  1366×768, 1440, 1920 — no horizontal overflow anywhere.
- Flow/rules tests: run against emulators (Auth + Firestore + Storage) with firebase-admin pointed at them. Emulator needs Java 21 for current firebase-tools (Mac has 17) → use `npx firebase-tools@13.35.1`; port 8080 is taken by Docker.
- Push needs HTTPS (works on the live site, not on plain http://localhost from a phone).
- Push delivery to a real phone is untested (the test browser blocks notification permission) — test on a phone after deploy.
- Placeholder content to replace: testimonials + social links (now in Admin → Settings — still the built-in placeholders until the owner saves), results, milestones, recognitions (`lib/content.ts`), owner name (`lib/site.ts`).
- **Open (2026-10-23): admin sign-in on Chrome for iPhone shows "Network error"** (`auth/network-request-failed`) on the owner's
  iPhone over Wi-Fi and mobile data; Safari on the same phone works, students (server sign-in) work in Chrome. Not reproducible in
  WebKit iPhone emulation. Workaround: Safari / installed CS Admin app. **Changed (pushed 2026-10-24):** `auth()` in
  `lib/firebase-client.ts` now uses `initializeAuth` without the popup/redirect resolver (on iOS the SDK otherwise loads a Google
  iframe before every sign-in; nothing uses popup/redirect), `signInAdmin` retries once on a network error, and /admin-login shows a
  "Details: …" line (browser's raw error, navigator.onLine, and a probe of identitytoolkit.googleapis.com). Next: owner tries Chrome
  on iPhone after deploy and sends a screenshot of the Details line if it still fails.
- Admin push alerts not yet confirmed on a real phone.
- Printable payment receipts (suggested, not built).
- Automatic SMS without a paid provider: plan = Android phone + SIM as SMS gateway (open-source gateway app), website calls it on
  payment/welcome. Discussed 2026-10-23, not built (SMS providers didn't respond). Google-Sheet "Paid" → message idea also not built.
- Automatic SMS receipts (needs a BD bulk-SMS account, e.g. BulkSMSBD/Alpha SMS, + server-side API key) — WhatsApp version is built (`receiptMessage` in `lib/payments.ts`).
