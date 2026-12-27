import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import BrandMark from './BrandMark';

export default function Login() {
  const { signIn, lastEmail, lockedReason } = useAuth();
  const [email, setEmail] = useState(lastEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const emailTouchedRef = useRef(false);

  useEffect(() => {
    if (!emailTouchedRef.current && lastEmail && !email) {
      setEmail(lastEmail);
    }
  }, [lastEmail, email]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!isSupabaseConfigured) {
      setError('Add Supabase keys in Vercel to enable cloud sync.');
      return;
    }
    setSubmitting(true);
    try {
      const message = await signIn(email.trim(), password);
      if (message) {
        setError(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#070709] px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] overscroll-none">
      {/* Subtle radial ambient glow behind header */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[22%] left-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#38BDF8]/[0.05] blur-3xl"
      />

      <main className="relative z-10 mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-8">
        <div className="mb-8 text-center">
          <div className="inline-flex justify-center">
            <BrandMark className="text-[38px] leading-none" />
          </div>
          <p className="mt-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-400">
            Personal Vault · Encrypted Session
          </p>

          {lockedReason === 'inactivity' && (
            <div className="mt-4 flex justify-center">
              <span
                role="status"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0E0F12]/90 px-3 py-1 font-mono text-[11px] font-medium text-zinc-300"
              >
                <Lock className="h-3 w-3 text-zinc-400" strokeWidth={2} />
                <span>Session locked after inactivity</span>
              </span>
            </div>
          )}
        </div>

        <form
          method="post"
          action="#"
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[28px] border border-white/[0.07] bg-[#0E0F12]/90 p-6 shadow-2xl backdrop-blur-xl"
        >
          <div>
            <label htmlFor="email" className="micro mb-2 block text-zinc-400">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={email}
              onChange={(event) => {
                emailTouchedRef.current = true;
                setEmail(event.target.value);
              }}
              placeholder="name@domain.com"
              className="h-12 w-full rounded-xl border border-white/10 bg-[#070709] px-3.5 text-[16px] text-white [color-scheme:dark] outline-none placeholder:text-zinc-500 transition-colors focus:border-white/30"
            />
          </div>

          <div>
            <label htmlFor="password" className="micro mb-2 block text-zinc-400">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••••••"
                className="h-12 w-full rounded-xl border border-white/10 bg-[#070709] pr-11 pl-3.5 text-[16px] text-white [color-scheme:dark] outline-none placeholder:text-zinc-500 transition-colors focus:border-white/30"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.85} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.85} />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-[#070709] p-3 text-xs leading-relaxed text-obs-loss"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-obs-accent px-4 text-sm font-bold tracking-wide text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E0F12] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.25} />
                <span>Unlocking…</span>
              </>
            ) : (
              <span>Unlock Vault</span>
            )}
          </button>
        </form>
      </main>

      <footer className="relative z-10 py-2 text-center">
        <p className="font-mono text-[11px] text-zinc-600">
          Authorized access only · Heinz Capati
        </p>
      </footer>
    </div>
  );
}
