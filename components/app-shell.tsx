'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, CalendarDays, CheckSquare, Compass, LogOut, Settings, Timer, UserRound, Users, Brain } from 'lucide-react';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from '@/lib/firebase/client';
import { onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ThemeToggle } from '@/components/theme-toggle';
import { BrandMark } from '@/components/brand-mark';

const nav = [['/schedule','📅 Today',CalendarDays],['/tasks','🎯 Tasks',CheckSquare],['/study','🍅 Study room',Timer],['/quizzes','🧠 Quizzes',Brain],['/courses','📚 Courses',BookOpen],['/mentors','🎓 Peer mentors',Users],['/explore','🏆 Opportunities',Compass]] as const;
type WorkspaceProfile = { name: string; college: string; branch: string; semester: number };

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [profile, setProfile] = useState<WorkspaceProfile>({ name: 'Student', college: '', branch: '', semester: 0 });

  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    return onAuthStateChanged(getFirebaseAuth(), async user => {
      if (!user) { setProfile({ name: 'Student', college: '', branch: '', semester: 0 }); return; }
      try {
        const snapshot = await getDoc(doc(getFirebaseDb(), 'users', user.uid, 'profile', 'main'));
        const data = snapshot.data();
        setProfile({ name: data?.full_name || user.displayName || user.email?.split('@')[0] || 'Student', college: data?.college || '', branch: data?.branch || '', semester: data?.semester || 0 });
      } catch { /* Keep the neutral workspace label if profile details are unavailable. */ }
    });
  }, []);

  async function signOut() {
    try {
      if (isFirebaseConfigured()) await firebaseSignOut(getFirebaseAuth());
      await fetch('/api/auth/session', { method: 'DELETE' });
    } finally {
      location.assign('/');
    }
  }

  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || 'S';
  const details = [profile.college, profile.branch].filter(Boolean).join(' · ') || 'Your StudyBuddy workspace';

  return <div className="min-h-screen">
    <aside className="desktop-only" style={{position:'fixed',inset:'12px auto 12px 12px',width:222,padding:18,borderRight:'2px solid var(--line)',background:'var(--card)',flexDirection:'column',zIndex:5}}>
      <Link href="/schedule" style={{display:'flex',alignItems:'center',gap:10,fontSize:20,fontWeight:800,marginBottom:34}}><BrandMark size={38}/>StudyBuddy</Link>
      <div className="muted" style={{fontSize:10,fontWeight:800,letterSpacing:'.13em',marginBottom:10}}>YOUR WORKSPACE</div>
      {nav.map(([href,label,Icon])=><Link key={href} href={href} style={{display:'flex',alignItems:'center',gap:12,padding:'11px 12px',borderRadius:10,marginBottom:3,color:path===href?'var(--purple)':'var(--muted)',background:path===href?'color-mix(in srgb,var(--purple) 10%,transparent)':'transparent',fontWeight:path===href?700:500}}><Icon size={18}/>{label}</Link>)}
      <div style={{flex:1}}/>
      <Link href="/settings" style={{display:'flex',alignItems:'center',gap:12,padding:12,color:'var(--muted)'}}><UserRound size={18}/>Profile & settings</Link>
      <button onClick={signOut} style={{border:0,background:'transparent',color:'var(--muted)',padding:14,textAlign:'left'}}><LogOut size={16} style={{verticalAlign:'middle',marginRight:10}}/>Sign out</button>
    </aside>
    <main style={{marginLeft:250,minHeight:'100vh'}}>
      <header style={{height:62,border:'2px solid var(--line)',borderRadius:16,boxShadow:'var(--shadow-sm)',margin:'12px 20px 0',display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 clamp(18px,4vw,48px)',background:'var(--card)'}}>
        <div className="muted" style={{fontSize:13}}>{details} {profile.semester > 0 && <span className="pill">SEM {profile.semester}</span>}</div>
        <div style={{display:'flex',alignItems:'center',gap:12}}><ThemeToggle/><Link href="/settings" aria-label={`${profile.name} profile settings`} style={{width:34,height:34,borderRadius:12,display:'grid',placeItems:'center',background:'var(--soft)',fontWeight:800}}>{initials}</Link></div>
      </header>
      <section style={{maxWidth:1260,margin:'0 auto',padding:'34px clamp(18px,4vw,48px) 92px'}}>{children}</section>
    </main>
    <nav className="mobile-only" style={{display:'none',position:'fixed',inset:'auto 0 0',justifyContent:'space-around',padding:'9px 5px calc(9px + env(safe-area-inset-bottom))',background:'var(--card)',borderTop:'1px solid var(--line)',zIndex:8}}>{([['/schedule','📅 Today',CalendarDays],['/tasks','🎯 Tasks',CheckSquare],['/study','Study',Timer],['/courses','📚 Courses',BookOpen],['/settings','Profile',Settings]] as const).map(([href,label,Icon])=><Link key={href} href={href} style={{display:'grid',justifyItems:'center',gap:4,fontSize:10,color:path===href?'var(--purple)':'var(--muted)'}}><Icon size={19}/>{label}</Link>)}</nav>
  </div>;
}
