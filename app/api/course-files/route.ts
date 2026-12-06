import { createHash, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { Timestamp, type DocumentData } from 'firebase-admin/firestore';
import { getAdminBucket, getAdminDb, getVerifiedSession } from '@/lib/firebase/admin';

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
  return { id, course_code:data.course_code, file_name:data.file_name, mime_type:data.mime_type, file_size:data.file_size, created_at:data.created_at instanceof Timestamp ? data.created_at.toDate().toISOString() : data.created_at };
}

export async function GET(request: Request) {
  const user = await signedIn(request);
  if (!user) return jsonError('Sign in to access your private course files.', 401);
  try {
    const db = getAdminDb();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (searchParams.get('status') === '1') {
      try {
        const [storageAvailable] = await getAdminBucket().exists();
        return NextResponse.json({ storageAvailable });
      } catch {
        return NextResponse.json({ storageAvailable:false });
      }
    }
    if (id) {
      const snapshot = await db.doc(`users/${user.uid}/courseFiles/${id}`).get();
      if (!snapshot.exists) return jsonError('File not found or you do not have access to it.', 404);
      const storagePath = snapshot.get('storage_path') as string;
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
  try {
    await getAdminBucket().file(storagePath).save(Buffer.from(await file.arrayBuffer()), { resumable:false, metadata:{ contentType:mimeType, metadata:{ ownerUid:user.uid, courseCode, recordId:record.id } } });
    const data = { course_code:courseCode, file_name:file.name.slice(0,255), file_name_lowercase:file.name.toLocaleLowerCase(), mime_type:mimeType, file_size:file.size, storage_path:storagePath, created_at:Timestamp.now() };
    try { await record.create(data); }
    catch (error) {
      await getAdminBucket().file(storagePath).delete({ ignoreNotFound:true }).catch(()=>{});
      if (error && typeof error === 'object' && 'code' in error && (error.code === 6 || error.code === 'already-exists')) return jsonError('A file with that name already exists in this course.', 409);
      throw error;
    }
    return NextResponse.json({ file:asRecord(record.id,data) }, { status:201 });
  } catch {
    await getAdminBucket().file(storagePath).delete({ ignoreNotFound:true }).catch(()=>{});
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
    await getAdminBucket().file(snapshot.get('storage_path')).delete({ ignoreNotFound:true });
    await record.delete();
    return NextResponse.json({ ok:true });
  } catch { return jsonError('Could not remove this file right now. Please retry.', 500); }
}
