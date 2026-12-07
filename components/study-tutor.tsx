'use client';

import { useState } from 'react';
import { BookOpen, LoaderCircle, Send, Sparkles } from 'lucide-react';
import { TutorMarkdown } from '@/components/tutor-markdown';

type TutorMessage = { role: 'user' | 'assistant'; content: string; source?: string };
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

export function StudyTutor({ subject, source }: { subject: string; source?: StudyTutorSource }) {
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [level, setLevel] = useState('beginner');
  const [mode, setMode] = useState('explain');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const attachPrivateFile = Boolean(source?.fileId && source.storageBackend !== 'local' && readableTextFile(source));
  const attachViewedText = Boolean(source?.text && readableTextFile(source));
  const hasReadableSource = attachPrivateFile || attachViewedText;

  async function askTutor(question = prompt) {
    const cleanQuestion = question.trim();
    if (!cleanQuestion || loading) return;
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanQuestion,
          subject,
          level,
          mode,
          history: messages.slice(-6).map(({ role, content }) => ({ role, content: content.slice(0, 1200) })),
          ...(attachPrivateFile ? { fileId: source?.fileId } : {}),
          ...(attachViewedText ? { sourceText: source?.text?.slice(0, 15_000), sourceName: source?.name } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The tutor could not answer. Please try again.');
      const reply = String(data.reply || 'The tutor returned an empty answer. Try asking in a different way.');
      setMessages((previous) => [
        ...previous,
        { role: 'user' as const, content: cleanQuestion },
        { role: 'assistant' as const, content: reply, source: String(data.source || '') },
      ].slice(-6));
      setPrompt('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'StudyBuddy AI is temporarily unavailable. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }

  return <section className="card study-tutor-panel" aria-label="StudyBuddy AI tutor" style={{padding:14}}>
    <header style={{display:'flex',alignItems:'center',gap:9}}>
      <span className="pill" aria-hidden="true"><Sparkles size={14} color="var(--purple)"/> AI tutor</span>
      <div style={{minWidth:0}}><strong>StudyBuddy</strong><div className="muted" style={{fontSize:11,overflowWrap:'anywhere'}}>{source ? `${source.courseCode ? `${source.courseCode} · ` : ''}${source.name}` : subject}</div></div>
    </header>

    {source&&<p className="muted" style={{fontSize:11,margin:'9px 0 0'}} role="status">
      {hasReadableSource
        ? '📎 Using this material. Only relevant passages are sent to the tutor.'
        : readableTextFile(source)
          ? 'This file is stored only in this browser and its text is unavailable. Ask a general question or upload it again to cloud storage.'
          : 'This preview format is not readable by the tutor yet. You can still ask general questions about the topic.'}
    </p>}

    <div className="study-tutor-messages" role="log" aria-live="polite" aria-relevant="additions text">
      {messages.length === 0&&!loading&&<div className="study-tutor-empty"><BookOpen size={20} color="var(--purple)"/><strong>Your explanation will appear here</strong><span className="muted">Ask a question or choose a prompt below.</span></div>}
      {messages.map((message,index)=><article key={`${index}-${message.role}`} style={{alignSelf:message.role==='user'?'flex-end':'stretch',maxWidth:message.role==='user'?'90%':'100%',padding:11,borderRadius:12,background:message.role==='user'?'var(--lav)':'var(--soft)',whiteSpace:'pre-wrap',lineHeight:1.6,overflowWrap:'anywhere'}}>
        <strong style={{display:'block',fontSize:11,marginBottom:4}}>{message.role==='user'?'You':'✨ Tutor'}</strong>
        {message.role==='assistant'?<TutorMarkdown content={message.content}/>:message.content}
        {message.role==='assistant'&&<small className="muted" style={{display:'block',marginTop:8}}>{message.source==='offline'?'AI is offline because the server AI key is not configured.':hasReadableSource?'Generated explanation based on relevant material excerpts. Verify details with your course notes.':'Generated study guidance. Verify important details with your course notes.'}</small>}
      </article>)}
      {loading&&<div className="study-tutor-thinking"><LoaderCircle size={17} className="study-tutor-spinner"/> StudyBuddy is working through it…</div>}
    </div>

    <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:10}}>
      {(hasReadableSource?['Summarize the key ideas in this material','Explain an idea in this material with an example','Make practice questions from this material']:['Explain this topic simply','Show a worked example','Make practice questions']).map((suggestion)=>
        <button key={suggestion} type="button" className="pill" disabled={loading} onClick={()=>{setPrompt(suggestion);void askTutor(suggestion)}}>{suggestion}</button>)}
    </div>

    <div className="study-tutor-controls">
      <label><span className="label">Level</span><select className="field" value={level} onChange={(event)=>setLevel(event.target.value)}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>
      <label><span className="label">Tutor mode</span><select className="field" value={mode} onChange={(event)=>setMode(event.target.value)}><option value="explain">Step-by-step</option><option value="follow_up">Follow-up</option><option value="practice">Practice</option></select></label>
    </div>

    {error&&<div role="alert" className="study-tutor-error">{error}</div>}
    <form onSubmit={(event)=>{event.preventDefault();void askTutor()}} style={{display:'grid',gap:8,marginTop:10}}>
      <label className="sr-only" htmlFor="study-tutor-prompt">Ask StudyBuddy a question</label>
      <textarea id="study-tutor-prompt" className="field" rows={3} value={prompt} onChange={(event)=>setPrompt(event.target.value)} placeholder={source?'Ask about this material…':'Ask about eigenvalues, a formula, or a homework step…'} maxLength={4000} style={{resize:'vertical'}}/>
      <button className="btn" type="submit" disabled={loading||!prompt.trim()}><Send size={15}/>{loading?'Thinking…':'Ask StudyBuddy'}</button>
    </form>
  </section>;
}
