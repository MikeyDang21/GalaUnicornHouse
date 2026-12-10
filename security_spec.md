# Security Specification: Unicorn Wrapped 2026

## 1. Data Invariants
1. **Non-PII Public Showcase (`members/{memberId}` & `alumni/{alumniId}`):**
   - `members` documents contain only public Wrapped showcase fields (`id`, `name`, `mssv`, `role`, `department`, `portraitUrl`, `avatarSeed`, `avatarPalette`, `introHeadline`, `introSubline`, `daysTogether`, `daysSubline`, `personality`, `projects`, `rank`, `rankScore`, `topPercent`, `visibility`, `updatedAt`) and contain zero PII (`email`, `phone`, `address`).
   - `alumni` documents contain only public Alumni Wrapped fields (`id`, `honorific`, `name`, `daysTogether`, `minutesTogether`, `cardTitle`, `portraitUrl`, `avatarSeed`, `avatarPalette`, `customPhotos`, `visibility`, `updatedAt`) and contain zero PII.
   - `visibility` MUST equal `'public'` on every member and alumni document, and public `list` queries MUST explicitly filter `where('visibility', '==', 'public')`.
2. **Strict Admin Write Gate (`isAdmin()`):**
   - Public visitors on `/` can never create, update, or delete `members`, `alumni`, or `admins` documents.
   - Only verified Google-authenticated admins (`request.auth.token.email_verified == true` AND either `/admins/{uid}` exists or `request.auth.token.email in ['locdanghuynhtan1@gmail.com', 'mikeydang735@gmail.com', 'phuongnhdse182276@fpt.edu.vn', 'suongltkse180233@fpt.edu.vn']`) can mutate `members`, `alumni`, or `admins`.
3. **Document & Portrait Boundaries:**
   - Document IDs MUST match `^[a-zA-Z0-9_-]+$` and `1 <= size <= 128`, and `data.id == memberId` / `data.id == alumniId`.
   - `portraitUrl` MUST be a string `<= 500000` characters (`< 500KB` compressed base64).
   - `projects` MUST contain between `1` and `5` items; `avatarPalette` MUST contain exactly `3` color strings; `rank` MUST be `1..50`; `activities` MUST contain `<= 30` entries and allow `title` (`<= 160` chars) and `points` (`0..1000000`).
   - `alumni.customPhotos` MUST contain `<= 12` compressed image strings (`<= 100000` chars each), `alumni.honorific` MUST be `'Anh' | 'Chị'`.
   - `updatedAt` MUST equal `request.time` on every create and update.
   - `settings/music` contains only `trackStarts` (map of `<= 30` entries mapping videoId -> chorus start seconds), `visibility: 'public'`, and `updatedAt: request.time`; public clients may `get` only `settings/music` and cannot list `settings` or mutate it.
4. **Strict Key Allowlisting & Immutability:**
   - Every create and update validates exact allowed keys (`hasAll` / `hasOnly`) and `affectedKeys().hasOnly(...)` to block shadow/ghost fields, while `id` remains immutable after creation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create:** Anonymous/unauthenticated `setDoc(doc(db, 'members', 'evil-1'), validMember)` -> `PERMISSION_DENIED`.
2. **Non-Admin Verified User Create:** Signed-in user `other@gmail.com` (`email_verified: true`) attempts to add a member -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof:** User with `email: 'locdanghuynhtan1@gmail.com'` and `email_verified: false` attempts to write `members` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection:** Admin create or update payload includes extra field `isAdmin: true` or `shadowRole: 'super'` -> `PERMISSION_DENIED`.
5. **Path / ID Poisoning:** Admin attempts write to `/members/../../etc` or ID > 128 chars or mismatched `data.id != memberId` -> `PERMISSION_DENIED`.
6. **Oversized Portrait Payload (Denial of Wallet):** `portraitUrl` string of `600000` chars (`> 500KB`) -> `PERMISSION_DENIED`.
7. **Unbounded Projects Array:** `projects` array with 6 or 0 items -> `PERMISSION_DENIED`.
8. **Type Poisoning on Update:** Admin attempts to update `rank` to `"first"` (string) or `999` (`> 50`) -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery:** Payload passes a client `Date` or past timestamp for `updatedAt` instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
10. **Immutable ID Tampering on Update:** Admin attempts to change `id` during `update` -> `PERMISSION_DENIED`.
11. **Unscoped List Scraping:** Client runs `getDocs(collection(db, 'members'))` without `where('visibility', '==', 'public')` -> `PERMISSION_DENIED`.
12. **Privilege Escalation on `/admins`:** Non-admin signed-in user attempts to create `/admins/{myUid}` to grant themselves admin privileges -> `PERMISSION_DENIED`.
