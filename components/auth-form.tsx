'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/brand-mark';

type Mode = 'login' | 'signup';

export function AuthForm({ mode }: { mode: Mode }) {
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'error' | 'success' | 'info'>('info');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'verification_failed') showMessage('Sign-in could not be completed. Check the Supabase callback URL and Google provider settings, then try again.', 'error');
    if (params.get('setup') === 'supabase') showMessage('Connect Supabase email authentication before signing in.', 'info');
  }, []);

  function showMessage(text: string, kind: 'error' | 'success' | 'info' = 'info') {
    setMessage(text);
    setMessageKind(kind);
  }

  function authErrorMessage(error: unknown, flow: 'email' | 'google') {
    const raw = error instanceof Error ? error.message : '';
    const normalized = raw.toLowerCase();
    if (flow === 'google' && (normalized.includes('unsupported provider') || normalized.includes('provider is not enabled'))) {
      return 'Google sign-in is not enabled in Supabase yet. Add a Google OAuth Client ID and Secret under Authentication → Providers → Google, then enable the provider.';
    }
    if (normalized.includes('email address not authorized')) {
      return 'Supabase’s default email sender only delivers to project team addresses. Configure custom SMTP in Supabase Auth settings to send codes to other email addresses.';
    }
    if (normalized.includes('over_email_send_rate_limit') || normalized.includes('email rate limit')) {
      return 'Supabase’s email sending limit was reached. Wait before requesting another code, or configure custom SMTP for your project.';
    }
    if (normalized.includes('over_request_rate_limit') || normalized.includes('too many requests')) {
      return 'Too many code requests. Wait a minute and try again.';
    }
    return raw || (flow === 'google' ? 'Google sign-in could not be started.' : 'Could not send a code. Please try again.');
  }

  async function sendCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    const form = new FormData(event.currentTarget);
    const formEmail = String(form.get('email') ?? '').trim().toLowerCase();
    const name = String(form.get('name') ?? '').trim();
    setEmail(formEmail);
    setFullName(name);
    if (!configured) {
      showMessage('Demo mode is ready. Add your Supabase URL and anon key to .env.local to enable email sign-in.', 'info');
      setLoading(false);
      return;
    }
    try {
      const { error } = await createClient().auth.signInWithOtp({
        email: formEmail,
        options: { shouldCreateUser: mode === 'signup', data: mode === 'signup' ? { full_name: name } : undefined },
      });
      if (error) throw error;
      setStep('otp');
      showMessage(`Supabase accepted the code request for ${formEmail}. If this email already has an account, check your inbox and spam folder. New students should use Sign up first.`, 'success');
    } catch (error) {
      showMessage(authErrorMessage(error, 'email'), 'error');
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    if (!configured) {
      setLoading(false);
      showMessage('Configure Supabase to verify email codes.', 'error');
      return;
    }
    try {
      const { error } = await createClient().auth.verifyOtp({ email, token: code.trim(), type: 'email' });
      if (error) {
        const text = error.message.toLowerCase().includes('expired')
          ? 'That code has expired. Request a new code and try again.'
          : 'That code is invalid or has expired. Check it and try again, or request a new one.';
        showMessage(text, 'error');
        return;
      }
      showMessage('Email verified. Opening your StudyBuddy workspace…', 'success');
      const requestedPath = new URLSearchParams(window.location.search).get('next');
      const safePath = requestedPath?.startsWith('/') && !requestedPath.startsWith('//') && !requestedPath.startsWith('/\\') ? requestedPath : '/schedule';
      router.replace(mode === 'signup' ? '/setup' : safePath);
      router.refresh();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Could not verify that code.', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (!configured || loading) return;
    setLoading(true);
    setMessage('');
    try {
      const { error } = await createClient().auth.signInWithOtp({ email, options: { shouldCreateUser: mode === 'signup', data: mode === 'signup' ? { full_name: fullName } : undefined } });
      if (error) throw error;
      setCode('');
      showMessage(`Supabase accepted a new code request for ${email}. Check inbox and spam. Older codes may no longer work.`, 'success');
    } catch (error) {
      showMessage(authErrorMessage(error, 'email'), 'error');
    } finally {
      setLoading(false);
    }
  }

  async function continueWithGoogle() {
    if (!configured) { showMessage('Configure Supabase and enable Google under Authentication → Providers to use Google sign-in.', 'info'); return; }
    setLoading(true);
    try {
      const { error } = await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?next=/schedule` } });
      if (error) throw error;
    } catch (error) {
      showMessage(authErrorMessage(error, 'google'), 'error');
      setLoading(false);
    }
  }

  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
    <div style={{ width: 'min(100%,430px)' }}>
      <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 9, justifyContent: 'center', fontSize: 21, fontWeight: 800, marginBottom: 22 }}><BrandMark size={38}/>StudyBuddy</Link>
      <div className="card" style={{ padding: 30 }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}><h1 style={{ fontSize: 25, margin: '0 0 8px' }}>{step === 'otp' ? 'Check your inbox' : mode === 'signup' ? 'Create your student account' : 'Welcome back'}</h1><p className="muted" style={{ margin: 0 }}>{step === 'otp' ? `Enter the 6-digit code sent to ${email}.` : mode === 'signup' ? 'A calmer semester starts here.' : 'Pick up where your study plan left off.'}</p></div>
        {step === 'details' ? <form onSubmit={sendCode} style={{ display: 'grid', gap: 15 }}>
          {mode === 'signup' && <label><span className="label">Full name</span><input className="field" name="name" placeholder="Your name" autoComplete="name" required/></label>}
          <label><span className="label">Email</span><input className="field" name="email" type="email" placeholder="you@example.com" autoComplete="email" required/></label>
          <button className="btn" disabled={loading}>{loading ? 'Sending code…' : 'Email me a sign-in code'}</button>
        </form> : <form onSubmit={verifyCode} style={{ display: 'grid', gap: 15 }}>
          <label><span className="label">One-time code</span><input className="field" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="123456" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required/></label>
          <button className="btn" disabled={loading || code.length !== 6}>{loading ? 'Verifying…' : 'Verify code'}</button>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><button type="button" className="pill" onClick={resendCode} disabled={loading}>Resend code</button><button type="button" className="pill" onClick={() => { setStep('details'); setCode(''); setMessage(''); }}>Change email</button></div>
        </form>}
        {step === 'details' && <button className="btn btn-secondary" style={{ width: '100%', marginTop: 11 }} disabled={loading} onClick={continueWithGoogle}>Continue with Google</button>}
        {message && <div role={messageKind === 'error' ? 'alert' : 'status'} aria-live="polite" style={{ padding: 12, borderRadius: 10, background: messageKind === 'error' ? 'var(--peach)' : messageKind === 'success' ? 'var(--mint)' : 'var(--soft)', color: 'var(--ink)', marginTop: 15, lineHeight: 1.5 }}>{message}</div>}
        {step === 'details' && <div className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 17 }}>{mode === 'signup' ? 'Already have an account?' : 'New to StudyBuddy?'} <Link href={mode === 'signup' ? '/login' : '/signup'} style={{ color: 'var(--purple)', fontWeight: 700 }}>{mode === 'signup' ? 'Log in' : 'Sign up'}</Link><p style={{ marginBottom: 0 }}>We’ll email you a one-time code. No password needed.</p></div>}
        {!configured && <p role="status" className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 16 }}>Email sign-in is unavailable until this app is connected to Supabase. Add the project URL and anon key to your environment to continue.</p>}
      </div>
    </div>
  </main>;
}
