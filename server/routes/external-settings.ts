import type { RequestHandler } from "express";

function getSettingsBaseUrl(): string {
  const base = process.env.EXTERNAL_LOG_SERVER_URL || "http://127.0.0.1:3000/logs";
  return base.replace(/\/?logs$/, "/settings");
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
    const resp = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(10000)
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
    const data = await resp.json();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: "Failed to update unit settings", details: err instanceof Error ? err.message : String(err) });
  }
};

export const putUnitExternalSettings: RequestHandler = async (req, res) => {
  const settingsBase = getSettingsBaseUrl();
  const url = `${settingsBase}/${encodeURIComponent(req.params.unitId)}`;
  try {
    const resp = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(10000)
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
    const data = await resp.json();
    res.json(data);
  } catch (err) {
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
