import { useEffect } from 'react';

import { useGetUserQuery } from '../services/linker.ts';
import { offlineQueue } from '../services/offline.ts';
import { useOfflineReplay } from '../services/offlineSync.ts';

const RETRY_INTERVAL_MS = 30_000;

export default function OfflineSync() {
  const replay = useOfflineReplay();
  const { data: user } = useGetUserQuery();
  // Replaying without a session would drop every waiting change with a 403.
  const loggedIn = Boolean(user?.username);

  useEffect(() => {
    if (!loggedIn) {
      return;
    }
    replay();
    // navigator.onLine is unreliable, so retry periodically as well.
    const interval = window.setInterval(replay, RETRY_INTERVAL_MS);
    window.addEventListener('online', replay);
    const unsubscribe = offlineQueue.subscribe(replay);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', replay);
      unsubscribe();
    };
  }, [loggedIn, replay]);

  return null;
}
