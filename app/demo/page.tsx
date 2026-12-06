import Link from 'next/link';
import { ArrowLeft, BookOpen, CalendarDays, CheckCircle2, Target } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';

const sessions = [
  ['09:00', 'Engineering Mathematics', 'Eigenvalues · problem set', '🎯'],
  ['11:00', 'Applied Physics', 'Wave optics · focused review', '🔬'],
  ['14:00', 'Basic Electrical Engineering', 'Circuit analysis practice', '⚡'],
];

export default function DemoPage() {
  return <main style={{ minHeight: '100vh', padding: '24px clamp(16px,4vw,48px) 70px', maxWidth: 1100, margin: '0 auto' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 32, flexWrap: 'wrap' }}>
      <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 20, fontWeight: 800 }}><BrandMark size={36}/>StudyBuddy</Link>
      <div style={{ display: 'flex', gap: 10 }}><Link className="btn btn-secondary" href="/login"><ArrowLeft size={16}/> Back to login</Link><Link className="btn" href="/signup">Create your account</Link></div>
    </header>
    <div className="pill" style={{ color: 'var(--purple)' }}>✨ SAMPLE STUDENT WORKSPACE</div>
    <section className="card" style={{ marginTop: 12, padding: 'clamp(20px,4vw,32px)', background: 'var(--card)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div aria-hidden="true" style={{ width: 62, height: 62, display: 'grid', placeItems: 'center', borderRadius: 20, background: 'var(--lav)', color: 'var(--purple)', fontSize: 22, fontWeight: 800 }}>YK</div>
        <div style={{ flex: 1 }}><p className="muted" style={{ margin: '0 0 3px' }}>DEMO STUDENT</p><h1 style={{ margin: 0, fontSize: 30 }}>Yash Kumar 👋</h1><p className="muted" style={{ margin: '5px 0 0' }}>Wosen University · B.Tech ECE · Year 1 · Semester 1</p></div>
        <span className="pill">🧪 Demo preview</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginTop: 24 }}>
        {[[CalendarDays,'Today’s plan','3 focused sessions'],[BookOpen,'Courses','5 first-semester subjects'],[Target,'Study goal','4 hours · steady pace']].map(([Icon,title,value])=>{const I=Icon as typeof CalendarDays;return <div className="card" key={title as string} style={{ padding: 17, boxShadow: 'var(--shadow-sm)' }}><I size={19} color="var(--purple)"/><h3 style={{ margin: '10px 0 4px' }}>{title as string}</h3><p className="muted" style={{ margin: 0 }}>{value as string}</p></div>})}
      </div>
    </section>
    <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,380px),1fr))', gap: 16, marginTop: 16 }}>
      <div className="card" style={{ padding: 22 }}><h2 style={{ margin: '0 0 4px', fontSize: 21 }}>📅 A balanced study day</h2><p className="muted" style={{ marginTop: 0 }}>A sample plan shaped around focus time and breaks.</p>{sessions.map(([time,course,topic,emoji])=><div key={time} style={{ display: 'grid', gridTemplateColumns: '55px 1fr', gap: 10, padding: '15px 0', borderTop: '1px solid var(--line)' }}><span className="muted">{time}</span><div><strong>{emoji} {course}</strong><div className="muted" style={{ marginTop: 4 }}>{topic}</div></div></div>)}</div>
      <div className="card" style={{ padding: 22 }}><h2 style={{ margin: '0 0 4px', fontSize: 21 }}>✅ Small wins add up</h2><p className="muted" style={{ marginTop: 0 }}>Example tasks for a first-semester ECE student.</p>{['Review limits and continuity','Finish Ohm’s law practice set','Prepare lab notebook for circuits'].map((task,index)=><div key={task} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '15px 0', borderTop: '1px solid var(--line)' }}><CheckCircle2 size={18} color={index===0?'var(--teal)':'var(--purple)'}/><span>{task}</span></div>)}<p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>This sample preview is not connected to a sign-in or saved account.</p></div>
    </section>
    <div style={{ textAlign: 'center', marginTop: 24 }}><Link className="btn" href="/signup">Make a private StudyBuddy account →</Link></div>
  </main>;
}
