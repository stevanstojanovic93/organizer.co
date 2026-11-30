import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

const offline = new Set<string>();
let leaving = Promise.resolve();
const PresenceContext = createContext<ReadonlySet<string>>(offline);

export function PresenceProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [online, setOnline] = useState<ReadonlySet<string>>(offline);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let subscribed = false;
    let disposed = false;

    const publish = (state: typeof AppState.currentState) => {
      if (!channel || !subscribed || disposed) return;
      if (state === 'active') void channel.track({});
      else void channel.untrack();
    };

    // Realtime reuses channels by topic. Wait for the previous account to leave.
    void leaving.then(() => {
      if (disposed) return;
      const current = supabase.channel('profile-presence', {
        config: { private: true, presence: { key: userId } },
      });
      channel = current;
      current.on('presence', { event: 'sync' }, () => {
        if (disposed) return;
        const users = Object.keys(current.presenceState());
        setOnline((previous) => previous.size === users.length && users.every((id) => previous.has(id))
          ? previous : new Set(users));
      }).subscribe((status) => {
        if (disposed) return;
        subscribed = status === 'SUBSCRIBED';
        if (subscribed) publish(AppState.currentState);
        else setOnline(offline);
      });
    });

    const heartbeat = () => {
      if (!disposed && AppState.currentState === 'active') void supabase.rpc('touch_organization_presence');
    };
    heartbeat();
    const timer = setInterval(heartbeat, 30_000);

    const listener = AppState.addEventListener('change', (state) => { publish(state); heartbeat(); });
    return () => {
      disposed = true;
      listener?.remove();
      clearInterval(timer);
      if (channel) leaving = supabase.removeChannel(channel).then(() => undefined);
    };
  }, [userId]);

  return <PresenceContext.Provider value={online}>{children}</PresenceContext.Provider>;
}

export function useOnlineUsers() {
  return useContext(PresenceContext);
}

export function useIsOnline(userId: string) {
  return useOnlineUsers().has(userId);
}
