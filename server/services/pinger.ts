import { getSettingsBaseUrl } from '../routes/external-settings';
import { performance } from 'node:perf_hooks';
import { exec as execCb } from 'node:child_process';
import os from 'node:os';
import net from 'node:net';
import { promisify } from 'node:util';

const exec = promisify(execCb);

export type PingStatus = {
  unitId: string;
  status: 'online' | 'offline' | 'unknown';
  lastChecked: string | null;
  latencyMs?: number | null;
  target?: { ip: string; port?: string } | null;
  error?: string | null;
};

const pingStatuses: Record<string, PingStatus> = {};
let intervalHandle: NodeJS.Timeout | null = null;

async function tcpProbe(host: string, port: number, timeoutMs = 3000): Promise<{ ok: boolean; latency: number } | null> {
  return new Promise((resolve) => {
    const start = performance.now();
    const socket = new net.Socket();
    let settled = false;

    const cleanup = () => {
      try { socket.destroy(); } catch {}
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      if (settled) return;
      settled = true;
      const latency = performance.now() - start;
      cleanup();
      resolve({ ok: true, latency });
    });
    socket.once('timeout', () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    });
    socket.once('error', () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    });

    try {
      socket.connect(port, host);
    } catch {
      cleanup();
      resolve(null);
    }
  });
}

async function pingICMP(host: string, timeoutMs = 3000): Promise<{ ok: boolean; latency: number } | null> {
  const platform = os.platform();
  const isWin = platform.startsWith('win');
  const cmd = isWin
    ? `ping -n 1 -w ${Math.max(1, Math.round(timeoutMs))} ${host}`
    : `ping -c 1 -W ${Math.max(1, Math.round(timeoutMs / 1000))} ${host}`;
  const start = performance.now();
  try {
    const { stdout } = await exec(cmd, { timeout: timeoutMs + 1000 });
    const output = stdout.toString();
    // Parse latency
    const m = output.match(/time[=<]([0-9.]+) ?ms/i);
    const latency = m ? parseFloat(m[1]) : performance.now() - start;
    return { ok: true, latency };
  } catch {
    return null;
  }
}

export async function runPingCheck(): Promise<Record<string, PingStatus>> {
  // Load unit settings from Flask
  const base = getSettingsBaseUrl();
  const candidates = [base, 'http://localhost:3000/settings', 'http://127.0.0.1:3000/settings'];
  let all: Record<string, any> | null = null;
  for (const url of candidates) {
    try {
      const resp = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (data && typeof data === 'object') {
        all = data;
        break;
      }
    } catch {/* try next */}
  }

  if (!all) return pingStatuses;

  const entries = Object.entries(all);
  await Promise.all(entries.map(async ([unitId, settings]) => {
    const s: any = settings as any;
    const ipCfg = s && s.ipConfig ? s.ipConfig as { ipAddress?: string; port?: string } : null;
    const ip = ipCfg?.ipAddress?.trim();
    const portStr = ipCfg?.port?.trim();

    if (!ip) {
      pingStatuses[unitId] = {
        unitId,
        status: 'unknown',
        lastChecked: new Date().toISOString(),
        target: null,
        latencyMs: null,
        error: null,
      };
      return;
    }

    let result: { ok: boolean; latency: number } | null = null;

    // Prefer TCP probe when port is provided
    if (portStr && !Number.isNaN(Number(portStr))) {
      result = await tcpProbe(ip, Number(portStr), 4000);
    }
    // Fallback to ICMP
    if (!result) {
      result = await pingICMP(ip, 3000);
    }

    pingStatuses[unitId] = {
      unitId,
      status: result && result.ok ? 'online' : 'offline',
      lastChecked: new Date().toISOString(),
      latencyMs: result ? Math.round(result.latency) : null,
      target: { ip, port: portStr },
      error: result ? null : 'unreachable',
    };
  }));

  return pingStatuses;
}

export function getPingStatuses(): Record<string, PingStatus> {
  return pingStatuses;
}

export function startPinger() {
  // Run once shortly after start
  setTimeout(() => {
    runPingCheck().catch(() => {});
  }, 2000);

  // Every 15 minutes
  if (intervalHandle) clearInterval(intervalHandle);
  intervalHandle = setInterval(() => {
    runPingCheck().catch(() => {});
  }, 15 * 60 * 1000);
}
