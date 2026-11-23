import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';

import { forgetAccount } from '@/lib/accounts';
import { supabase } from '@/lib/supabase';
import { Sentry } from '@/lib/sentry';

interface AuthContextValue {
  session: Session | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const activeId = useRef<string | undefined>(undefined);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      const previous = activeId.current;
      activeId.current = next?.user.id;
      if (event === 'SIGNED_OUT' && previous) void forgetAccount(previous).catch(() => {});
      setSession(next);
      // Only the opaque user id goes to Sentry, never an email or name.
      Sentry.setUser(next ? { id: next.user.id } : null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo(() => ({ session, loading }), [session, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
