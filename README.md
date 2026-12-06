# StudyBuddy

StudyBuddy is a Next.js student workspace with email/password and email-code accounts, private course files, and an optional AI study tutor.

## Requirements

- Node.js 20 or newer
- A Supabase project
- Optional: a Gemini API key for generated tutor answers

## Supabase setup

1. Create a Supabase project and copy its project URL and publishable anon key (also called the anon key) into `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   NEXT_PUBLIC_EMAIL_CODE_ENABLED=false
   GEMINI_API_KEY=
   ```

   `GEMINI_API_KEY` is optional and must stay server-side. Never use a service-role key in this app or expose a secret through a `NEXT_PUBLIC_` variable.

2. Apply [`supabase/migrations/20261207000000_studybuddy_initial.sql`](supabase/migrations/20261207000000_studybuddy_initial.sql) using the Supabase SQL Editor, or apply it through the Supabase CLI with `supabase db push` after linking the project. [`supabase/schema.sql`](supabase/schema.sql) contains the same idempotent setup for manual SQL Editor use. The SQL creates the profile/course/workspace tables, ownership RLS, the private `course-files` bucket, file metadata, and object access policies. Reapply the migration after backing up your project if you already have tables with these names. The case-insensitive duplicate file-name index requires existing duplicate names in a course to be resolved first.

3. In Supabase Authentication → URL Configuration, set the local Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect URL allowlist. For production, set the deployed site URL and add `https://YOUR_DOMAIN/auth/callback` as well.

4. In Authentication → Providers, enable Email. Password sign-up/sign-in is the default. Email-code sign-in is hidden unless `NEXT_PUBLIC_EMAIL_CODE_ENABLED=true`; turn it on only after SMTP delivery is configured and verified. If email confirmation is enabled, configure SMTP and confirm new accounts from email; for immediate account creation during a demo, you can disable **Confirm email** in Supabase Auth settings. Existing code-only users can set a password from Profile & settings after they can sign in. Supabase's built-in sender is for testing only and has strict recipient and rate limits. Check Auth email logs and your mail provider's delivery logs when debugging missing messages.

5. To use **Continue with Google**, create a Google OAuth client in Google Cloud Console. Add your Supabase project's callback URL (`https://YOUR_PROJECT.supabase.co/auth/v1/callback`) as an authorized redirect URI in Google, then enter the Google client ID and secret under Supabase Authentication → Providers → Google and enable the provider. Add both local and production app callback URLs to the Supabase redirect URL allowlist above. The app's Google button starts Supabase OAuth and returns through `/auth/callback`; Google credentials stay in Supabase and do not belong in this repository.

The `course-files` bucket is private. Its 4 MB limit and supported MIME types are set in SQL. Storage paths start with the authenticated user UUID, and database and Storage RLS policies restrict file records and objects to their owner. Uploaded file contents are never public. The tutor currently reads only TXT, Markdown, CSV, and JSON uploads; other supported files remain available for private preview/download in Courses.

The public `/demo` page is a read-only sample profile and workspace for **Yash Kumar** (Wosen University, B.Tech ECE, Year 1, Semester 1). It is not a shared login or a saved user account. Each real student's course data and files remain private to their own Supabase account.

## Run locally

```bash
npm install
npm run dev
```

Set `GEMINI_API_KEY` in `.env.local` to enable generated answers. Without it, the rest of the app continues to work and the tutor explains that it is offline. AI provider credentials are read only by the server API route.

## Checks and deployment

```bash
npm run lint
npm run build
```

Deploy as a standard Next.js app (for example, to Vercel). Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the hosting environment. Set `GEMINI_API_KEY` only if the tutor should be enabled. For Vercel, add these under the Production environment and redeploy after changing them. Apply the Supabase schema before deployment, add the production callback URL to Supabase Auth redirects, and configure production SMTP. No service-role key is required by the app.

If Vercel reports `TEAM_ACCESS_REQUIRED`, the Git commit author needs access to the Vercel project’s team. A team administrator can grant that access, or an existing team member can publish the commit. Do not work around the team access check by changing the commit author identity.

## Security and operational notes

- The Next.js Proxy checks Supabase sessions for workspace routes and redirects signed-out users to `/login`.
- The course-file API uses the signed-in user's Supabase session, RLS-protected metadata, private Storage objects, and short-lived signed preview URLs. Name duplicates within one user's course are rejected.
- The tutor verifies the user and selected file owner, extracts only a small set of relevant text excerpts, and sends those excerpts with the question. It does not send other files or profile data. It does not parse PDF or Office uploads.
- Tutor requests are limited to 12 per user per minute in each server process. This in-memory limit is best-effort on serverless deployments; use a shared rate limiter for strict cross-instance quotas.
- Course cards still include example resource previews; uploaded course files are stored privately in Supabase.
