'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, LoaderCircle, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import { TutorMarkdown } from '@/components/tutor-markdown';

type TutorMessage = { role: 'user' | 'assistant'; content: string; source?: string };
type SavedConversation = { id: string; title: string; scope: string; updatedAt: string | null; messageCount: number };
type PendingTurn = { question: string; answer: string; answerSource: string; conversationId: string | null; scope: string; subject: string; sourceName: string };
export type StudyTutorSource = {
  name: string;
  courseCode?: string;
  mimeType?: string;
  storageBackend?: string;
  fileId?: string;
  text?: string;
};

const readableTextTypes = new Set(['text/plain', 'text/markdown', 'text/csv', 'application/json']);
const readableTextFile = (source: StudyTutorSource) =>
  readableTextTypes.has(source.mimeType ?? '') || /\.(txt|md|csv|json)$/i.test(source.name);

async function getSavedConversations(scope: string): Promise<SavedConversation[]> {
  const response = await fetch('/api/ai/conversations', { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load saved chats.');
  return (Array.isArray(data.conversations) ? data.conversations : []).filter((item: SavedConversation) => item.scope === scope);
}

export function StudyTutor({ subject, source, allowFileSelection = false }: { subject: string; source?: StudyTutorSource; allowFileSelection?: boolean }) {
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<SavedConversation[]>([]);
  const [courseFiles, setCourseFiles] = useState<StudyTutorSource[]>([]);
  const [selectedFileId, setSelectedFileId] = useState('');
  const [level, setLevel] = useState('beginner');
  const [mode, setMode] = useState('explain');
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [openingId, setOpeningId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [fileError, setFileError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [pendingTurn, setPendingTurn] = useState<PendingTurn | null>(null);
  const [retryingSave, setRetryingSave] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!allowFileSelection) return;
    let active = true;
    fetch('/api/course-files', { cache: 'no-store' }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load your course files.');
      if (active) setCourseFiles((data.files ?? []).filter((file: { mime_type: string; file_name: string }) =>
        readableTextTypes.has(file.mime_type) || /\.(txt|md|csv|json)$/i.test(file.file_name),
      ).map((file: { id: string; file_name: string; course_code: string; mime_type: string; storage_backend?: string }) => ({
        fileId: file.id, name: file.file_name, courseCode: file.course_code, mimeType: file.mime_type, storageBackend: file.storage_backend,
      })));
    }).catch((reason) => { if (active) setFileError(reason instanceof Error ? reason.message : 'Could not load your course files.'); });
    return () => { active = false; };
  }, [allowFileSelection]);

  const activeSource = source ?? courseFiles.find((file) => file.fileId === selectedFileId);
  const scope = (source
    ? source.fileId && source.storageBackend !== 'local' ? `file:${source.fileId}` : `view:${source.courseCode ?? 'course'}:${source.name}`
    : activeSource?.fileId ? `file:${activeSource.fileId}` : 'study-room').slice(0, 220);
  const tutorSubject = activeSource?.courseCode ? `${activeSource.courseCode} course materials` : subject;
  const attachPrivateFile = Boolean(activeSource?.fileId && activeSource.storageBackend !== 'local' && readableTextFile(activeSource));
  const attachViewedText = Boolean(activeSource?.text && readableTextFile(activeSource));
  const hasReadableSource = attachPrivateFile || attachViewedText;

  useEffect(() => {
    let active = true;
    setConversationId(null);
    setMessages([]);
    setConversations([]);
    setPrompt('');
    setError('');
    setHistoryError('');
    setHistoryLoading(true);
    getSavedConversations(scope).then((rows) => { if (active) setConversations(rows); })
      .catch((reason) => { if (active) setHistoryError(reason instanceof Error ? reason.message : 'Could not load saved chats.'); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [scope]);

  useEffect(() => {
    const list = messagesRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, loading]);

  function startNewChat() {
    setConversationId(null);
    setMessages([]);
    setPrompt('');
    setError('');
    setSaveError('');
  }

  async function openConversation(id: string) {
    setOpeningId(id);
    setHistoryError('');
    try {
      const response = await fetch(`/api/ai/conversations?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not open this saved chat.');
      if (data.conversation?.scope !== scope) throw new Error('This chat belongs to a different study material.');
      setConversationId(id);
      setMessages((data.messages ?? []).map((message: TutorMessage) => ({ role: message.role, content: message.content, source: message.source })));
      setPrompt('');
      setError('');
      setSaveError('');
    } catch (reason) {
      setHistoryError(reason instanceof Error ? reason.message : 'Could not open this saved chat.');
    } finally { setOpeningId(''); }
  }

  async function deleteConversation(id: string) {
    setDeletingId(id);
    setHistoryError('');
    try {
      const response = await fetch(`/api/ai/conversations?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not delete this chat.');
      setConversations((previous) => previous.filter((conversation) => conversation.id !== id));
      if (conversationId === id) startNewChat();
    } catch (reason) {
      setHistoryError(reason instanceof Error ? reason.message : 'Could not delete this chat.');
    } finally { setDeletingId(''); }
  }

  async function saveTurn(turn: PendingTurn) {
    const body = {
      ...(turn.conversationId ? { id: turn.conversationId } : { title: turn.question, subject: turn.subject, scope: turn.scope, sourceName: turn.sourceName }),
      messages: [
        { role: 'user', content: turn.question },
        { role: 'assistant', content: turn.answer, source: turn.answerSource },
      ],
    };
    try {
      const response = await fetch('/api/ai/conversations', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save this chat.');
      const savedId = turn.conversationId ?? (typeof data.id === 'string' ? data.id : null);
      if (!turn.conversationId && savedId && scope === turn.scope) setConversationId((current) => current === null ? savedId : current);
      setPendingTurn((current) => current === turn ? null : current);
      setSaveError('');
      if (scope === turn.scope) {
        try { setConversations(await getSavedConversations(turn.scope)); }
        catch (reason) { setHistoryError(reason instanceof Error ? reason.message : 'The chat was saved, but the history list could not refresh.'); }
      }
      return true;
    } catch {
      setPendingTurn(turn);
      setSaveError('Your answer is here, but this turn has not been saved to chat history yet. Retry the save before leaving.');
      return false;
    }
  }

  async function askTutor(question = prompt) {
    const cleanQuestion = question.trim();
    if (!cleanQuestion || loading) return;
    setError('');
    setSaveError('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanQuestion,
          subject: tutorSubject,
          level,
          mode,
          history: messages.slice(-6).map(({ role, content }) => ({ role, content: content.slice(0, 1200) })),
          ...(attachPrivateFile ? { fileId: activeSource?.fileId } : {}),
          ...(attachViewedText ? { sourceText: activeSource?.text?.slice(0, 15_000), sourceName: activeSource?.name } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The tutor could not answer. Please try again.');
      const reply = String(data.reply || 'The tutor returned an empty answer. Try asking in a different way.');
      const answerSource = String(data.source || '');
      setMessages((previous) => [...previous, { role: 'user' as const, content: cleanQuestion }, { role: 'assistant' as const, content: reply, source: answerSource }].slice(-80));
      setPrompt('');
      await saveTurn({ question: cleanQuestion, answer: reply, answerSource, conversationId, scope, subject: tutorSubject, sourceName: activeSource?.name ?? '' });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'StudyBuddy AI is temporarily unavailable. Check your connection and retry.');
    } finally { setLoading(false); }
  }

  async function retrySaveTurn() {
    if (!pendingTurn || retryingSave) return;
    setRetryingSave(true);
    await saveTurn(pendingTurn);
    setRetryingSave(false);
  }

  return <section className="card study-tutor-panel" aria-label="StudyBuddy AI tutor" style={{padding:14}}>
    <header style={{display:'flex',alignItems:'center',gap:9}}>
      <span className="pill" aria-hidden="true"><Sparkles size={14} color="var(--purple)"/> AI tutor</span>
      <div style={{minWidth:0,flex:1}}><strong>StudyBuddy</strong><div className="muted" style={{fontSize:11,overflowWrap:'anywhere'}}>{activeSource ? `${activeSource.courseCode ? `${activeSource.courseCode} · ` : ''}${activeSource.name}` : subject}</div></div>
      {conversationId&&<span className="pill">Saved chat</span>}
    </header>

    <div className="study-tutor-history">
      <details>
        <summary>🕘 Previous chats <span className="muted">({conversations.length})</span></summary>
        <div className="study-tutor-history-list">
          {historyLoading?<p className="muted">Loading your saved chats…</p>:conversations.length===0?<p className="muted">No previous chats here yet. New conversations will be saved automatically.</p>:conversations.map((conversation)=><div className="study-tutor-history-row" key={conversation.id}>
            <button type="button" className="study-tutor-history-open" disabled={loading||Boolean(openingId)} onClick={()=>void openConversation(conversation.id)}>
              <strong>{conversation.title}</strong><small className="muted">{conversation.updatedAt?new Date(conversation.updatedAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'Saved chat'} · {Math.floor(conversation.messageCount/2)} turns</small>
            </button>
            <button type="button" className="pill" disabled={loading||Boolean(deletingId)} aria-label={`Delete ${conversation.title}`} onClick={()=>void deleteConversation(conversation.id)}>{deletingId===conversation.id?<LoaderCircle size={14} className="study-tutor-spinner"/>:<Trash2 size={14}/>}</button>
          </div>)}
        </div>
      </details>
      <button type="button" className="pill" onClick={startNewChat} disabled={loading||Boolean(openingId)}><Plus size={14}/> New chat</button>
    </div>
    {historyError&&<div role="alert" className="study-tutor-error">{historyError}</div>}

    {allowFileSelection&&<label style={{display:'block',marginTop:10}}><span className="label">Use a course text file (optional)</span><select className="field" value={selectedFileId} onChange={(event)=>setSelectedFileId(event.target.value)}><option value="">General study question</option>{courseFiles.map((file)=><option key={file.fileId} value={file.fileId}>{file.courseCode} · {file.name}</option>)}</select><small className="muted">Only relevant excerpts from the selected file are sent to AI.</small>{fileError&&<small role="alert" className="study-tutor-error" style={{display:'block'}}>{fileError}</small>}</label>}

    {activeSource&&<p className="muted" style={{fontSize:11,margin:'9px 0 0'}} role="status">
      {hasReadableSource
        ? '📎 Using this material. Only relevant passages are sent to the tutor.'
        : readableTextFile(activeSource)
          ? 'This file is stored only in this browser and its text is unavailable. Ask a general question or upload it again to cloud storage.'
          : 'This preview format is not readable by the tutor yet. You can still ask general questions about the topic.'}
    </p>}

    <div ref={messagesRef} className="study-tutor-messages" role="log" aria-live="polite" aria-relevant="additions text">
      {messages.length===0&&!loading&&<div className="study-tutor-empty"><BookOpen size={20} color="var(--purple)"/><strong>Your explanation will appear here</strong><span className="muted">Ask a question or choose a prompt below.</span></div>}
      {messages.map((message,index)=><article key={`${index}-${message.role}`} style={{alignSelf:message.role==='user'?'flex-end':'stretch',maxWidth:message.role==='user'?'90%':'100%',padding:11,borderRadius:12,background:message.role==='user'?'var(--lav)':'var(--soft)',whiteSpace:'pre-wrap',lineHeight:1.6,overflowWrap:'anywhere'}}>
        <strong style={{display:'block',fontSize:11,marginBottom:4}}>{message.role==='user'?'You':'✨ Tutor'}</strong>
        {message.role==='assistant'?<TutorMarkdown content={message.content}/>:message.content}
        {message.role==='assistant'&&<small className="muted" style={{display:'block',marginTop:8}}>{message.source==='offline'?'AI is offline because the server AI key is not configured.':hasReadableSource?'Generated explanation based on relevant material excerpts. Verify details with your course notes.':'Generated study guidance. Verify important details with your course notes.'}</small>}
      </article>)}
      {loading&&<div className="study-tutor-thinking"><LoaderCircle size={17} className="study-tutor-spinner"/> StudyBuddy is working through it…</div>}
    </div>

    <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:10}}>
      {(hasReadableSource?['Summarize the key ideas in this material','Explain an idea in this material with an example','Make practice questions from this material']:['Explain this topic simply','Show a worked example','Make practice questions']).map((suggestion)=><button key={suggestion} type="button" className="pill" disabled={loading} onClick={()=>{setPrompt(suggestion);void askTutor(suggestion)}}>{suggestion}</button>)}
    </div>

    <div className="study-tutor-controls">
      <label><span className="label">Level</span><select className="field" value={level} onChange={(event)=>setLevel(event.target.value)}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>
      <label><span className="label">Tutor mode</span><select className="field" value={mode} onChange={(event)=>setMode(event.target.value)}><option value="explain">Step-by-step</option><option value="follow_up">Follow-up</option><option value="practice">Practice</option></select></label>
    </div>

    {saveError&&<div role="alert" className="study-tutor-error" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><span>{saveError}</span><button type="button" className="pill" disabled={retryingSave} onClick={()=>void retrySaveTurn()}>{retryingSave?<LoaderCircle size={14} className="study-tutor-spinner"/>:'Retry save'}</button></div>}
    {error&&<div role="alert" className="study-tutor-error">{error}</div>}
    <form onSubmit={(event)=>{event.preventDefault();void askTutor()}} style={{display:'grid',gap:8,marginTop:10}}>
      <label className="sr-only" htmlFor="study-tutor-prompt">Ask StudyBuddy a question</label>
      <textarea id="study-tutor-prompt" className="field" rows={3} value={prompt} onChange={(event)=>setPrompt(event.target.value)} placeholder={activeSource?'Ask about this material…':'Ask about eigenvalues, a formula, or a homework step…'} maxLength={4000} style={{resize:'vertical'}}/>
      <button className="btn" type="submit" disabled={loading||!prompt.trim()}><Send size={15}/>{loading?'Thinking…':'Ask StudyBuddy'}</button>
    </form>
  </section>;
}
