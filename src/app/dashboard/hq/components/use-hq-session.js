'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { isHqUser } from '@/lib/branch-roles';
import { isSessionExpired, clearSessionStorage } from '@/lib/branch-client';

export function useHqSession() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (isSessionExpired()) {
      clearSessionStorage();
      window.location.replace('/?tab=hq');
      return;
    }

    const raw = localStorage.getItem('user');
    if (!raw) {
      router.replace('/?tab=hq');
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!isHqUser(parsed)) {
        router.replace('/dashboard');
        return;
      }
      setUser(parsed);
      setReady(true);
    } catch {
      router.replace('/?tab=hq');
    }

    const checkExpiry = () => {
      if (isSessionExpired()) {
        clearSessionStorage();
        window.location.replace('/?tab=hq');
      }
    };
    const interval = window.setInterval(checkExpiry, 60_000);
    window.addEventListener('focus', checkExpiry);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkExpiry);
    };
  }, [router]);

  return { user, ready };
}
