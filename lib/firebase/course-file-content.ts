import 'server-only';
import { get as getBlob } from '@vercel/blob';
import type { DocumentData } from 'firebase-admin/firestore';
import { getAdminBucket, getAdminDb } from '@/lib/firebase/admin';
import { getVercelBlobAuthOptions } from '@/lib/vercel-blob-auth';

export const COURSE_FILE_CHUNK_BYTES = 512 * 1024;
const MAX_COURSE_FILE_BYTES = 4 * 1024 * 1024;

export async function readCourseFileBytes(uid: string, fileId: string, metadata: DocumentData): Promise<Buffer> {
  if (metadata.storage_backend === 'vercel-blob') {
    if (typeof metadata.storage_path !== 'string' || !metadata.storage_path) throw new Error('Course file storage path is missing.');
    const result = await getBlob(metadata.storage_path, { access:'private', ...getVercelBlobAuthOptions() });
    if (!result || result.statusCode !== 200) throw new Error('Private Vercel Blob file could not be read.');
    const contents = Buffer.from(await new Response(result.stream).arrayBuffer());
    if (contents.length !== metadata.file_size || contents.length > MAX_COURSE_FILE_BYTES) throw new Error('Course file size does not match its metadata.');
    return contents;
  }

  if (metadata.storage_backend !== 'firestore') {
    if (typeof metadata.storage_path !== 'string' || !metadata.storage_path) throw new Error('Course file storage path is missing.');
    const [contents] = await getAdminBucket().file(metadata.storage_path).download();
    return contents;
  }

  const snapshot = await getAdminDb()
    .doc(`users/${uid}/courseFiles/${fileId}`)
    .collection('chunks')
    .orderBy('index')
    .get();
  if (!snapshot.size || snapshot.size > Math.ceil(MAX_COURSE_FILE_BYTES / COURSE_FILE_CHUNK_BYTES)) {
    throw new Error('Course file chunks are missing or invalid.');
  }

  const chunks = snapshot.docs.map((document, index) => {
    if (document.get('index') !== index) throw new Error('Course file chunks are incomplete.');
    const data = document.get('data');
    if (!(Buffer.isBuffer(data) || data instanceof Uint8Array)) throw new Error('Course file chunk data is invalid.');
    return Buffer.from(data);
  });
  const contents = Buffer.concat(chunks);
  if (contents.length !== metadata.file_size || contents.length > MAX_COURSE_FILE_BYTES) {
    throw new Error('Course file size does not match its metadata.');
  }
  return contents;
}
