'use client';

import { FormEvent, useEffect, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from '@/lib/firebase/client';
import { updatePassword } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Card } from '@/components/ui';

type Profile = { full_name: string; college: string; branch: string; semester: number };

export function ProfileSettings() {
  const [profile,setProfile]=useState<Profile>({ full_name:'', college:'', branch:'', semester:1 });
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [newPassword,setNewPassword]=useState('');
  const [savingPassword,setSavingPassword]=useState(false);
  const [status,setStatus]=useState('');

  useEffect(()=>{let active=true;async function load(){
    try{if(!isFirebaseConfigured())throw new Error('Firebase is not configured.');const user=getFirebaseAuth().currentUser;if(!user)throw new Error('Sign in again to load your profile.');const snapshot=await getDoc(doc(getFirebaseDb(),'users',user.uid,'profile','main'));const data=snapshot.data();if(active)setProfile({full_name:data?.full_name||user.displayName||'',college:data?.college||'',branch:data?.branch||'',semester:data?.semester||1})}catch(error){if(active)setStatus(error instanceof Error?error.message:'Could not load your profile.')}finally{if(active)setLoading(false)}
  }void load();return()=>{active=false}},[]);

  async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();setSaving(true);setStatus('');try{
    const user=getFirebaseAuth().currentUser;if(!user)throw new Error('Your session expired. Sign in again.');await setDoc(doc(getFirebaseDb(),'users',user.uid,'profile','main'),{...profile,email:user.email||'',updated_at:new Date().toISOString()},{merge:true});setStatus('Your profile has been saved.');
  }catch(error){setStatus(error instanceof Error?error.message:'Could not save your profile.')}finally{setSaving(false)}}

  async function savePassword(event:FormEvent<HTMLFormElement>){event.preventDefault();setSavingPassword(true);setStatus('');try{const user=getFirebaseAuth().currentUser;if(!user)throw new Error('Sign in again to update your password.');await updatePassword(user,newPassword);setNewPassword('');setStatus('Password updated.')}catch(error){const code=error&&typeof error==='object'&&'code'in error?String(error.code):'';setStatus(code.includes('requires-recent-login')?'For account safety, sign out and sign in again before changing your password.':error instanceof Error?error.message:'Could not update your password.')}finally{setSavingPassword(false)}}

  function update(field:keyof Profile,value:string){setProfile(previous=>({...previous,[field]:field==='semester'?Number(value):value}))}
  return <div style={{display:'grid',gap:16}}><Card><h3 style={{marginTop:0}}>Student profile</h3><form onSubmit={save}><div className="grid-auto">{([['full_name','Full name'],['college','University'],['branch','Program']] as const).map(([key,label])=><label key={key}><span className="label">{label}</span><input className="field" value={profile[key]} onChange={event=>update(key,event.target.value)} required maxLength={120}/></label>)}<label><span className="label">Semester</span><select className="field" value={profile.semester} onChange={event=>update('semester',event.target.value)}>{Array.from({length:8},(_,index)=><option key={index+1} value={index+1}>{index+1}</option>)}</select></label></div><button className="btn" style={{marginTop:15}} disabled={loading||saving}>{loading?'Loading profile…':saving?'Saving…':'Save profile'}</button></form></Card><Card><h3 style={{marginTop:0}}>Set or change your password</h3><p className="muted">If you signed in with an email code, set a password here for faster sign-in next time.</p><form onSubmit={savePassword} style={{display:'flex',gap:10,flexWrap:'wrap'}}><input className="field" style={{flex:'1 1 240px'}} type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" value={newPassword} onChange={event=>setNewPassword(event.target.value)} required/><button className="btn" disabled={savingPassword||newPassword.length<8}>{savingPassword?'Saving…':'Update password'}</button></form>{status&&<p role="status" className="muted" style={{marginBottom:0}}>{status}</p>}</Card></div>;
}
