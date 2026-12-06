'use client';

import { FormEvent, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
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
    try{const client=createClient();const {data:{user},error:userError}=await client.auth.getUser();if(userError||!user)throw new Error('Sign in again to load your profile.');const {data,error}=await client.from('profiles').select('full_name,college,branch,semester').eq('id',user.id).maybeSingle();if(error)throw new Error('Could not load your profile. Check that the Supabase schema has been applied.');if(active)setProfile({full_name:data?.full_name||user.user_metadata.full_name||'',college:data?.college||'',branch:data?.branch||'',semester:data?.semester||1})}catch(error){if(active)setStatus(error instanceof Error?error.message:'Could not load your profile.')}finally{if(active)setLoading(false)}
  }void load();return()=>{active=false}},[]);

  async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();setSaving(true);setStatus('');try{
    const client=createClient();const {data:{user},error:userError}=await client.auth.getUser();if(userError||!user)throw new Error('Your session expired. Sign in again.');const {error}=await client.from('profiles').upsert({id:user.id,...profile},{onConflict:'id'});if(error)throw new Error('Could not save your profile. Please retry.');setStatus('Your profile has been saved.');
  }catch(error){setStatus(error instanceof Error?error.message:'Could not save your profile.')}finally{setSaving(false)}}

  async function savePassword(event:FormEvent<HTMLFormElement>){event.preventDefault();setSavingPassword(true);setStatus('');try{const {error}=await createClient().auth.updateUser({password:newPassword});if(error)throw error;setNewPassword('');setStatus('Password updated. You can now use email and password to sign in.')}catch(error){setStatus(error instanceof Error?error.message:'Could not update your password.')}finally{setSavingPassword(false)}}

  function update(field:keyof Profile,value:string){setProfile(previous=>({...previous,[field]:field==='semester'?Number(value):value}))}
  return <div style={{display:'grid',gap:16}}><Card><h3 style={{marginTop:0}}>Student profile</h3><form onSubmit={save}><div className="grid-auto">{([['full_name','Full name'],['college','University'],['branch','Program']] as const).map(([key,label])=><label key={key}><span className="label">{label}</span><input className="field" value={profile[key]} onChange={event=>update(key,event.target.value)} required maxLength={120}/></label>)}<label><span className="label">Semester</span><select className="field" value={profile.semester} onChange={event=>update('semester',event.target.value)}>{Array.from({length:8},(_,index)=><option key={index+1} value={index+1}>{index+1}</option>)}</select></label></div><button className="btn" style={{marginTop:15}} disabled={loading||saving}>{loading?'Loading profile…':saving?'Saving…':'Save profile'}</button></form></Card><Card><h3 style={{marginTop:0}}>Set or change your password</h3><p className="muted">If you signed in with an email code, set a password here for faster sign-in next time.</p><form onSubmit={savePassword} style={{display:'flex',gap:10,flexWrap:'wrap'}}><input className="field" style={{flex:'1 1 240px'}} type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" value={newPassword} onChange={event=>setNewPassword(event.target.value)} required/><button className="btn" disabled={savingPassword||newPassword.length<8}>{savingPassword?'Saving…':'Update password'}</button></form>{status&&<p role="status" className="muted" style={{marginBottom:0}}>{status}</p>}</Card></div>;
}
