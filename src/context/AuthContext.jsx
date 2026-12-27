import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const PREVIEW_KEY = 'vlt-preview';
const LAST_ACTIVE_KEY = 'vlt_last_active';
const LAST_EMAIL_KEY = 'vlt_last_email';
const IDLE_TIMEOUT_MS = 7 * 60 * 1000; // 7 minutes
const IDLE_CHECK_INTERVAL_MS = 30 * 1000; // 30 seconds
const ACTIVITY_PERSIST_THROTTLE_MS = 5 * 1000;

const AuthContext = createContext(null);

function readInitialPreview() {
  if (isSupabaseConfigured) return false;
  try {
    return localStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

function clearPreviewFlag() {
  try {
    localStorage.removeItem(PREVIEW_KEY);
  } catch {
    // ignore storage failures
  }
}

function readLastEmail() {
  try {
    return localStorage.getItem(LAST_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastEmail(email) {
  const clean = String(email || '').trim();
  if (!clean) return;
  try {
    localStorage.setItem(LAST_EMAIL_KEY, clean);
  } catch {
    // ignore storage failures
  }
}

function readLastActive() {
  try {
    const raw = localStorage.getItem(LAST_ACTIVE_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function writeLastActive(ts) {
  try {
    localStorage.setItem(LAST_ACTIVE_KEY, String(ts));
  } catch {
    // ignore storage failures
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [previewMode, setPreviewMode] = useState(readInitialPreview);
  const [lastEmail, setLastEmail] = useState(readLastEmail);
  const [lockedReason, setLockedReason] = useState(null);

  const lastActiveRef = useRef(Date.now());
  const lastPersistRef = useRef(0);

  const touchActivity = useCallback((forcePersist = false) => {
    const now = Date.now();
    lastActiveRef.current = now;
    if (forcePersist || now - lastPersistRef.current >= ACTIVITY_PERSIST_THROTTLE_MS) {
      writeLastActive(now);
      lastPersistRef.current = now;
    }
  }, []);

  const lockForInactivity = useCallback(async () => {
    setLockedReason('inactivity');
    setPreviewMode(false);
    clearPreviewFlag();
    setSession(null);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const nextSession = data?.session ?? null;
      if (nextSession) {
        const email = nextSession.user?.email;
        if (email) {
          saveLastEmail(email);
          setLastEmail(email);
        }
        const savedTs = readLastActive();
        if (savedTs > 0 && Date.now() - savedTs >= IDLE_TIMEOUT_MS) {
          setLockedReason('inactivity');
          setPreviewMode(false);
          clearPreviewFlag();
          setSession(null);
          supabase.auth.signOut();
          setLoading(false);
          return;
        }
        touchActivity(true);
        setSession(nextSession);
        setPreviewMode(false);
        clearPreviewFlag();
      } else {
        setSession(null);
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      if (nextSession) {
        const email = nextSession.user?.email;
        if (email) {
          saveLastEmail(email);
          setLastEmail(email);
        }
        setLockedReason(null);
        touchActivity(true);
        setSession(nextSession);
        setPreviewMode(false);
        clearPreviewFlag();
      } else {
        setSession(null);
      }
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [touchActivity]);

  const isAuthed = Boolean(session) || previewMode;

  useEffect(() => {
    if (!isAuthed) return undefined;

    const checkIdle = () => {
      const last = Math.max(lastActiveRef.current, readLastActive());
      if (last > 0 && Date.now() - last >= IDLE_TIMEOUT_MS) {
        lockForInactivity();
      }
    };

    const onActivity = () => {
      touchActivity(false);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkIdle();
      }
    };

    const existing = readLastActive();
    if (existing > 0 && Date.now() - existing >= IDLE_TIMEOUT_MS) {
      lockForInactivity();
      return undefined;
    }
    touchActivity(true);

    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    for (const evt of events) {
      window.addEventListener(evt, onActivity, { passive: true, capture: true });
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', checkIdle);
    const intervalId = window.setInterval(checkIdle, IDLE_CHECK_INTERVAL_MS);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, onActivity, { capture: true });
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', checkIdle);
      window.clearInterval(intervalId);
    };
  }, [isAuthed, touchActivity, lockForInactivity]);

  const signIn = useCallback(
    async (email, password) => {
      if (!isSupabaseConfigured || !supabase) {
        return 'Add Supabase keys in Vercel to enable cloud sync.';
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error) {
        saveLastEmail(email);
        setLastEmail(String(email || '').trim());
        setLockedReason(null);
        touchActivity(true);
        setPreviewMode(false);
        clearPreviewFlag();
      }
      return error ? error.message : null;
    },
    [touchActivity]
  );

  const signUp = useCallback(
    async (email, password) => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          error: 'Add Supabase keys in Vercel to enable cloud sync.',
          message: null,
          signedIn: false,
        };
      }
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        return { error: error.message, message: null, signedIn: false };
      }
      if (data?.session) {
        saveLastEmail(email);
        setLastEmail(String(email || '').trim());
        setLockedReason(null);
        touchActivity(true);
        setPreviewMode(false);
        clearPreviewFlag();
        return { error: null, message: 'Cloud vault connected.', signedIn: true };
      }
      return {
        error: null,
        message: 'Check your email to confirm your account.',
        signedIn: false,
      };
    },
    [touchActivity]
  );

  const signOut = useCallback(async () => {
    setLockedReason(null);
    setPreviewMode(false);
    clearPreviewFlag();
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
  }, []);

  const enterPreview = useCallback(() => {
    if (isSupabaseConfigured) return;
    setLockedReason(null);
    touchActivity(true);
    setPreviewMode(true);
    try {
      localStorage.setItem(PREVIEW_KEY, '1');
    } catch {
      // ignore storage failures
    }
  }, [touchActivity]);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      previewMode,
      isAuthed,
      lastEmail,
      lockedReason,
      signIn,
      signUp,
      signOut,
      enterPreview,
    }),
    [session, loading, previewMode, isAuthed, lastEmail, lockedReason, signIn, signUp, signOut, enterPreview]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
