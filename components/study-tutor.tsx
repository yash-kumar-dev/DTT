'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FileText, LoaderCircle, MessageSquareText, Plus, Send, Sparkles, Trash2, X } from 'lucide-react';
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
const pdfFile = (source: StudyTutorSource) => source.mimeType === 'application/pdf' || /\.pdf$/i.test(source.name);
const supportedFile = (source: StudyTutorSource) => readableTextFile(source) || pdfFile(source);

async function getSavedConversations(scope: string): Promise<SavedConversation[]> {
  const response = await fetch('/api/ai/conversations', { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load saved chats.');
  return (Array.isArray(data.conversations) ? data.conversations : []).filter((item: SavedConversation) => item.scope === scope);
}

export function StudyTutor({
  subject,
  source,
  allowFileSelection = false,
  conversationScope,
  sidebarContent,
  onClose,
  closeDisabled = false,
  showHistory = true,
}: {
  subject: string;
  source?: StudyTutorSource;
  allowFileSelection?: boolean;
  conversationScope?: string;
  sidebarContent?: ReactNode | ((disabled: boolean) => ReactNode);
  onClose?: () => void;
  closeDisabled?: boolean;
  showHistory?: boolean;
}) {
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
  const [failedQuestion, setFailedQuestion] = useState('');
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
        readableTextTypes.has(file.mime_type) || file.mime_type === 'application/pdf' || /\.(txt|md|csv|json|pdf)$/i.test(file.file_name),
      ).map((file: { id: string; file_name: string; course_code: string; mime_type: string; storage_backend?: string }) => ({
        fileId: file.id, name: file.file_name, courseCode: file.course_code, mimeType: file.mime_type, storageBackend: file.storage_backend,
      })));
    }).catch((reason) => { if (active) setFileError(reason instanceof Error ? reason.message : 'Could not load your course files.'); });
    return () => { active = false; };
  }, [allowFileSelection]);

  const activeSource = source ?? courseFiles.find((file) => file.fileId === selectedFileId);
  const inferredScope = source
    ? source.fileId && source.storageBackend !== 'local' ? `file:${source.fileId}` : `view:${source.courseCode ?? 'course'}:${source.name}`
    : activeSource?.fileId ? `file:${activeSource.fileId}` : 'study-room';
  const scope = (conversationScope ?? inferredScope).slice(0, 220);
  const tutorSubject = activeSource?.courseCode ? `${activeSource.courseCode} · ${subject}` : subject;
  const attachPrivateFile = Boolean(activeSource?.fileId && activeSource.storageBackend !== 'local' && supportedFile(activeSource));
  const attachViewedText = Boolean(activeSource?.text && readableTextFile(activeSource));
  const hasReadableSource = attachPrivateFile || attachViewedText;

  useEffect(() => {
    let active = true;
    setConversationId(null);
    setMessages([]);
    setConversations([]);
    setPrompt('');
    setError('');
    setFailedQuestion('');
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
    setFailedQuestion('');
    if (!pendingTurn) setSaveError('');
  }

  async function openConversation(id: string) {
    setOpeningId(id);
    setHistoryError('');
    try {
      const response = await fetch(`/api/ai/conversations?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not open this saved chat.');
      if (data.conversation?.scope !== scope) throw new Error('This chat belongs to a different study topic.');
      setConversationId(id);
      setMessages((data.messages ?? []).map((message: TutorMessage) => ({ role: message.role, content: message.content, source: message.source })));
      setPrompt('');
      setError('');
      setFailedQuestion('');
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
        catch (reason) { setHistoryError(reason instanceof Error ? reason.message : 'The chat was saved, but history could not refresh.'); }
      }
      return true;
    } catch {
      setPendingTurn(turn);
      setSaveError('This reply is still visible, but it has not been saved yet. Retry the save before starting another chat.');
      return false;
    }
  }

  async function askTutor(question = prompt, retryingQuestion = false) {
    const cleanQuestion = question.trim();
    if (!cleanQuestion || loading || pendingTurn) return;
    setError('');
    setSaveError('');
    setFailedQuestion('');
    if (!retryingQuestion) {
      setMessages((previous) => [...previous, { role: 'user' as const, content: cleanQuestion }].slice(-80));
    }
    setPrompt('');
    setLoading(true);
    try {
      const previousMessages = retryingQuestion
        && messages[messages.length - 1]?.role === 'user'
        && messages[messages.length - 1]?.content === cleanQuestion
        ? messages.slice(0, -1)
        : messages;
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanQuestion,
          subject: tutorSubject,
          level,
          mode,
          history: previousMessages.slice(-6).map(({ role, content }) => ({ role, content: content.slice(0, 1200) })),
          ...(attachPrivateFile ? { fileId: activeSource?.fileId } : {}),
          ...(attachViewedText ? { sourceText: activeSource?.text?.slice(0, 15_000), sourceName: activeSource?.name } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The tutor could not answer. Please try again.');
      const reply = String(data.reply || 'The tutor returned an empty answer. Try asking in a different way.');
      const answerSource = String(data.source || '');
      setMessages((previous) => [...previous, { role: 'assistant' as const, content: reply, source: answerSource }].slice(-80));
      await saveTurn({ question: cleanQuestion, answer: reply, answerSource, conversationId, scope, subject: tutorSubject, sourceName: activeSource?.name ?? '' });
    } catch (reason) {
      setFailedQuestion(cleanQuestion);
      setError(reason instanceof Error ? reason.message : 'StudyBuddy AI is temporarily unavailable. Check your connection and retry.');
    } finally { setLoading(false); }
  }

  async function retrySaveTurn() {
    if (!pendingTurn || retryingSave) return;
    setRetryingSave(true);
    await saveTurn(pendingTurn);
    setRetryingSave(false);
  }

  const visibleSaveError = saveError || (pendingTurn ? 'A previous reply is still waiting to be saved. Retry saving it before continuing.' : '');
  const suggestions = hasReadableSource
    ? ['Summarize this material', 'Explain a key idea step by step', 'Make practice questions']
    : ['Explain this topic simply', 'Show a worked example', 'Make practice questions'];

  return <section className="study-tutor-workspace" aria-label="StudyBuddy AI study workspace">
    <aside className="study-tutor-sidebar">
      <div className="study-tutor-brand"><span className="study-tutor-brand-icon"><Sparkles size={17}/></span><span><strong>StudyBuddy</strong><small>Study workspace</small></span></div>
      <button type="button" className="study-tutor-new-chat" onClick={startNewChat} disabled={loading || Boolean(openingId) || Boolean(pendingTurn)}><Plus size={16}/> New chat</button>
      {typeof sidebarContent === 'function' ? sidebarContent(loading || Boolean(openingId) || Boolean(pendingTurn)) : sidebarContent}
      {allowFileSelection&&<section className="study-tutor-sidebar-section">
        <div className="study-tutor-section-title"><FileText size={14}/> Add a course source</div>
        <select className="field study-tutor-sidebar-select" value={selectedFileId} onChange={(event)=>setSelectedFileId(event.target.value)} disabled={loading||Boolean(pendingTurn)}>
          <option value="">General study question</option>
          {courseFiles.map((file)=><option key={file.fileId} value={file.fileId}>{file.courseCode} · {file.name}</option>)}
        </select>
        <small className="muted">Choose one of your text notes or PDFs to ground the tutor.</small>
        {fileError&&<small role="alert" className="study-tutor-error" style={{display:'block'}}>{fileError}</small>}
      </section>}
      {showHistory&&<section className="study-tutor-history">
        <div className="study-tutor-section-title"><MessageSquareText size={14}/> Recent chats <span className="muted">{conversations.length}</span></div>
        <div className="study-tutor-history-list">
          {historyLoading?<p className="muted study-tutor-sidebar-hint">Loading your saved chats…</p>:conversations.length===0?<p className="muted study-tutor-sidebar-hint">Chats for this topic will appear here.</p>:conversations.map((conversation)=><div className="study-tutor-history-row" key={conversation.id}>
            <button type="button" className={`study-tutor-history-open${conversation.id===conversationId?' is-active':''}`} disabled={loading||Boolean(openingId)||Boolean(pendingTurn)} onClick={()=>void openConversation(conversation.id)}>
              <strong>{conversation.title}</strong><small>{conversation.updatedAt?new Date(conversation.updatedAt).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'Saved'} · {Math.floor(conversation.messageCount/2)} turns</small>
            </button>
            <button type="button" className="study-tutor-history-delete" disabled={loading||Boolean(deletingId)||Boolean(pendingTurn)} aria-label={`Delete ${conversation.title}`} onClick={()=>void deleteConversation(conversation.id)}>{deletingId===conversation.id?<LoaderCircle size={14} className="study-tutor-spinner"/>:<Trash2 size={14}/>}</button>
          </div>)}
        </div>
      </section>}
    </aside>

    <main className="study-tutor-main">
      <header className="study-tutor-topbar">
        <div className="study-tutor-topbar-title"><span className="study-tutor-mobile-brand"><Sparkles size={16}/></span><div><strong>{subject}</strong><small>{activeSource?`Using ${activeSource.name}`:'Choose a topic or ask a question'}</small></div>{conversationId&&<span className="study-tutor-saved-pill">Saved</span>}</div>
        <div className="study-tutor-topbar-controls"><label><span className="sr-only">Explanation level</span><select className="study-tutor-mini-select" value={level} onChange={(event)=>setLevel(event.target.value)} disabled={loading}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label><label><span className="sr-only">Tutor mode</span><select className="study-tutor-mini-select" value={mode} onChange={(event)=>setMode(event.target.value)} disabled={loading}><option value="explain">Step-by-step</option><option value="follow_up">Follow-up</option><option value="practice">Practice</option></select></label>{onClose&&<button type="button" className="study-tutor-close" onClick={onClose} disabled={closeDisabled} aria-label="Close study room" title="Close study room and return to courses"><X size={16}/><span>Close room</span></button>}</div>
      </header>

      <div ref={messagesRef} className="study-tutor-messages" role="log" aria-live="polite" aria-relevant="additions text">
        {messages.length===0&&!loading&&<div className="study-tutor-empty"><div className="study-tutor-empty-icon"><Sparkles size={24}/></div><span className="pill">YOUR AI STUDY PARTNER</span><h1>What are we learning today?</h1><p className="muted">Ask for a clear explanation, work through a problem, or turn your course material into practice.</p><div className="study-tutor-suggestions">{suggestions.map((suggestion)=><button key={suggestion} type="button" disabled={Boolean(pendingTurn)} onClick={()=>void askTutor(suggestion)}><span>{suggestion}</span><Send size={14}/></button>)}</div></div>}
        {messages.map((message,index)=><article key={`${index}-${message.role}`} className={`study-tutor-message study-tutor-message-${message.role}`}>
          <strong className="study-tutor-message-label">{message.role==='user'?'You':'✨ StudyBuddy'}</strong>
          {message.role==='assistant'?<TutorMarkdown content={message.content}/>:<div className="study-tutor-user-text">{message.content}</div>}
          {message.role==='assistant'&&<small className="study-tutor-message-note">{message.source==='offline'?'AI is offline because the server AI key is not configured.':activeSource&&pdfFile(activeSource)?'Generated using the PDF you selected. Check important details against the document.':hasReadableSource?'Generated from relevant excerpts of your selected material. Verify details with your course notes.':'Generated study guidance. Verify important details with your course notes.'}</small>}
        </article>)}
        {loading&&<div className="study-tutor-thinking"><LoaderCircle size={17} className="study-tutor-spinner"/> Working through your question…</div>}
      </div>

      {activeSource&&<div className="study-tutor-context-note" role="status"><FileText size={14}/><span>{hasReadableSource?pdfFile(activeSource)?`Using your selected PDF: ${activeSource.name}`:`Using relevant passages from ${activeSource.name}`:pdfFile(activeSource)?'This PDF is local to this browser and cannot be sent to the tutor. Upload it to cloud storage to ask file-specific questions.':'The selected preview cannot be read by the tutor; you can still ask general questions.'}</span></div>}
      {visibleSaveError&&<div role="alert" className="study-tutor-error study-tutor-save-error"><span>{visibleSaveError}</span><button type="button" className="pill" disabled={retryingSave} onClick={()=>void retrySaveTurn()}>{retryingSave?<LoaderCircle size={14} className="study-tutor-spinner"/>:'Retry save'}</button></div>}
      {historyError&&<div role="alert" className="study-tutor-error study-tutor-inline-error">{historyError}</div>}
      {error&&<div role="alert" className="study-tutor-error study-tutor-inline-error study-tutor-send-error"><span>{error}</span>{failedQuestion&&<button type="button" className="pill" disabled={loading} onClick={()=>void askTutor(failedQuestion,true)}>{loading?<LoaderCircle size={14} className="study-tutor-spinner"/>:'Retry'}</button>}</div>}
      <div className="study-tutor-composer-area">
        {messages.length>0&&!loading&&<div className="study-tutor-followups">{suggestions.map((suggestion)=><button key={suggestion} type="button" className="pill" disabled={Boolean(pendingTurn)} onClick={()=>void askTutor(suggestion)}>{suggestion}</button>)}</div>}
        <form className="study-tutor-composer" onSubmit={(event)=>{event.preventDefault();void askTutor()}}>
          <label className="sr-only" htmlFor="study-tutor-prompt">Ask StudyBuddy a question</label>
          <textarea id="study-tutor-prompt" value={prompt} onChange={(event)=>setPrompt(event.target.value)} onKeyDown={(event)=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void askTutor()}}} placeholder={activeSource?`Ask about ${activeSource.name}…`:'Ask StudyBuddy anything about your course…'} maxLength={4000} rows={2} disabled={loading||Boolean(pendingTurn)}/>
          <div className="study-tutor-composer-bottom"><span className="muted">Enter to send · Shift + Enter for a new line</span><button type="submit" aria-label="Send message" disabled={loading||Boolean(pendingTurn)||!prompt.trim()}>{loading?<LoaderCircle size={17} className="study-tutor-spinner"/>:<Send size={17}/>}</button></div>
        </form>
        <small className="study-tutor-disclaimer">AI can make mistakes. Check important answers against your course material.</small>
      </div>
    </main>
  </section>;
}
