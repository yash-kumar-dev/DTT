import type { CourseFileRecord } from '@/lib/course-files';

type StoredCourseFile = CourseFileRecord & { blob: Blob };
const DB_NAME = 'studybuddy-local-course-files';
const STORE_NAME = 'files';

function metadataOf(file: StoredCourseFile): CourseFileRecord {
  return { id:file.id, course_code:file.course_code, file_name:file.file_name, mime_type:file.mime_type, file_size:file.file_size, created_at:file.created_at, storage_backend:'local' };
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('This browser does not support local course file storage.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath:'id' });
        store.createIndex('course_code', 'course_code', { unique:false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Could not open local course file storage.'));
  });
}

export async function listLocalCourseFiles(courseCode: string): Promise<CourseFileRecord[]> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).index('course_code').getAll(courseCode);
      request.onsuccess = () => resolve((request.result as StoredCourseFile[])
        .map(metadataOf)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)));
      request.onerror = () => reject(new Error('Could not read local course files.'));
    });
  } finally { database.close(); }
}

export async function saveLocalCourseFile(courseCode: string, file: File): Promise<CourseFileRecord> {
  const database = await openDatabase();
  const record: StoredCourseFile = {
    id:crypto.randomUUID(), course_code:courseCode, file_name:file.name, mime_type:file.type,
    file_size:file.size, created_at:new Date().toISOString(), blob:file,
  };
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).add(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Could not save this file on the device. Check available browser storage and try again.'));
      transaction.onabort = () => reject(new Error('Local file save was cancelled.'));
    });
    return metadataOf(record);
  } finally { database.close(); }
}

export async function getLocalCourseFile(id: string): Promise<(CourseFileRecord & { blob: Blob }) | null> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id);
      request.onsuccess = () => resolve((request.result as StoredCourseFile | undefined) ?? null);
      request.onerror = () => reject(new Error('Could not open the local course file.'));
    });
  } finally { database.close(); }
}

export async function deleteLocalCourseFile(id: string): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Could not delete the local course file.'));
      transaction.onabort = () => reject(new Error('Local file deletion was cancelled.'));
    });
  } finally { database.close(); }
}
