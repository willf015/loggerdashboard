import type { RequestHandler } from "express";

function getSettingsBaseUrl(): string {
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
    return url.toString().replace(/\/$/, '');
  } catch {
    // Fallback to regex behavior
    return raw.replace(/\/?logs$/, '/settings').replace(/\/?health$/, '/settings');
  }
}

export const getAllExternalSettings: RequestHandler = async (_req, res) => {
  const url = getSettingsBaseUrl();
  try {
    const resp = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
    const data = await resp.json();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: "Failed to fetch external settings", details: err instanceof Error ? err.message : String(err) });
  }
};

export const getUnitExternalSettings: RequestHandler = async (req, res) => {
  const settingsBase = getSettingsBaseUrl();
  const url = `${settingsBase}/${encodeURIComponent(req.params.unitId)}`;
  try {
    const resp = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (resp.status === 404) return res.status(404).json({ error: "Not found" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
    const data = await resp.json();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: "Failed to fetch unit settings", details: err instanceof Error ? err.message : String(err) });
  }
};

export const patchUnitExternalSettings: RequestHandler = async (req, res) => {
  const settingsBase = getSettingsBaseUrl();
  const url = `${settingsBase}/${encodeURIComponent(req.params.unitId)}`;
  try {
    console.log(`[external-settings] PATCH -> ${url}`, req.body);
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
      return res.status(resp.status).send(typeof payload === 'string' ? payload : { error: 'Upstream error', details: payload });
    }

    res.json(payload);
  } catch (err) {
    console.error(`[external-settings] PATCH error -> ${url}`, err);
    res.status(502).json({ error: "Failed to update unit settings", details: err instanceof Error ? err.message : String(err), url });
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
    res.status(502).json({ error: "Failed to replace unit settings", details: err instanceof Error ? err.message : String(err), url });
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
