import 'server-only';
import { cert, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

function getAdminApp() {
  const existing = getApps().find(app => app.name === 'studybuddy-admin');
  if (existing) return existing;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64
    ? Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64, 'base64').toString('utf8')
    : process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const emulatorsEnabled = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_STORAGE_EMULATOR_HOST);
  if (!projectId || !storageBucket || (!serviceAccountJson && !emulatorsEnabled)) throw new Error('Firebase server setup is incomplete. Configure the project ID, Storage bucket, and server service account.');
  if (emulatorsEnabled && !serviceAccountJson) return initializeApp({ projectId, storageBucket }, 'studybuddy-admin');
  if (!serviceAccountJson) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 is required outside emulator mode.');
  let serviceAccount: ServiceAccount;
  try { serviceAccount = JSON.parse(serviceAccountJson) as ServiceAccount; }
  catch { throw new Error('Firebase Admin credential must decode to a service account JSON object.'); }
  return initializeApp({ credential: cert(serviceAccount), projectId, storageBucket }, 'studybuddy-admin');
}

export function getAdminAuth() { return getAuth(getAdminApp()); }
export function getAdminDb() { return getFirestore(getAdminApp()); }
export function getAdminBucket() { return getStorage(getAdminApp()).bucket(); }

export async function getVerifiedSession(request: Request) {
  const cookieHeader = request.headers.get('cookie') || '';
  const sessionCookie = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith('__session='))?.slice('__session='.length);
  if (!sessionCookie) return null;
  try {
    const decoded = await getAdminAuth().verifySessionCookie(decodeURIComponent(sessionCookie), true);
    return decoded.email_verified === true ? decoded : null;
  }
  catch { return null; }
}
