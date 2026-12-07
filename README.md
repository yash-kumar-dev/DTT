# StudyBuddy

StudyBuddy is a Next.js student workspace using Firebase Authentication, Cloud Firestore, Cloud Storage, and an optional OpenAI or Gemini study tutor.

## Firebase project setup

1. In the [Firebase Console](https://console.firebase.google.com/), create a Firebase project and register a **Web app**. Copy its web configuration values into `.env.local`:

   ```env
   NEXT_PUBLIC_FIREBASE_API_KEY=YOUR_FIREBASE_WEB_API_KEY
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=YOUR_PROJECT.firebasestorage.app
   NEXT_PUBLIC_FIREBASE_APP_ID=YOUR_WEB_APP_ID
   FIREBASE_SERVICE_ACCOUNT_JSON_BASE64=
   AI_PROVIDER=auto
   OPENAI_API_KEY=
   OPENAI_MODEL=gpt-6.2-sol
   GEMINI_API_KEY=
   ```

   `FIREBASE_SERVICE_ACCOUNT_JSON_BASE64`, `OPENAI_API_KEY`, and `GEMINI_API_KEY` are server secrets. Never prefix them with `NEXT_PUBLIC_` or commit them. Store them as protected Vercel environment variables and in `.env.local` for local development. `AI_PROVIDER=auto` prefers OpenAI when `OPENAI_API_KEY` is set, then falls back to Gemini when only `GEMINI_API_KEY` is set. Set it to `openai` or `gemini` to select one provider explicitly. `OPENAI_MODEL` is optional; it defaults to `gpt-6.2-sol`.

2. In **Authentication → Sign-in method**, enable **Email/Password** and **Google**. Add `localhost` and the Vercel production domain (for example, `studybuddy-btech-mvp.vercel.app`) under **Authorized domains**. New email/password accounts must verify their email before they can enter the workspace. Google accounts are verified by Google.

3. Create a Cloud Firestore database. For shared course files on Vercel, create and connect a **private** Vercel Blob store from the linked repository:

   ```bash
   npx vercel blob create-store studybuddy-course-files --access private --yes
   ```

   The store connection adds `BLOB_READ_WRITE_TOKEN` to Vercel environments; keep it secret. Course-file bytes use private Vercel Blob, while owner/course/file metadata stays in Firestore. If Blob credentials are unavailable, the app uses Firebase Cloud Storage if its bucket exists, then falls back to private Firestore chunks. Each file is limited to 4 MB. Firestore's free quota is finite (including 1 GiB of stored data and daily read/write limits); monitor usage and review [Firestore billing](https://firebase.google.com/docs/firestore/pricing). Vercel Blob usage also has plan limits; review [Vercel Blob pricing](https://vercel.com/docs/vercel-blob/pricing). Previously uploaded IndexedDB files remain on their original browser and can still be viewed or removed there; they are not automatically migrated.

   A Firebase Cloud Storage bucket is optional. New default buckets use the `PROJECT_ID.firebasestorage.app` name and require the **Blaze pay-as-you-go plan**. Google lists no-cost usage in select US regions, but storage/egress outside those tiers can incur charges; review the [current Firebase Storage billing requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024) and [location details](https://firebase.google.com/docs/storage/locations) before enabling billing. Choose locations carefully because they cannot be changed after provisioning.

4. Create a dedicated Google Cloud service account for the server-side Admin SDK. Grant only the Firebase Authentication, Firestore, and (if enabled) Storage permissions the app requires. Store its base64-encoded JSON key as `FIREBASE_SERVICE_ACCOUNT_JSON_BASE64` in `.env.local` and Vercel. Do not paste this key into chat or commit it.

5. Install the Firebase CLI and sign in with your Google account, then deploy the rules and indexes from this repository:

   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use --add
   firebase deploy --only firestore:rules,firestore:indexes
   ```

   Select the project created above when prompted. `firebase.json`, `firestore.rules`, `firestore.indexes.json`, and `storage.rules` define the Firebase project configuration. The Firestore rules scope each user's profile, courses, schedule, and tasks to their Firebase UID. Course-file metadata and fallback chunks are server-managed; clients cannot read or write those chunks directly. If you create a Firebase Storage bucket, deploy its rules separately with `firebase deploy --only storage`.

## Authentication and email

Firebase Authentication handles Google sign-in, email/password, email verification, and password reset. The previous six-digit Supabase email-code flow is removed. Firebase sends verification and reset links using its own templates; edit them under **Authentication → Templates**. Firebase's current Spark quota lists up to 1,000 address-verification messages per day and 150 password-reset messages per day. [Firebase Authentication limits](https://firebase.google.com/docs/auth/limits)

Sign-in establishes a five-day, HTTP-only, same-site Firebase session cookie. The Next.js Proxy verifies it for workspace routes, and server APIs verify it before accessing a user's Firestore data or private course files.

## Data migration

The current Supabase project was inspected before this migration: it contains one profile row and zero course, task, schedule-block, saved-opportunity, or course-file rows. Existing course-file bytes do not need to be copied. Profile data is associated with a Supabase user ID, which differs from a Firebase UID; re-enter the profile after the first Firebase login unless a verified account mapping is completed.

The old Supabase project and schema have not been deleted. Keep them until the Firebase project is configured and the live app is verified, then decide whether to remove the old project separately.

## Run locally

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local` for a local emulator-only setup, then run `firebase emulators:start` and `npm run dev`. The example uses the demo project ID and local Auth, Firestore, and Storage emulators; it does not need a service-account key. Without either emulator settings or a real Firebase project configuration, the landing page and demo preview remain available while protected routes return to sign-in.

Set `OPENAI_API_KEY` or `GEMINI_API_KEY` to enable generated tutor answers. OpenAI is used automatically if both keys are present, unless `AI_PROVIDER` explicitly selects Gemini. Use an API key from the OpenAI API platform; ChatGPT subscriptions and API billing are separate. The API route verifies the Firebase session and reads only a file selected by that user from their private storage path. It retrieves relevant excerpts from text notes; a selected PDF is sent as an inline document to the selected AI provider for document understanding. Tutor requests are capped per user and per server process. Without a key, the app explains that AI tutoring is offline.

The Courses page opens a full study workspace with topic navigation, per-topic saved chats, and course materials. Selecting a supported text file or PDF attaches that single source to the tutor. Opening a course file uses a separate browser tab so the chat stays available.

Tutor conversations are stored under each signed-in user's `users/{uid}/tutorConversations` Firestore path. The server API verifies the Firebase session for listing, opening, saving, and deleting chats; Firestore client rules deny direct access. Study Room and material-viewer histories are kept in separate scopes, and the viewer only shows chats for the selected material. Each opened conversation loads its latest 80 messages.

## Vercel deployment

In Vercel, add these environment variables for **Production** (and Preview if desired):

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `FIREBASE_SERVICE_ACCOUNT_JSON_BASE64` (secret)
- `BLOB_READ_WRITE_TOKEN` (secret; generated when you connect the private Vercel Blob store)
- `AI_PROVIDER` (`auto`, `openai`, or `gemini`; defaults to `auto`)
- `OPENAI_API_KEY` (optional secret; OpenAI is preferred in `auto` mode)
- `OPENAI_MODEL` (optional; defaults to `gpt-6.2-sol`)
- `GEMINI_API_KEY` (optional secret)

Add the Vercel domain to Firebase Authentication's Authorized domains. Redeploy after saving the Firebase project configuration. For GitHub-connected deployments, pushing to `main` triggers the linked Vercel deployment.

## Checks

```bash
npm run lint
npm run build
```
