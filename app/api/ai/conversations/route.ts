import { NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminDb, getVerifiedSession } from '@/lib/firebase/admin';

export const runtime = 'nodejs';
const maxBodyBytes = 80_000;
const conversationIdPattern = /^[A-Za-z0-9_-]{10,64}$/;

type SavedMessage = { role: 'user' | 'assistant'; content: string; source?: string };
function jsonError(error: string, status = 400) { return NextResponse.json({ error }, { status }); }
function iso(value: unknown) { return value instanceof Timestamp ? value.toDate().toISOString() : null; }

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Request body is missing.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBodyBytes) {
      await reader.cancel();
      throw new RangeError('Conversation request is too large.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

export async function GET(request: Request) {
  const user = await getVerifiedSession(request);
  if (!user) return jsonError('Sign in to access your saved tutor chats.', 401);
  try {
    const collection = getAdminDb().collection(`users/${user.uid}/tutorConversations`);
    const id = new URL(request.url).searchParams.get('id');
    if (id) {
      if (!conversationIdPattern.test(id)) return jsonError('Conversation ID is invalid.');
      const ref = collection.doc(id);
      const conversation = await ref.get();
      if (!conversation.exists) return jsonError('Saved chat not found.', 404);
      const messageSnapshot = await ref.collection('messages').orderBy('order', 'desc').limit(80).get();
      const messages = messageSnapshot.docs.reverse().map((document) => {
        const data = document.data();
        return { role: data.role, content: data.content, source: data.source ?? '', createdAt: iso(data.created_at) };
      });
      return NextResponse.json({
        conversation: { id, title: conversation.get('title') ?? 'Study chat', subject: conversation.get('subject') ?? '', scope: conversation.get('scope') ?? 'study-room', sourceName: conversation.get('source_name') ?? '', updatedAt: iso(conversation.get('updated_at')) },
        messages,
      });
    }

    const snapshot = await collection.orderBy('updated_at', 'desc').limit(100).get();
    const conversations = snapshot.docs.map((document) => ({
      id: document.id,
      title: document.get('title') ?? 'Study chat',
      subject: document.get('subject') ?? '',
      scope: document.get('scope') ?? 'study-room',
      sourceName: document.get('source_name') ?? '',
      messageCount: document.get('message_count') ?? 0,
      updatedAt: iso(document.get('updated_at')),
    }));
    return NextResponse.json({ conversations });
  } catch {
    return jsonError('Could not load saved tutor chats right now.', 500);
  }
}

export async function POST(request: Request) {
  const user = await getVerifiedSession(request);
  if (!user) return jsonError('Sign in to save tutor chats.', 401);
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > maxBodyBytes) return jsonError('Conversation request is too large.', 413);
  let body: Record<string, unknown>;
  try { body = await readBody(request); }
  catch (error) { return jsonError(error instanceof RangeError ? 'Conversation request is too large.' : 'Conversation request must be valid JSON.', error instanceof RangeError ? 413 : 400); }

  const db = getAdminDb();
  const collection = db.collection(`users/${user.uid}/tutorConversations`);
  if (!Array.isArray(body.messages) || body.messages.length !== 2) return jsonError('A saved tutor turn must include the question and answer.');
  const messages: SavedMessage[] = [];
  for (const item of body.messages) {
    if (!item || typeof item !== 'object') return jsonError('Tutor message is invalid.');
    const message = item as Record<string, unknown>;
    if ((message.role !== 'user' && message.role !== 'assistant') || typeof message.content !== 'string' || !message.content.trim() || message.content.length > 12_000) return jsonError('Tutor message is invalid or too long.');
    if (message.source !== undefined && (typeof message.source !== 'string' || message.source.length > 80)) return jsonError('Tutor answer source is invalid.');
    messages.push({ role: message.role, content: message.content, source: typeof message.source === 'string' ? message.source : '' });
  }
  if (messages[0].role !== 'user' || messages[1].role !== 'assistant') return jsonError('Tutor messages must be saved in question and answer order.');

  if (body.id === undefined) {
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 4000) return jsonError('Add a question to title this chat.');
    if (typeof body.subject !== 'string' || body.subject.length > 120) return jsonError('Subject is invalid.');
    if (typeof body.scope !== 'string' || !body.scope.trim() || body.scope.length > 220) return jsonError('Chat scope is invalid.');
    if (body.sourceName !== undefined && (typeof body.sourceName !== 'string' || body.sourceName.length > 255)) return jsonError('Source name is invalid.');
    const now = Timestamp.now();
    const ref = collection.doc();
    const title = body.title.trim().replace(/\s+/g, ' ').slice(0, 100);
    try {
      const batch = db.batch();
      batch.create(ref, {
        title,
        subject: body.subject.trim(),
        scope: body.scope,
        source_name: typeof body.sourceName === 'string' ? body.sourceName.slice(0, 255) : '',
        message_count: messages.length,
        created_at: now,
        updated_at: now,
      });
      messages.forEach((message, order) => batch.create(ref.collection('messages').doc(), { ...message, order, created_at: now }));
      await batch.commit();
      return NextResponse.json({ id: ref.id }, { status: 201 });
    } catch { return jsonError('Could not save this tutor chat. Your answer is still available; please try again.', 500); }
  }

  if (typeof body.id !== 'string' || !conversationIdPattern.test(body.id)) return jsonError('Conversation ID is invalid.');

  try {
    const ref = collection.doc(body.id);
    const messageRefs = messages.map(() => ref.collection('messages').doc());
    const now = Timestamp.now();
    const missing = await db.runTransaction(async (transaction) => {
      const conversation = await transaction.get(ref);
      if (!conversation.exists) return true;
      const firstOrder = Number(conversation.get('message_count') ?? 0);
      messages.forEach((message, index) => transaction.create(messageRefs[index], { ...message, order: firstOrder + index, created_at: now }));
      transaction.update(ref, { updated_at: now, message_count: firstOrder + messages.length });
      return false;
    });
    if (missing) return jsonError('Saved chat not found.', 404);
    return NextResponse.json({ ok: true });
  } catch { return jsonError('Could not save this tutor reply. Please retry saving the chat.', 500); }
}

export async function DELETE(request: Request) {
  const user = await getVerifiedSession(request);
  if (!user) return jsonError('Sign in to delete saved tutor chats.', 401);
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !conversationIdPattern.test(id)) return jsonError('Conversation ID is invalid.');
  const ref = getAdminDb().doc(`users/${user.uid}/tutorConversations/${id}`);
  try {
    if (!(await ref.get()).exists) return jsonError('Saved chat not found.', 404);
    const messages = ref.collection('messages');
    while (true) {
      const page = await messages.limit(400).get();
      if (page.empty) break;
      const batch = getAdminDb().batch();
      page.docs.forEach((document) => batch.delete(document.ref));
      await batch.commit();
      if (page.size < 400) break;
    }
    await ref.delete();
    return NextResponse.json({ ok: true });
  } catch { return jsonError('Could not delete this saved chat. Please retry.', 500); }
}
