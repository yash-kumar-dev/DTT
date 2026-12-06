import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
const BUCKET = 'course-files';
const MAX_FILE_SIZE = 4 * 1024 * 1024;
const extensionTypes: Record<string,string> = {
  pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain',md:'text/markdown',csv:'text/csv',json:'application/json',
  doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function jsonError(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }

async function signedInClient() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return { error: jsonError('Supabase is not configured. Add the project URL and anon key to enable shared file storage.', 503) };
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: jsonError('Sign in to access your private course files.', 401) };
  return { supabase, user };
}

export async function GET(request: Request) {
  const auth = await signedInClient();
  if ('error' in auth) return auth.error;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (id) {
    const { data: row, error } = await auth.supabase.from('course_files').select('storage_path').eq('id', id).single();
    if (error || !row) return jsonError('File not found or you do not have access to it.', 404);
    const { data, error: signError } = await auth.supabase.storage.from(BUCKET).createSignedUrl(row.storage_path, 60);
    if (signError || !data?.signedUrl) return jsonError('Could not create a private file preview link.', 500);
    return NextResponse.json({ url: data.signedUrl });
  }
  const course = searchParams.get('course');
  let query = auth.supabase.from('course_files').select('id,course_code,file_name,mime_type,file_size,created_at').order('created_at', { ascending: false });
  if (course) query = query.eq('course_code', course);
  const { data, error } = await query;
  if (error) return jsonError('Could not load course files.', 500);
  return NextResponse.json({ files: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await signedInClient();
  if ('error' in auth) return auth.error;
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
  const storagePath = `${auth.user.id}/${courseCode}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await auth.supabase.storage.from(BUCKET).upload(storagePath, file, { contentType: mimeType, upsert: false });
  if (uploadError) return jsonError('Upload failed. Check your connection and try again.', 400);
  const { data, error } = await auth.supabase.from('course_files').insert({
    user_id: auth.user.id,
    course_code: courseCode,
    file_name: file.name.slice(0, 255),
    mime_type: mimeType,
    file_size: file.size,
    storage_path: storagePath,
  }).select('id,course_code,file_name,mime_type,file_size,created_at').single();
  if (error || !data) {
    await auth.supabase.storage.from(BUCKET).remove([storagePath]);
    if (error?.code === '23505') return jsonError('A file with that name already exists in this course.', 409);
    return jsonError('File bytes uploaded, but metadata could not be saved. Please try again.', 500);
  }
  return NextResponse.json({ file: data }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await signedInClient();
  if ('error' in auth) return auth.error;
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return jsonError('A file ID is required.');
  const { data: row, error: findError } = await auth.supabase.from('course_files').select('storage_path').eq('id', id).single();
  if (findError || !row) return jsonError('File not found or you do not have access to it.', 404);
  const { error: deleteError } = await auth.supabase.from('course_files').delete().eq('id', id);
  if (deleteError) return jsonError('Could not remove the file record.', 500);
  const { error: storageError } = await auth.supabase.storage.from(BUCKET).remove([row.storage_path]);
  if (storageError) return jsonError('The file record was removed, but its stored copy could not be cleaned up.', 500);
  return NextResponse.json({ ok: true });
}
