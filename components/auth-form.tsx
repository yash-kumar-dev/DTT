'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandMark } from '@/components/brand-mark';
import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase/client';
import { createUserWithEmailAndPassword, GoogleAuthProvider, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut as firebaseSignOut, updateProfile, type User } from 'firebase/auth';

type Mode = 'login' | 'signup';

async function establishSession(user: User) {
  const idToken = await user.getIdToken(true);
  const response = await fetch('/api/auth/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }) });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Firebase sign-in succeeded but the secure app session could not be started.');
  }
}

function friendlyError(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  if (code.includes('auth/invalid-credential') || code.includes('auth/wrong-password') || code.includes('auth/user-not-found')) return 'Email or password is incorrect. Check your details or reset your password.';
  if (code.includes('auth/email-already-in-use')) return 'An account already uses this email. Log in instead.';
  if (code.includes('auth/weak-password')) return 'Choose a password with at least 8 characters.';
  if (code.includes('auth/popup-closed-by-user')) return 'Google sign-in was cancelled. You can try again.';
  if (code.includes('auth/unauthorized-domain')) return 'This domain is not authorized in Firebase Authentication settings.';
  if (code.includes('auth/operation-not-allowed')) return 'Enable this sign-in method in Firebase Console → Authentication → Sign-in method.';
  return error instanceof Error ? error.message : 'Sign-in could not be completed. Please try again.';
}

export function AuthForm({ mode }: { mode: Mode }) {
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'error' | 'success' | 'info'>('info');
  const [loading, setLoading] = useState(false);
  const configured = isFirebaseConfigured();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('setup') === 'firebase') showMessage('Firebase is not configured yet. Add your Firebase web app settings and server service account, then redeploy.', 'info');
    if (params.get('error') === 'verification_failed') showMessage('The sign-in could not be completed. Try again or reset your password.', 'error');
  }, []);

  function showMessage(text: string, kind: 'error' | 'success' | 'info' = 'info') { setMessage(text); setMessageKind(kind); }

  async function passwordAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setMessage('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') || '').trim().toLowerCase();
    const password = String(form.get('password') || '');
    const fullName = String(form.get('name') || '').trim();
    try {
      if (!configured) throw new Error('Firebase is not configured yet.');
      const auth = getFirebaseAuth();
      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        if (fullName) await updateProfile(credential.user, { displayName: fullName });
        await sendEmailVerification(credential.user);
        await firebaseSignOut(auth);
        showMessage('Account created. Check your email and verify the address, then log in to continue.', 'success');
      } else {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user);
          await firebaseSignOut(auth);
          showMessage('Verify your email before opening StudyBuddy. Firebase sent a verification link; check your inbox and spam folder.', 'info');
          return;
        }
        await establishSession(credential.user);
        const requested = new URLSearchParams(window.location.search).get('next');
        const next = requested?.startsWith('/') && !requested.startsWith('//') && !requested.startsWith('/\\') ? requested : '/schedule';
        window.location.assign(next);
      }
    } catch (error) { showMessage(friendlyError(error), 'error'); }
    finally { setLoading(false); }
  }

  async function googleSignIn() {
    setLoading(true); setMessage('');
    try {
      if (!configured) throw new Error('Firebase is not configured yet.');
      const credential = await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
      await establishSession(credential.user);
      window.location.assign('/schedule');
    } catch (error) { showMessage(friendlyError(error), 'error'); setLoading(false); }
  }

  async function resetPassword() {
    const email = (document.querySelector<HTMLInputElement>('input[name="email"]')?.value || '').trim().toLowerCase();
    if (!email) { showMessage('Enter your email above, then choose Forgot password.', 'info'); return; }
    setLoading(true); setMessage('');
    try {
      if (!configured) throw new Error('Firebase is not configured yet.');
      await sendPasswordResetEmail(getFirebaseAuth(), email);
      showMessage('If an account exists for that email, Firebase has sent a password reset message. Check your inbox and spam folder.', 'success');
    } catch (error) { showMessage(friendlyError(error), 'error'); }
    finally { setLoading(false); }
  }

  const labelStyle = { display: 'grid', gap: 6 };
  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
    <div style={{ width: 'min(100%,430px)' }}>
      <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 9, justifyContent: 'center', fontSize: 21, fontWeight: 800, marginBottom: 22 }}><BrandMark size={38}/>StudyBuddy</Link>
      <div className="card" style={{ padding: 30 }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}><h1 style={{ fontSize: 25, margin: '0 0 8px' }}>{mode === 'signup' ? 'Create your student account' : 'Welcome back'}</h1><p className="muted" style={{ margin: 0 }}>{mode === 'signup' ? 'A calmer semester starts here.' : 'Pick up where your study plan left off.'}</p></div>
        <form onSubmit={passwordAuth} style={{ display: 'grid', gap: 14 }}>
          {mode === 'signup' && <label style={labelStyle}><span className="label">Full name</span><input className="field" name="name" placeholder="Your name" autoComplete="name" required maxLength={120}/></label>}
          <label style={labelStyle}><span className="label">Email</span><input className="field" name="email" type="email" placeholder="you@example.com" autoComplete="email" required/></label>
          <label style={labelStyle}><span className="label">Password</span><input className="field" name="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} placeholder="At least 8 characters" required/></label>
          {mode === 'login' && <button type="button" onClick={resetPassword} disabled={loading} className="muted" style={{ justifySelf: 'end', border: 0, background: 'transparent', cursor: 'pointer' }}>Forgot password?</button>}
          <button className="btn" disabled={loading || !configured}>{loading ? (mode === 'signup' ? 'Creating account…' : 'Signing in…') : (mode === 'signup' ? 'Create account' : 'Log in')}</button>
        </form>
        <button className="btn btn-secondary" style={{ width: '100%', marginTop: 11 }} disabled={loading || !configured} onClick={googleSignIn}>Continue with Google</button>
        {message && <div role={messageKind === 'error' ? 'alert' : 'status'} aria-live="polite" style={{ padding: 12, borderRadius: 10, background: messageKind === 'error' ? 'var(--peach)' : messageKind === 'success' ? 'var(--mint)' : 'var(--soft)', color: 'var(--ink)', marginTop: 15, lineHeight: 1.5 }}>{message}</div>}
        {!configured && <p role="status" className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 14 }}>Firebase sign-in is waiting for project configuration. The demo preview is available below.</p>}
        <div className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 17 }}>{mode === 'signup' ? 'Already have an account?' : 'New to StudyBuddy?'} <Link href={mode === 'signup' ? '/login' : '/signup'} style={{ color: 'var(--purple)', fontWeight: 700 }}>{mode === 'signup' ? 'Log in' : 'Sign up'}</Link><p style={{ marginBottom: 0 }}>Google sign-in and email/password are secured by Firebase.</p><p style={{ marginBottom: 0 }}><Link href="/demo" style={{ color: 'var(--purple)', fontWeight: 700 }}>Preview the Yash Kumar demo workspace →</Link></p></div>
      </div>
    </div>
  </main>;
}
