# StudyBuddy Firebase migration plan

## Current status

- Firebase Auth, Firestore, Storage, and server-side session handling are implemented in the app code.
- Firebase project `dtt-525a5` is connected. Email/Password and Google providers are enabled, and `localhost` plus the production Vercel domain are authorized.
- Firestore rules and indexes are deployed. The Firebase Admin credential is stored as a hidden Vercel secret and in ignored local environment configuration.
- Vercel's Production, Preview, and Development environments contain the Firebase web configuration. The app code has not yet been deployed to Vercel.
- The Firebase project has no Cloud Storage bucket, project billing is disabled, and the connected Google account exposes no Cloud Billing accounts. The Courses page has a disclosed IndexedDB fallback so the demo can upload and preview files on the current browser; those files do not sync. Deploying Firebase Storage remains blocked until a billing account is added and the bucket is provisioned.
- The Supabase project currently has one profile row and no course, task, schedule, saved-opportunity, or course-file rows.
- The previous Supabase project has not been deleted. It remains available as a rollback and data reference until Firebase has been verified.

## Cutover steps

1. Enable Firebase billing and provision the default Cloud Storage bucket. This uses the Blaze pay-as-you-go plan and may incur charges; approve billing before this step.
2. Deploy `storage.rules` after the bucket exists.
3. Test Google sign-in, email verification, password reset, route protection, profile save, private file upload/view/delete, and tutor access to a file owned by the signed-in user.
4. Deploy the configured app to Vercel and verify production.
5. Match the one existing profile to its Firebase user using a verified email, or recreate that profile after sign-in. No uploaded files or course/task records need transfer.
6. Remove the old Supabase project only after the user confirms the migration and profile data are correct.

## Firebase email behavior

The app uses Firebase verification and password-reset links. It does not send six-digit OTP codes. Firebase's email delivery quotas are documented in [Firebase Authentication limits](https://firebase.google.com/docs/auth/limits).
