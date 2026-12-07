export type CourseFileRecord = {
  id: string;
  course_code: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
  storage_backend?: 'vercel-blob' | 'firebase-storage' | 'firestore' | 'local';
};

export type CourseFileStorageBackend = 'vercel-blob' | 'firebase-storage' | 'firestore' | 'local';

export async function getCloudCourseStorageStatus(): Promise<CourseFileStorageBackend> {
  const response = await fetch('/api/course-files?status=1', { cache:'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not check course storage.');
  if (data.storageBackend === 'vercel-blob' || data.storageBackend === 'firebase-storage' || data.storageBackend === 'firestore') return data.storageBackend;
  return 'local';
}

export async function listCloudCourseFiles(courseCode: string): Promise<CourseFileRecord[]> {
  const response = await fetch(`/api/course-files?course=${encodeURIComponent(courseCode)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load course files.');
  return data.files as CourseFileRecord[];
}

export function uploadCloudCourseFile(courseCode: string, file: File, onProgress: (percent: number) => void): Promise<CourseFileRecord> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.set('courseCode', courseCode);
    form.set('file', file);
    const request = new XMLHttpRequest();
    request.open('POST', '/api/course-files');
    request.upload.onprogress = event => { if (event.lengthComputable) onProgress(Math.min(99, Math.round(event.loaded / event.total * 100))); };
    request.onload = () => {
      let data: { file?: CourseFileRecord; error?: string } = {};
      try { data = JSON.parse(request.responseText || '{}'); } catch { reject(new Error('Upload response could not be read. Please retry.')); return; }
      if (request.status >= 200 && request.status < 300) { onProgress(100); if (!data.file) { reject(new Error('Upload completed without file details.')); return; } resolve(data.file); }
      else reject(new Error(data.error || 'Could not upload file.'));
    };
    request.onerror = () => reject(new Error('Network error while uploading. Check your connection and retry.'));
    request.onabort = () => reject(new Error('Upload cancelled.'));
    request.send(form);
  });
}

export async function getCloudFileUrl(id: string): Promise<string> {
  const response = await fetch(`/api/course-files?id=${encodeURIComponent(id)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not open file.');
  return data.url as string;
}

export async function deleteCloudCourseFile(id: string): Promise<void> {
  const response = await fetch(`/api/course-files?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not delete file.');
}
