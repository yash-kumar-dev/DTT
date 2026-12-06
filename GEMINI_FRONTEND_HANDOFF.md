# StudyBuddy frontend handoff

This Next.js archive contains the StudyBuddy interface and browser-side Firebase Auth/Firestore client code. It intentionally excludes server API implementations, Firebase Admin credentials, Vercel configuration, database rules, and local environment files. The Firebase web settings are public client configuration; enter them as environment variables when setting up the handoff.

## Run locally

1. Copy `.env.example` to `.env.local` and fill in the Firebase Web app values.
2. Run `npm install`.
3. Run `npm run dev` and open `http://localhost:3000`.

## Backend work Gemini needs to add

- `POST /api/auth/session`: verify the Firebase ID token, require a verified email, and set an HTTP-only session cookie. `DELETE /api/auth/session`: clear it.
- `GET /api/course-files?course=CODE`: list the signed-in user's file metadata. `GET /api/course-files?id=ID`: return a short-lived private preview URL. `POST /api/course-files`: accept multipart `courseCode` and `file`, validate type, size and duplicate names, save private Cloud Storage bytes and owner-scoped Firestore metadata. `DELETE /api/course-files?id=ID`: delete only the current user's object and metadata.
- `POST /api/ai`: validate the question and optional file ID, confirm ownership, retrieve only relevant excerpts, call the AI provider server-side, and apply request limits.
- Add server-side route protection for workspace pages and Firestore/Storage ownership rules. The `AppShell` and setup flow already use the Firebase browser SDK for profile reads and initial profile/course/schedule/task writes; secure those paths with tested owner-only rules.

The UI's `lib/course-files.ts` documents the browser-side file API calls. The current app's private server implementations and Firebase Admin SDK are not included in this archive.

## Firebase browser setup

Register a Firebase Web app and enable Google and Email/Password sign-in. Put only the public Web app settings in the `NEXT_PUBLIC_FIREBASE_*` variables. Never put a service-account key or AI provider key in a `NEXT_PUBLIC_*` variable or the browser bundle.

Email/password sign-up sends an email verification link; it is not a six-digit OTP flow. Google sign-in uses Firebase's browser SDK popup flow.

## Included UI source

- `app/`: landing, login/signup, dashboard pages and styles
- `components/`: StudyBuddy layout, forms, course viewer and page UI
- `lib/firebase/client.ts`: browser Firebase initialization
- `lib/course-files.ts`: client calls for the course-file API contract
