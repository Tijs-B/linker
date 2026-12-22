import { useEffect } from 'react';

// Phones pause the GPS of a page when the screen turns off.
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    async function request() {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (stopped) await sentinel.release();
        else lock = sentinel;
      } catch {
        // The browser can refuse, for example in battery saver mode.
        // The text on the page still asks the team to keep the screen on.
      }
    }

    // The browser releases the lock when the page is hidden.
    function onVisibilityChange() {
      void request();
    }

    void request();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void lock?.release();
    };
  }, [enabled]);
}
