# StudyBuddy

Next.js 15 App Router MVP for the supplied Vercel + Supabase master blueprint. It includes the public landing page, signup/login, study setup, schedule, tasks, focus room, quizzes, courses, peer mentors, opportunities, and settings.

## Start locally

1. Install Node.js 20.9 or newer.
2. Run `npm install` and copy `.env.example` to `.env.local`.
3. Run `npm run dev`, then open [http://localhost:3000](http://localhost:3000).

The UI runs in demo mode without credentials. Supabase auth, profile persistence, and Gemini responses are enabled by setting the matching variables in `.env.local`. Apply `supabase/schema.sql` in the Supabase SQL editor first. Configure email confirmation and Google OAuth in Supabase Auth as needed; set the auth redirect URL to `http://localhost:3000/auth/callback` locally and your Vercel URL in production.

## Vercel

Import the repository into Vercel with the Next.js preset. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, and `NEXT_PUBLIC_SITE_URL` to the project environment, then deploy. Set the production callback URL in Supabase Auth to `https://YOUR_DOMAIN/auth/callback`.

## Current implementation notes

- Demo content is seeded for Aarav Sharma at Woxsen University (B.Tech ECE, Sem 1).
- Signup, password login/reset, OAuth messaging, auth callback, profile setup persistence, and the server-side AI endpoint are wired for Supabase/Gemini configuration.
- Google OAuth requires enabling a provider in Supabase. A shared demo account must be created and secured in Supabase before using a real one-click account; the current demo button opens the sample workspace.
- Course files, mentor booking, and opportunity data are presentation-ready sample content; connect Supabase Storage and real services before treating these as live features.


Course uploads in demo mode are saved in browser IndexedDB on the current device. They are not shared or synced to Supabase yet.

