'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/brand-mark';

type Mode = 'login' | 'signup';
type Method = 'password' | 'code';

export function AuthForm({ mode }: { mode: Mode }) {
  const [method, setMethod] = useState<Method>('password');
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'error' | 'success' | 'info'>('info');
  const [loading, setLoading] = useState(false);
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const emailCodeEnabled = process.env.NEXT_PUBLIC_EMAIL_CODE_ENABLED === 'true';

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'verification_failed') showMessage('Sign-in could not be completed. Check the Supabase callback and Google provider settings, then try again.', 'error');
    if (params.get('setup') === 'supabase') showMessage('Connect Supabase authentication before signing in.', 'info');
  }, []);

  function showMessage(text: string, kind: 'error' | 'success' | 'info' = 'info') {
    setMessage(text);
    setMessageKind(kind);
  }

  function authErrorMessage(error: unknown, flow: 'email' | 'google' | 'password') {
    const raw = error instanceof Error ? error.message : '';
    const normalized = raw.toLowerCase();
    if (flow === 'google' && (normalized.includes('unsupported provider') || normalized.includes('provider is not enabled'))) return 'Google sign-in is not enabled in Supabase yet. Email and password sign-in is available below.';
    if (normalized.includes('email address not authorized')) return 'Supabase’s default sender only delivers to project team addresses. Configure custom SMTP to send codes to other inboxes.';
    if (normalized.includes('over_email_send_rate_limit') || normalized.includes('email rate limit')) return 'The email sending limit was reached. Wait before requesting another code, or configure custom SMTP.';
    if (normalized.includes('over_request_rate_limit') || normalized.includes('too many requests')) return 'Too many requests. Wait a minute and try again.';
    if (flow === 'password' && (normalized.includes('invalid login credentials') || normalized.includes('email not confirmed'))) return 'Those email and password details could not sign you in. Check them, or use the email code option if this account was created without a password.';
    return raw || (flow === 'google' ? 'Google sign-in could not be started.' : 'Sign-in could not be completed. Please try again.');
  }

  function destination() {
    const requestedPath = new URLSearchParams(window.location.search).get('next');
    return requestedPath?.startsWith('/') && !requestedPath.startsWith('//') && !requestedPath.startsWith('/\\') ? requestedPath : '/schedule';
  }

  async function sendCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setMessage('');
    const form = new FormData(event.currentTarget);
    const formEmail = String(form.get('email') ?? '').trim().toLowerCase();
    const name = String(form.get('name') ?? '').trim();
    setEmail(formEmail); setFullName(name);
    if (!configured) { showMessage('Add your Supabase URL and anon key to enable account sign-in.', 'info'); setLoading(false); return; }
    try {
      const { error } = await createClient().auth.signInWithOtp({ email: formEmail, options: { shouldCreateUser: mode === 'signup', data: mode === 'signup' ? { full_name: name } : undefined } });
      if (error) throw error;
      setStep('otp');
      showMessage(`Supabase accepted the code request for ${formEmail}, but that does not confirm delivery. Check inbox and spam. If no message arrives, use password sign-in or ask the project owner to configure SMTP.`, 'info');
    } catch (error) { showMessage(authErrorMessage(error, 'email'), 'error'); }
    finally { setLoading(false); }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setMessage('');
    try {
      const { error } = await createClient().auth.verifyOtp({ email, token: code.trim(), type: 'email' });
      if (error) throw error;
      showMessage('Email verified. Opening your StudyBuddy workspace…', 'success');
      window.location.assign(mode === 'signup' ? '/setup' : destination());
    } catch (error) {
      const text = error instanceof Error && error.message.toLowerCase().includes('expired') ? 'That code has expired. Request a new code and try again.' : 'That code is invalid or expired. Check it and try again, or request another.';
      showMessage(text, 'error');
    } finally { setLoading(false); }
  }

  async function passwordAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setMessage('');
    const form = new FormData(event.currentTarget);
    const formEmail = String(form.get('email') ?? '').trim().toLowerCase();
    const formPassword = String(form.get('password') ?? '');
    const name = String(form.get('name') ?? '').trim();
    setEmail(formEmail);
    if (!configured) { showMessage('Add your Supabase URL and anon key to enable account sign-in.', 'info'); setLoading(false); return; }
    try {
      const client = createClient();
      if (mode === 'signup') {
        const { data, error } = await client.auth.signUp({ email: formEmail, password: formPassword, options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/auth/callback?next=/setup` } });
        if (error) throw error;
        if (data.session) { window.location.assign('/setup'); return; }
        showMessage('Your account was created. Check your email to confirm it before signing in. If email confirmation is not configured, turn it off in Supabase Auth settings for immediate sign-up.', 'success');
      } else {
        const { error } = await client.auth.signInWithPassword({ email: formEmail, password: formPassword });
        if (error) throw error;
        window.location.assign(destination());
      }
    } catch (error) { showMessage(authErrorMessage(error, 'password'), 'error'); }
    finally { setLoading(false); }
  }

  async function resendCode() {
    if (!configured || loading) return;
    setLoading(true); setMessage('');
    try {
      const { error } = await createClient().auth.signInWithOtp({ email, options: { shouldCreateUser: mode === 'signup', data: mode === 'signup' ? { full_name: fullName } : undefined } });
      if (error) throw error;
      setCode(''); showMessage(`Supabase accepted a new code request for ${email}, but delivery is not confirmed. Check inbox and spam.`, 'info');
    } catch (error) { showMessage(authErrorMessage(error, 'email'), 'error'); }
    finally { setLoading(false); }
  }

  async function continueWithGoogle() {
    if (!configured) { showMessage('Connect Supabase and enable Google under Authentication → Sign In / Providers to use Google sign-in.', 'info'); return; }
    setLoading(true);
    try {
      const { error } = await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?next=/schedule` } });
      if (error) throw error;
    } catch (error) { showMessage(authErrorMessage(error, 'google'), 'error'); setLoading(false); }
  }

  const inputStyle = { display: 'grid', gap: 6 };
  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
    <div style={{ width: 'min(100%,430px)' }}>
      <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 9, justifyContent: 'center', fontSize: 21, fontWeight: 800, marginBottom: 22 }}><BrandMark size={38}/>StudyBuddy</Link>
      <div className="card" style={{ padding: 30 }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}><h1 style={{ fontSize: 25, margin: '0 0 8px' }}>{step === 'otp' ? 'Check your inbox' : mode === 'signup' ? 'Create your student account' : 'Welcome back'}</h1><p className="muted" style={{ margin: 0 }}>{step === 'otp' ? `Enter the 6-digit code sent to ${email}.` : mode === 'signup' ? 'A calmer semester starts here.' : 'Pick up where your study plan left off.'}</p></div>
        {step === 'otp' ? <form onSubmit={verifyCode} style={{ display: 'grid', gap: 15 }}>
          <label style={inputStyle}><span className="label">One-time code</span><input className="field" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="123456" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required/></label>
          <button className="btn" disabled={loading || code.length !== 6}>{loading ? 'Verifying…' : 'Verify code'}</button>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><button type="button" className="pill" onClick={resendCode} disabled={loading}>Resend code</button><button type="button" className="pill" onClick={() => { setStep('details'); setCode(''); setMessage(''); }}>Change email</button></div>
        </form> : <>
          {method === 'password' ? <form onSubmit={passwordAuth} style={{ display: 'grid', gap: 14 }}>
            {mode === 'signup' && <label style={inputStyle}><span className="label">Full name</span><input className="field" name="name" placeholder="Your name" autoComplete="name" required maxLength={120}/></label>}
            <label style={inputStyle}><span className="label">Email</span><input className="field" name="email" type="email" placeholder="you@example.com" autoComplete="email" required/></label>
            <label style={inputStyle}><span className="label">Password</span><input className="field" name="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} placeholder="At least 8 characters" required/></label>
            <button className="btn" disabled={loading}>{loading ? (mode === 'signup' ? 'Creating account…' : 'Signing in…') : (mode === 'signup' ? 'Create account' : 'Log in')}</button>
          </form> : <form onSubmit={sendCode} style={{ display: 'grid', gap: 14 }}>
            {mode === 'signup' && <label style={inputStyle}><span className="label">Full name</span><input className="field" name="name" placeholder="Your name" autoComplete="name" required/></label>}
            <label style={inputStyle}><span className="label">Email</span><input className="field" name="email" type="email" placeholder="you@example.com" autoComplete="email" required/></label>
            <button className="btn" disabled={loading}>{loading ? 'Sending code…' : 'Email me a sign-in code'}</button>
          </form>}
          <button className="btn btn-secondary" style={{ width: '100%', marginTop: 11 }} disabled={loading} onClick={continueWithGoogle}>Continue with Google</button>
          {emailCodeEnabled && <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 12 }}><button type="button" className="pill" onClick={() => { setMethod('password'); setMessage(''); }}>Use password</button><button type="button" className="pill" onClick={() => { setMethod('code'); setMessage(''); }}>Use email code</button></div>}
        </>}
        {message && <div role={messageKind === 'error' ? 'alert' : 'status'} aria-live="polite" style={{ padding: 12, borderRadius: 10, background: messageKind === 'error' ? 'var(--peach)' : messageKind === 'success' ? 'var(--mint)' : 'var(--soft)', color: 'var(--ink)', marginTop: 15, lineHeight: 1.5 }}>{message}</div>}
        {step === 'details' && <div className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 17 }}>{mode === 'signup' ? 'Already have an account?' : 'New to StudyBuddy?'} <Link href={mode === 'signup' ? '/login' : '/signup'} style={{ color: 'var(--purple)', fontWeight: 700 }}>{mode === 'signup' ? 'Log in' : 'Sign up'}</Link><p style={{ marginBottom: 0 }}>Secure sign-in keeps your courses and files tied to your account.</p><p style={{ marginBottom: 0 }}><Link href="/demo" style={{ color: 'var(--purple)', fontWeight: 700 }}>Preview the Yash Kumar demo workspace →</Link></p></div>}
        {!configured && <p role="status" className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 16 }}>Account sign-in is unavailable until this app is connected to Supabase.</p>}
      </div>
    </div>
  </main>;
}
