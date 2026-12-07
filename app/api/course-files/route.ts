import { createHash, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { del as deleteBlob, put as putBlob } from '@vercel/blob';
import { Timestamp, type DocumentData } from 'firebase-admin/firestore';
import { getAdminBucket, getAdminDb, getVerifiedSession } from '@/lib/firebase/admin';
import { COURSE_FILE_CHUNK_BYTES, readCourseFileBytes } from '@/lib/firebase/course-file-content';
import { getVercelBlobAuthOptions, isVercelBlobConfigured } from '@/lib/vercel-blob-auth';

export const runtime = 'nodejs';
const MAX_FILE_SIZE = 4 * 1024 * 1024;
const extensionTypes: Record<string,string> = {
  pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain',md:'text/markdown',csv:'text/csv',json:'application/json',
  doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function jsonError(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }
async function signedIn(request: Request) {
  const session = await getVerifiedSession(request);
  return session ? { uid: session.uid } : null;
}
function asRecord(id: string, data: DocumentData) {
  const storageBackend = data.storage_backend === 'firestore' ? 'firestore' : data.storage_backend === 'vercel-blob' ? 'vercel-blob' : 'firebase-storage';
  return { id, course_code:data.course_code, file_name:data.file_name, mime_type:data.mime_type, file_size:data.file_size, created_at:data.created_at instanceof Timestamp ? data.created_at.toDate().toISOString() : data.created_at, storage_backend:storageBackend };
}
class DuplicateCourseFileError extends Error {}

export async function GET(request: Request) {
  const user = await signedIn(request);
  if (!user) return jsonError('Sign in to access your private course files.', 401);
  try {
    const db = getAdminDb();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (searchParams.get('status') === '1') {
      const blobAvailable = isVercelBlobConfigured();
      let firebaseStorageAvailable = false;
      if (!blobAvailable) try { [firebaseStorageAvailable] = await getAdminBucket().exists(); } catch { /* Use Firestore if no remote object store is configured. */ }
      await db.collection(`users/${user.uid}/courseFiles`).limit(1).get();
      return NextResponse.json({ storageAvailable:true, storageBackend:blobAvailable?'vercel-blob':firebaseStorageAvailable?'firebase-storage':'firestore' });
    }
    if (id) {
      const snapshot = await db.doc(`users/${user.uid}/courseFiles/${id}`).get();
      if (!snapshot.exists) return jsonError('File not found or you do not have access to it.', 404);
      const metadata = snapshot.data()!;
      if (metadata.storage_backend === 'firestore' || metadata.storage_backend === 'vercel-blob') {
        if (searchParams.get('content') === '1') {
          const contents = await readCourseFileBytes(user.uid, id, metadata);
          const body = new ArrayBuffer(contents.length);
          new Uint8Array(body).set(contents);
          const filename = String(metadata.file_name ?? 'course-file').replace(/[\r\n"\\]/g, '_');
          return new Response(body, { headers:{
            'content-type':String(metadata.mime_type ?? 'application/octet-stream'),
            'content-disposition':`inline; filename="${filename.replace(/[^\x20-\x7e]/g,'_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
            'content-length':String(contents.length),
            'cache-control':'private, no-store',
            'x-content-type-options':'nosniff',
          } });
        }
        const contentUrl = new URL(request.url);
        contentUrl.searchParams.set('content','1');
        return NextResponse.json({ url:contentUrl.toString() });
      }
      const storagePath = metadata.storage_path as string;
      const [url] = await getAdminBucket().file(storagePath).getSignedUrl({ action:'read', expires:Date.now()+60_000 });
      return NextResponse.json({ url });
    }
    const course = searchParams.get('course')?.trim().toUpperCase();
    let query = db.collection(`users/${user.uid}/courseFiles`).orderBy('created_at','desc');
    if (course) query = db.collection(`users/${user.uid}/courseFiles`).where('course_code','==',course).orderBy('created_at','desc');
    const snapshot = await query.get();
    return NextResponse.json({ files:snapshot.docs.map(row=>asRecord(row.id,row.data())) });
  } catch { return jsonError('Could not load course files right now.', 500); }
}

export async function POST(request: Request) {
  const user = await signedIn(request);
  if (!user) return jsonError('Sign in to upload private course files.', 401);
  let form: FormData;
  try { form = await request.formData(); } catch { return jsonError('Upload data was invalid.'); }
  const file = form.get('file');
  const courseCode = String(form.get('courseCode') ?? '').trim().toUpperCase();
  if (!(file instanceof File) || !file.size) return jsonError('Choose a non-empty file to upload.');
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!extensionTypes[extension]) return jsonError('Unsupported file type. Choose a PDF, image, text file, Word document, or PowerPoint file.', 415);
  if (file.size > MAX_FILE_SIZE) return jsonError('Files must be 4 MB or smaller. Compress the file and try again.');
  if (!/^[A-Z0-9_-]{2,20}$/.test(courseCode)) return jsonError('Choose a valid course.');
  const safeName = file.name.normalize('NFKC').replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(-120) || `course-file.${extension}`;
  const mimeType = extensionTypes[extension];
  const db = getAdminDb();
  const files = db.collection(`users/${user.uid}/courseFiles`);
  const uniqueKey = createHash('sha256').update(`${courseCode}\0${file.name.toLocaleLowerCase()}`).digest('hex');
  const record = files.doc(uniqueKey);
  if ((await record.get()).exists) return jsonError('A file with that name already exists in this course.', 409);
  const storagePath = `users/${user.uid}/courses/${courseCode}/${randomUUID()}-${safeName}`;
  const blobAvailable = isVercelBlobConfigured();
  let firebaseStorageAvailable = false;
  let uploadedBlobPath: string | undefined;
  try {
    if (!blobAvailable) try { [firebaseStorageAvailable] = await getAdminBucket().exists(); } catch { /* Firestore fallback keeps private cloud sync available without object storage. */ }
    const storageBackend = blobAvailable?'vercel-blob':firebaseStorageAvailable?'firebase-storage':'firestore';
    const contents = Buffer.from(await file.arrayBuffer());
    const data = { course_code:courseCode, file_name:file.name.slice(0,255), file_name_lowercase:file.name.toLocaleLowerCase(), mime_type:mimeType, file_size:file.size, storage_backend:storageBackend, storage_path:storageBackend==='firestore'?null:storagePath, created_at:Timestamp.now() };
    if (storageBackend === 'firestore') {
      await db.runTransaction(async transaction => {
        const existing = await transaction.get(record);
        if (existing.exists) throw new DuplicateCourseFileError();
        transaction.create(record, data);
        const chunks = Math.ceil(contents.length / COURSE_FILE_CHUNK_BYTES);
        for (let index = 0; index < chunks; index++) {
          const start = index * COURSE_FILE_CHUNK_BYTES;
          const ref = record.collection('chunks').doc(String(index).padStart(4,'0'));
          transaction.create(ref, { index, data:contents.subarray(start, Math.min(start + COURSE_FILE_CHUNK_BYTES, contents.length)) });
        }
      });
    } else {
      if (storageBackend === 'vercel-blob') {
        const blob = await putBlob(storagePath, file, { access:'private', contentType:mimeType, ...getVercelBlobAuthOptions() });
        uploadedBlobPath = blob.pathname;
        data.storage_path = blob.pathname;
      } else {
        await getAdminBucket().file(storagePath).save(contents, { resumable:false, metadata:{ contentType:mimeType, metadata:{ ownerUid:user.uid, courseCode, recordId:record.id } } });
      }
      await record.create(data);
    }
    return NextResponse.json({ file:asRecord(record.id,data) }, { status:201 });
  } catch (error) {
    if (uploadedBlobPath) await deleteBlob(uploadedBlobPath, getVercelBlobAuthOptions()).catch(()=>{});
    else if (firebaseStorageAvailable) await getAdminBucket().file(storagePath).delete({ ignoreNotFound:true }).catch(()=>{});
    if (error instanceof DuplicateCourseFileError || (error && typeof error === 'object' && 'code' in error && (error.code === 6 || error.code === 'already-exists'))) return jsonError('A file with that name already exists in this course.', 409);
    return jsonError('Upload failed. Your file was not saved. Please retry.', 500);
  }
}

export async function DELETE(request: Request) {
  const user = await signedIn(request);
  if (!user) return jsonError('Sign in to delete private course files.', 401);
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !/^[A-Za-z0-9_-]{10,150}$/.test(id)) return jsonError('A valid file ID is required.');
  const record = getAdminDb().doc(`users/${user.uid}/courseFiles/${id}`);
  const snapshot = await record.get();
  if (!snapshot.exists) return jsonError('File not found or you do not have access to it.', 404);
  try {
    if (snapshot.get('storage_backend') === 'firestore') {
      const chunks = await record.collection('chunks').get();
      const batch = getAdminDb().batch();
      chunks.docs.forEach(chunk => batch.delete(chunk.ref));
      batch.delete(record);
      await batch.commit();
    } else if (snapshot.get('storage_backend') === 'vercel-blob') {
      await deleteBlob(snapshot.get('storage_path') as string, getVercelBlobAuthOptions());
      await record.delete();
    } else {
      await getAdminBucket().file(snapshot.get('storage_path')).delete({ ignoreNotFound:true });
      await record.delete();
    }
    return NextResponse.json({ ok:true });
  } catch { return jsonError('Could not remove this file right now. Please retry.', 500); }
}
