import type { RequestHandler } from "express";

export function getSettingsBaseUrl(): string {
  const explicit = process.env.EXTERNAL_SETTINGS_BASE_URL;
  if (explicit) {
    const clean = explicit.replace(/\/$/, '');
    if (clean.includes('10.10.0.31')) return 'http://10.10.0.10:3000/settings';
    return clean;
  }

  const raw = process.env.EXTERNAL_LOG_SERVER_URL || "http://127.0.0.1:3000/logs";
  // Normalize to .../settings regardless of whether raw ends with /logs, /health, /settings, or nothing
  try {
    const url = new URL(raw);
    const parts = url.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
    const last = parts[parts.length - 1] || '';
    if (last === 'logs' || last === 'health' || last === 'settings') {
      parts[parts.length - 1] = 'settings';
    } else {
      parts.push('settings');
    }
    url.pathname = '/' + parts.join('/');
    const out = url.toString().replace(/\/$/, '');
    return out.includes('10.10.0.31') ? 'http://10.10.0.10:3000/settings' : out;
  } catch {
    // Fallback to regex behavior
    return raw.replace(/\/?logs$/, '/settings').replace(/\/?health$/, '/settings');
  }
}

export const getAllExternalSettings: RequestHandler = async (_req, res) => {
  const base = getSettingsBaseUrl();
  // Try primary base first, then common local fallbacks used in development or edge networks
  const tryUrls = [base, 'http://localhost:3000/settings', 'http://127.0.0.1:3000/settings'];
  for (const url of tryUrls) {
    try {
      const resp = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
      if (!resp.ok) continue;
      const data = await resp.json();
      return res.json(data);
    } catch {
      // try next
    }
  }
  res.status(502).json({ error: 'Failed to fetch external settings', details: `Tried: ${tryUrls.join(', ')}` });
};

export const getUnitExternalSettings: RequestHandler = async (req, res) => {
  const base = getSettingsBaseUrl();
  const tryBases = [base, 'http://localhost:3000/settings', 'http://127.0.0.1:3000/settings'];
  for (const b of tryBases) {
    const url = `${b}/${encodeURIComponent(req.params.unitId)}`;
    try {
      const resp = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (resp.status === 404) return res.status(404).json({ error: "Not found" });
      if (!resp.ok) continue;
      const data = await resp.json();
      return res.json(data);
    } catch {}
  }
  res.status(502).json({ error: "Failed to fetch unit settings", details: `Tried bases: ${tryBases.join(', ')}` });
};

export const patchUnitExternalSettings: RequestHandler = async (req, res) => {
  const settingsBase = getSettingsBaseUrl();
  const url = `${settingsBase}/${encodeURIComponent(req.params.unitId)}`;
  try {
    console.log(`[external-settings] PATCH -> ${url}`, req.body);

    // Preflight: ensure /settings exists
    try {
      const baseResp = await fetch(getSettingsBaseUrl(), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
      if (baseResp.status === 404) {
        const t = await baseResp.text().catch(() => '');
        console.warn(`[external-settings] /settings base returned 404. Check Flask server. Body:`, t);
      }
    } catch (e) {
      console.warn(`[external-settings] Preflight to /settings failed:`, e instanceof Error ? e.message : String(e));
    }

    const resp = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(req.body ?? {}),
      signal: AbortSignal.timeout(12000)
    });

    const contentType = resp.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await resp.json().catch(() => ({})) : await resp.text();

    if (!resp.ok) {
      console.warn(`[external-settings] PATCH failed ${resp.status}: ${resp.statusText} -> ${url}`, payload);
      // Fallback: try initializing with PUT when PATCH fails on first write
      if (resp.status === 400 || resp.status === 404 || resp.status === 405) {
        try {
          console.log(`[external-settings] PUT fallback -> ${url}`);
          const resp2 = await fetch(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(req.body ?? {}),
            signal: AbortSignal.timeout(12000)
          });
          const ct2 = resp2.headers.get('content-type') || '';
          const payload2 = ct2.includes('application/json') ? await resp2.json().catch(() => ({})) : await resp2.text();
          if (resp2.ok) return res.json(payload2);

          console.warn(`[external-settings] PUT fallback failed ${resp2.status}: ${resp2.statusText}`, payload2);
          console.log(`[external-settings] POST fallback -> ${url}`);
          const resp3 = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(req.body ?? {}),
            signal: AbortSignal.timeout(12000)
          });
          const ct3 = resp3.headers.get('content-type') || '';
          const payload3 = ct3.includes('application/json') ? await resp3.json().catch(() => ({})) : await resp3.text();
          if (!resp3.ok) {
            console.warn(`[external-settings] POST fallback failed ${resp3.status}: ${resp3.statusText}`, payload3);
            return res.status(resp3.status).send(typeof payload3 === 'string' ? payload3 : { error: 'Upstream error (POST fallback)', details: payload3 });
          }
          return res.json(payload3);
        } catch (e) {
          console.error(`[external-settings] Fallback error -> ${url}`, e);
        }
      }
      return res.status(resp.status).send(typeof payload === 'string' ? payload : { error: 'Upstream error', details: payload });
    }

    res.json(payload);
  } catch (err) {
    console.error(`[external-settings] PATCH error -> ${url}`, err);
    // Network failure fallback hosts
    const fallbacks = ['http://localhost:3000/settings', 'http://127.0.0.1:3000/settings'];
    for (const fb of fallbacks) {
      try {
        const fbUrl = `${fb}/${encodeURIComponent(req.params.unitId)}`;
        console.log(`[external-settings] PATCH fallback trying -> ${fbUrl}`);
        let resp = await fetch(fbUrl, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(req.body ?? {}),
          signal: AbortSignal.timeout(10000)
        });
        if (!resp.ok) {
          // try PUT then POST
          resp = await fetch(fbUrl, { method: 'PUT', headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(req.body ?? {}), signal: AbortSignal.timeout(10000) });
          if (!resp.ok) {
            resp = await fetch(fbUrl, { method: 'POST', headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(req.body ?? {}), signal: AbortSignal.timeout(10000) });
          }
        }
        if (!resp.ok) continue;
        const payload = await resp.json().catch(() => ({}));
        return res.json(payload);
      } catch {}
    }
    res.status(502).json({ error: "Failed to update unit settings", details: err instanceof Error ? err.message : String(err), tried: fallbacks });
  }
};

