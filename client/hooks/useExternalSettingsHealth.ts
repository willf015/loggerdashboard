import { useCallback, useEffect, useState } from 'react';
import { authenticatedGet } from '@/lib/api';

export type ExternalSettingsHealth = {
  base: string;
  health: string;
  base_status: number | string;
  health_status: number | string;
};

interface UseExternalSettingsHealthResult {
  isConnected: boolean;
  status: 'checking' | 'connected' | 'disconnected';
  details: ExternalSettingsHealth | null;
  refresh: () => void;
}

export function useExternalSettingsHealth(): UseExternalSettingsHealthResult {
  const [status, setStatus] = useState<'checking'|'connected'|'disconnected'>('checking');
  const [details, setDetails] = useState<ExternalSettingsHealth | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce(n => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStatus('checking');
      try {
        const resp = await authenticatedGet('/api/external-settings/health', { headers: { 'X-Silent': '1' }, cache: 'no-cache' });
        const data = await resp.json().catch(() => null);
        if (cancelled) return;
        if (data && typeof data === 'object') {
          const rawBase = (data as any).base as string | undefined;
          let base = rawBase || '';
          if (base.includes('10.10.0.31')) {
            base = 'http://10.10.0.10:3000/settings';
          }
          try {
            if (base) localStorage.setItem('settingsBaseFromHealth', base);
            const stale = localStorage.getItem('externalSettingsBaseUrl');
            if (stale && stale.includes('10.10.0.31')) localStorage.removeItem('externalSettingsBaseUrl');
          } catch {}
          setDetails({ ...(data as any), base } as ExternalSettingsHealth);
          const hs = Number((data as any).health_status);
          const bs = Number((data as any).base_status);
          let ok = hs === 200 || bs === 200 || bs === 404; // base 404 can be normal
          if (!ok && base && typeof window !== 'undefined') {
            try {
              const ctrl = new AbortController();
              const to = setTimeout(() => ctrl.abort(), 3000);
              const probe = await fetch(base, { headers: { 'Accept': 'application/json' }, signal: ctrl.signal, credentials: 'omit', mode: 'cors' });
              clearTimeout(to);
              ok = probe.ok || probe.status === 404;
            } catch {}
          }
          setStatus(ok ? 'connected' : 'disconnected');
        } else {
          setDetails(null);
          setStatus('disconnected');
        }
      } catch {
        if (cancelled) return;
        setDetails(null);
        setStatus('disconnected');
      }
    })();
    return () => { cancelled = true; };
  }, [nonce]);

  return { isConnected: status === 'connected', status, details, refresh };
}
