# StudyBuddy

StudyBuddy is a Next.js 15 App Router study planner. It includes the public landing page, email OTP sign-in, profile setup, schedule, tasks, focus room, quizzes, course resources, peer mentors, opportunities, settings, and a server-side study tutor.

## Run locally

1. Install Node.js 20.9 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill in the Supabase values.
4. Apply [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL editor.
5. Configure Supabase Auth as described below.
6. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

Without Supabase credentials, the existing demo workspace remains available. Demo uploads stay in browser IndexedDB on that device and are not shared.

## Supabase setup

Create a Supabase project and set these environment variables in `.env.local` and the Vercel project:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3000
GEMINI_API_KEY=
```

Use the public anon/publishable key only. Do not put a Supabase service-role key in a `NEXT_PUBLIC_` variable or in this app. The app uses user-scoped Supabase sessions and Row Level Security.

### Email OTP

In Supabase Dashboard → Authentication → Providers → Email, enable email sign-in. In Authentication → Email Templates, configure the sign-in/confirmation template to display the numeric `{{ .Token }}` code. The app requests a one-time email code for both account creation and sign-in, then verifies the six-digit code. Configure your sender/domain and deliverability in Supabase before production use.

Add redirect URLs for local development and production, for example:

- `http://localhost:3000/auth/callback`
- `https://YOUR_DOMAIN/auth/callback`

The profile row is created by a database trigger when a new Supabase Auth user is created. Existing users can have their row created when they save profile settings.

### Database and private course storage

Apply the complete `supabase/schema.sql` in the Supabase SQL editor. It creates the profile and course-file tables, enables owner-scoped RLS, creates the private `course-files` Storage bucket, and adds object policies requiring the first storage path segment to match the signed-in user UUID. Course file objects are never public. The app issues a short-lived signed URL only after checking the current user's file metadata row.

The current upload limit is 4 MB per file to fit the app's serverless upload request; supported extensions are PDF, PNG/JPEG/WebP, TXT/Markdown/CSV/JSON, DOC/DOCX, and PPT/PPTX. Failed metadata creation rolls back the uploaded object. Users can list, preview/download, and delete only their own course files.

For an existing Supabase project, reapplying the schema creates or updates the bucket and policies, and installs the profile trigger. Back up important project data before applying schema changes to a project with existing custom tables or policies.

### AI tutor

Set `GEMINI_API_KEY` on the server in local `.env.local` and Vercel environment settings, then redeploy. It is read only by the server-side `/api/ai` route. If it is unset, the tutor returns an offline-mode explanation instead of pretending it generated an answer.

The tutor accepts a bounded question and recent chat context. It has a short-term per-user request limit per server process. When a student selects a course file, the route checks that the file belongs to the signed-in user, downloads that one object, and retrieves a few relevant excerpts for TXT, Markdown, CSV, or JSON. Other file formats remain available for preview/download but are not parsed by the tutor. File excerpts are treated as student-provided source material; the tutor labels answers as generated guidance and communicates uncertainty.

## Vercel deployment

Import the Git repository using the Next.js preset. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_SITE_URL` to the production environment. Add `GEMINI_API_KEY` when AI is enabled. Apply the Supabase schema and configure the production callback URL and allowed redirect URL before directing students to the deployment.

## Validation

```bash
npm run lint
npm run build
```