export const putUnitExternalSettings: RequestHandler = async (req, res) => {
  const settingsBase = getSettingsBaseUrl();
  const url = `${settingsBase}/${encodeURIComponent(req.params.unitId)}`;
  try {
    console.log(`[external-settings] PUT -> ${url}`, req.body);
    const resp = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(req.body ?? {}),
      signal: AbortSignal.timeout(12000)
    });

    const contentType = resp.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await resp.json().catch(() => ({})) : await resp.text();

    if (!resp.ok) {
      console.warn(`[external-settings] PUT failed ${resp.status}: ${resp.statusText} -> ${url}`, payload);
      return res.status(resp.status).send(typeof payload === 'string' ? payload : { error: 'Upstream error', details: payload });
    }

    res.json(payload);
  } catch (err) {
    console.error(`[external-settings] PUT error -> ${url}`, err);
    // Network failure fallback hosts
    const fallbacks = ['http://localhost:3000/settings', 'http://127.0.0.1:3000/settings'];
    for (const fb of fallbacks) {
      try {
        const fbUrl = `${fb}/${encodeURIComponent(req.params.unitId)}`;
        console.log(`[external-settings] PUT fallback trying -> ${fbUrl}`);
        const resp = await fetch(fbUrl, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(req.body ?? {}),
          signal: AbortSignal.timeout(10000)
        });
        if (!resp.ok) continue;
        const payload = await resp.json().catch(() => ({}));
        return res.json(payload);
      } catch {}
    }
    res.status(502).json({ error: "Failed to replace unit settings", details: err instanceof Error ? err.message : String(err) });
  }
};

export const downloadExternalSettings: RequestHandler = async (_req, res) => {
  const url = getSettingsBaseUrl() + "/download";
  try {
    const resp = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
    const buf = Buffer.from(await resp.arrayBuffer());
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", 'attachment; filename="settings.json"');
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: "Failed to download external settings", details: err instanceof Error ? err.message : String(err) });
  }
};

export const checkExternalSettingsHealth: RequestHandler = async (_req, res) => {
  const base = getSettingsBaseUrl();
  const health = base.replace(/\/settings$/, '/health');
  try {
    const [baseResp, healthResp] = await Promise.all([
      fetch(base, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) }).catch(e => e),
      fetch(health, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) }).catch(e => e),
    ]);

    const baseOk = baseResp instanceof Response ? baseResp.ok || baseResp.status === 404 : false;
    const healthOk = healthResp instanceof Response ? healthResp.ok : false;

    res.json({
      base,
      health,
      base_status: baseResp instanceof Response ? baseResp.status : 'network-error',
      health_status: healthResp instanceof Response ? healthResp.status : 'network-error',
      note: 'base_status 404 can be normal if settings not yet created; health_status 200 indicates Flask reachable.'
    });
  } catch (err) {
    res.status(502).json({ error: 'Health check failed', details: err instanceof Error ? err.message : String(err), base, health });
  }
};
