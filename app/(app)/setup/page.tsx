'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/app-shell';
import { Card, Heading } from '@/components/ui';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase/client';
import { addDoc, collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';

const courses = [['MA101','Engineering Mathematics'],['PH102','Applied Physics'],['EC103','BEEE'],['CS104','CTPS'],['HS105','EVS']];
const blocks = [
  { time_range: '10:30 – 12:00', title: 'Engineering Math: Eigenvalues P-Set', course_name: 'Engineering Mathematics', block_type: 'Deep Focus', location: 'Library Quiet Wing' },
  { time_range: '13:30 – 15:00', title: 'Applied Physics: Wave Optics', course_name: 'Applied Physics', block_type: 'Study', location: 'Central Library' },
];
export default function Setup() {
  const [selected,setSelected] = useState(['MA101','PH102','EC103','CS104','HS105']);
  const [peak,setPeak] = useState('afternoon');
  const [hours,setHours] = useState(4.5);
  const [busy,setBusy] = useState(false);
  const router = useRouter();
  async function save() {
    setBusy(true);
    try {
      localStorage.setItem('studybuddy-blueprint', JSON.stringify({ selected, peak, hours, pomodoro:true, protectSaturday:true }));
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Your Firebase session has expired. Sign in again.');
      const db = getFirebaseDb();
      const profileRef = doc(db, 'users', user.uid, 'profile', 'main');
      const profileSnapshot = await getDoc(profileRef);
      const currentProfile = profileSnapshot.data() || {};
      await setDoc(profileRef, { full_name:currentProfile.full_name||user.displayName||'', email:user.email||'', college:currentProfile.college||'', branch:currentProfile.branch||'', semester:currentProfile.semester||1, peak_window:peak, daily_capacity_hrs:hours, pomodoro_enabled:true, protect_saturday:true, updated_at:new Date().toISOString() }, { merge:true });
      const courseWrites = courses.filter(([code]) => selected.includes(code)).map(([code,name],i) => setDoc(doc(db,'users',user.uid,'courses',code), { code, name, credits:i===4?2:4, load_label:['Heavy Load','Numericals','Lab + Theory','Coding Labs','Readings'][i], color_hex:['#673AB7','#536DFE','#40C4C8','#F4A642','#E87598'][i], created_at:new Date().toISOString() }, { merge:true }));
      await Promise.all(courseWrites);
      const blocksRef = collection(db,'users',user.uid,'scheduleBlocks');
      const existingBlocks = await getDocs(query(blocksRef, where('template','==','starter')));
      if (existingBlocks.empty) await Promise.all(blocks.map(b=>addDoc(blocksRef,{...b,day_of_week:4,template:'starter',completed:false,created_at:new Date().toISOString()})));
      const tasksRef = collection(db,'users',user.uid,'tasks');
      const existingTasks = await getDocs(query(tasksRef, where('template','==','starter')));
      if (existingTasks.empty) await Promise.all([{title:'Engineering Math: Eigenvalues P-Set',course_name:'Engineering Mathematics',category:'Academic',urgency:'high',est_hours:2},{title:'CTPS Lab 5: Min-Heap implementation',course_name:'CTPS',category:'Labs',urgency:'normal',est_hours:1.5}].map(task=>addDoc(tasksRef,{...task,template:'starter',completed:false,created_at:new Date().toISOString()})));
      router.push('/schedule');
    } catch (e) { alert(e instanceof Error ? e.message : 'Could not save your blueprint.'); }
    finally { setBusy(false); }
  }
  return <AppShell><Heading eyebrow="A PLAN THAT FITS YOU" title="Build your study blueprint" description="A few quick choices help StudyBuddy make a plan that feels realistic."/><div style={{maxWidth:840,display:'grid',gap:16}}>
    <Card><h3 style={{marginTop:0}}>Your enrolled courses</h3><p className="muted">Choose the subjects in your semester.</p><div style={{display:'flex',gap:9,flexWrap:'wrap'}}>{courses.map(([code,name])=><button key={code} onClick={()=>setSelected(selected.includes(code)?selected.filter(x=>x!==code):[...selected,code])} className="pill" style={{padding:12,background:selected.includes(code)?'color-mix(in srgb,var(--purple) 12%,var(--card))':'var(--soft)',color:selected.includes(code)?'var(--purple)':undefined,border:selected.includes(code)?'1px solid var(--purple)':'1px solid transparent'}}>{code} · {name}</button>)}</div></Card>
    <Card><h3 style={{marginTop:0}}>When do you focus best?</h3><div className="grid-auto">{[['morning','☀️','Morning','6 AM – 11 AM'],['afternoon','🌤️','Afternoon','11 AM – 5 PM'],['night','🌙','Night','5 PM onwards']].map(([id,icon,name,time])=><button key={id} onClick={()=>setPeak(id)} className="card" style={{padding:16,textAlign:'left',borderColor:peak===id?'var(--purple)':'var(--line)',color:'var(--ink)'}}><span style={{fontSize:22}}>{icon}</span><strong style={{display:'block',margin:'9px 0 4px'}}>{name}</strong><span className="muted">{time}</span></button>)}</div></Card>
    <Card><h3 style={{marginTop:0}}>Daily study capacity</h3><div style={{display:'flex',justifyContent:'space-between'}}><span className="muted">A sustainable target, outside class hours</span><strong>{hours} hours</strong></div><input type="range" min="2" max="8" step="0.5" value={hours} onChange={e=>setHours(+e.target.value)} style={{width:'100%',margin:'15px 0',accentColor:'var(--purple)'}}/><div className="grid-auto"><label className="pill" style={{padding:13,justifyContent:'space-between'}}>50 / 10 Pomodoro <input type="checkbox" defaultChecked/></label><label className="pill" style={{padding:13,justifyContent:'space-between'}}>Protect Saturday nights <input type="checkbox" defaultChecked/></label></div></Card>
    <button className="btn" onClick={save} disabled={busy} style={{justifySelf:'start',padding:'13px 20px'}}>{busy?'Saving…':'Generate my dynamic schedule →'}</button>
  </div></AppShell>;
}
