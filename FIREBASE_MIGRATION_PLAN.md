# StudyBuddy Firebase migration plan

## Current status

- Firebase Auth, Firestore-backed private file storage, optional Cloud Storage, and server-side session handling are implemented in the app code.
- Firebase project `dtt-525a5` is connected. Email/Password and Google providers are enabled, and `localhost` plus the production Vercel domain are authorized.
- Firestore rules and indexes are deployed. The Firebase Admin credential is stored as a hidden Vercel secret and in ignored local environment configuration.
- Vercel's Production, Preview, and Development environments contain the Firebase web configuration. The current app is deployed to Vercel Production.
- The Firebase project has no Cloud Storage bucket and billing is disabled. New course uploads now use private Firestore chunks when a bucket is unavailable, so they sync across devices through the signed-in account. Cloud Storage remains an optional faster backend and can be enabled by linking a Cloud Billing account and provisioning a bucket. Previously uploaded IndexedDB files remain on the original browser and are not automatically migrated.
- The Supabase project currently has one profile row and no course, task, schedule, saved-opportunity, or course-file rows.
- The previous Supabase project has not been deleted. It remains available as a rollback and data reference until Firebase has been verified.

## Cutover steps

1. Cloud Storage is optional. If enabling it, link a Cloud Billing account, provision the bucket, and deploy `storage.rules`; the app switches to it automatically when available.
2. Test Google sign-in, email verification, password reset, route protection, profile save, private file upload/view/delete, and tutor access to a file owned by the signed-in user.
3. Verify the Vercel Production deployment after changes.
4. Match the one existing profile to its Firebase user using a verified email, or recreate that profile after sign-in. No uploaded files or course/task records need transfer.
5. Remove the old Supabase project only after the user confirms the migration and profile data are correct.

## Firebase email behavior

The app uses Firebase verification and password-reset links. It does not send six-digit OTP codes. Firebase's email delivery quotas are documented in [Firebase Authentication limits](https://firebase.google.com/docs/auth/limits).
