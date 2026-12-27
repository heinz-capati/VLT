import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, LogOut, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';

export default function CloudAuthModal({ open, onClose }) {
  const { user, signIn, signUp, signOut } = useAuth();
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const closeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setError('');
      setSuccess('');
      setPassword('');
    }
  }, [open]);

  if (!open) return null;

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setSuccess('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!isSupabaseConfigured) {
      setError('Add Supabase keys in Vercel to enable cloud sync.');
      return;
    }

    setSubmitting(true);
    try {
      const trimmedEmail = email.trim();
      if (mode === 'signin') {
        const message = await signIn(trimmedEmail, password);
        if (message) {
          setError(message);
        } else {
          setSuccess('Cloud vault connected.');
          setPassword('');
          if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = window.setTimeout(() => onClose(), 600);
        }
      } else {
        const result = await signUp(trimmedEmail, password);
        if (result?.error) {
          setError(result.error);
        } else {
          setSuccess(result?.message || 'Check your email to confirm your account.');
          setPassword('');
          if (result?.signedIn) {
            if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = window.setTimeout(() => onClose(), 600);
          }
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    setSubmitting(true);
    try {
      await signOut();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-auth-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[85dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border-t border-obs-line-strong bg-obs-surface md:rounded-2xl md:border">
        <div className="shrink-0 border-b border-obs-line px-4 pt-2 pb-3">
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1 w-9 rounded-full bg-obs-line-strong md:hidden"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="micro text-obs-muted">Cloud Sync</p>
              <h2
                id="cloud-auth-title"
                className="mt-0.5 truncate text-base font-semibold tracking-tight text-obs-ink"
              >
                Cloud Sign-In / Sign-Up
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-obs-line bg-obs-bg text-obs-muted outline-none transition-colors hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-5">
          {!isSupabaseConfigured && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-obs-line bg-obs-bg px-3.5 py-2.5 text-xs leading-relaxed text-obs-muted">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-obs-accent" strokeWidth={1.75} />
              <span>Add Supabase keys in Vercel to enable cloud sync</span>
            </div>
          )}

          {user?.email ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-obs-line bg-obs-bg p-4">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-emerald-400"
                  />
                  <span className="num text-[11px] font-semibold uppercase tracking-[0.1em] text-gain">
                    Cloud Synced
                  </span>
                </div>
                <p className="mt-2 truncate text-sm font-medium text-obs-ink">
                  Connected as {user.email}
                </p>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSignOut}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-obs-line-strong bg-obs-bg px-4 text-sm font-semibold text-obs-ink outline-none transition-colors hover:border-obs-accent focus-visible:ring-2 focus-visible:ring-obs-accent disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LogOut className="h-4 w-4 text-obs-muted" strokeWidth={1.75} />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-obs-line bg-obs-bg p-1">
                <button
                  type="button"
                  aria-pressed={mode === 'signin'}
                  onClick={() => switchMode('signin')}
                  className={`h-9 rounded-lg text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                    mode === 'signin'
                      ? 'bg-white text-[#070709]'
                      : 'text-obs-muted hover:text-obs-ink'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`h-9 rounded-lg text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                    mode === 'signup'
                      ? 'bg-white text-[#070709]'
                      : 'text-obs-muted hover:text-obs-ink'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="cloud-auth-email"
                    className="micro mb-1.5 block text-obs-muted"
                  >
                    Email
                  </label>
                  <input
                    id="cloud-auth-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@domain.com"
                    className="h-12 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cloud-auth-password"
                    className="micro mb-1.5 block text-obs-muted"
                  >
                    Password
                  </label>
                  <input
                    id="cloud-auth-password"
                    name="password"
                    type="password"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    minLength={mode === 'signup' ? 6 : undefined}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••••••"
                    className="h-12 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-obs-bg p-3 text-xs leading-relaxed text-obs-loss"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{error}</span>
                  </div>
                )}

                {success && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-obs-bg p-3 text-xs leading-relaxed text-gain"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{success}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-obs-accent px-4 text-sm font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                      <span>{mode === 'signin' ? 'Signing in…' : 'Creating account…'}</span>
                    </>
                  ) : (
                    <span>
                      {mode === 'signin' ? 'Sign In to Cloud Vault' : 'Create Cloud Account'}
                    </span>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
