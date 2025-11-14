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
  // Import and use the new database-backed unit-settings
  try {
    const { query } = await import('../lib/db');
    const result = await query('SELECT * FROM unit_settings ORDER BY last_updated DESC');

    const settings = result.rows.map((row: any) => ({
      unitId: row.unit_id,
      ipAddress: row.ip_address,
      port: row.port,
      description: row.description,
      gpsOverride: row.gps_enabled ? {
        enabled: true,
        latitude: parseFloat(row.gps_latitude),
        longitude: parseFloat(row.gps_longitude),
        description: row.gps_description,
      } : { enabled: false },
      nickname: row.nickname,
      lastUpdated: row.last_updated,
    }));

    res.json({ settings });
  } catch (error) {
    console.error('❌ Failed to fetch unit settings:', error);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
};

export const getUnitExternalSettings: RequestHandler = async (req, res) => {
  try {
    const { query } = await import('../lib/db');
    const { unitId } = req.params;
    const result = await query('SELECT * FROM unit_settings WHERE unit_id = $1', [unitId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Unit settings not found', unitId });
    }

    const row = result.rows[0];
    const settings = {
      unitId: row.unit_id,
      ipAddress: row.ip_address,
      port: row.port,
      description: row.description,
      gpsOverride: row.gps_enabled ? {
        enabled: true,
        latitude: parseFloat(row.gps_latitude),
        longitude: parseFloat(row.gps_longitude),
        description: row.gps_description,
      } : { enabled: false },
      nickname: row.nickname,
      lastUpdated: row.last_updated,
    };

    res.json(settings);
  } catch (error) {
    console.error('❌ Failed to get unit settings:', error);
    res.status(500).json({ error: 'Failed to fetch unit settings' });
  }
};

export const patchUnitExternalSettings: RequestHandler = async (req, res) => {
  try {
    const { query } = await import('../lib/db');
    const { unitId } = req.params;
    const {
      ipAddress,
      port,
      description,
      gpsOverride,
      nickname,
    } = req.body;

    console.log(`📝 Updating settings for unit ${unitId}`, req.body);

    // Check if unit settings exist
    const existing = await query('SELECT id FROM unit_settings WHERE unit_id = $1', [unitId]);

    if (existing.rows.length === 0) {
      // Create new settings record
      const result = await query(
        `INSERT INTO unit_settings (
          unit_id, ip_address, port, description,
          gps_enabled, gps_latitude, gps_longitude, gps_description,
          nickname, last_updated
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
        RETURNING *`,
        [
          unitId,
          ipAddress || null,
          port || null,
          description || null,
          gpsOverride?.enabled || false,
          gpsOverride?.latitude || null,
          gpsOverride?.longitude || null,
          gpsOverride?.description || null,
          nickname || null,
        ]
      );

      const row = result.rows[0];
      return res.json({
        unitId: row.unit_id,
        ipAddress: row.ip_address,
        port: row.port,
        description: row.description,
        gpsOverride: row.gps_enabled ? {
          enabled: true,
          latitude: parseFloat(row.gps_latitude),
          longitude: parseFloat(row.gps_longitude),
          description: row.gps_description,
        } : { enabled: false },
        nickname: row.nickname,
        lastUpdated: row.last_updated,
      });
    }

    // Update existing settings
    const result = await query(
      `UPDATE unit_settings SET
        ip_address = COALESCE($2, ip_address),
        port = COALESCE($3, port),
        description = COALESCE($4, description),
        gps_enabled = COALESCE($5, gps_enabled),
        gps_latitude = COALESCE($6, gps_latitude),
        gps_longitude = COALESCE($7, gps_longitude),
        gps_description = COALESCE($8, gps_description),
        nickname = COALESCE($9, nickname),
        last_updated = NOW()
      WHERE unit_id = $1
      RETURNING *`,
      [
        unitId,
        ipAddress || null,
        port || null,
        description || null,
        gpsOverride?.enabled !== undefined ? gpsOverride.enabled : null,
        gpsOverride?.latitude || null,
        gpsOverride?.longitude || null,
        gpsOverride?.description || null,
        nickname || null,
      ]
    );

    const row = result.rows[0];
    res.json({
      unitId: row.unit_id,
      ipAddress: row.ip_address,
      port: row.port,
      description: row.description,
      gpsOverride: row.gps_enabled ? {
        enabled: true,
        latitude: parseFloat(row.gps_latitude),
        longitude: parseFloat(row.gps_longitude),
        description: row.gps_description,
      } : { enabled: false },
      nickname: row.nickname,
      lastUpdated: row.last_updated,
    });
  } catch (error) {
    console.error('❌ Failed to update unit settings:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
};

export const putUnitExternalSettings: RequestHandler = async (req, res) => {
  try {
    const { query } = await import('../lib/db');
    const { unitId } = req.params;
    const {
      ipAddress,
      port,
      description,
      gpsOverride,
      nickname,
    } = req.body;

    console.log(`📝 Replacing settings for unit ${unitId}`, req.body);

    const result = await query(
      `INSERT INTO unit_settings (
        unit_id, ip_address, port, description,
        gps_enabled, gps_latitude, gps_longitude, gps_description,
        nickname, last_updated
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
      ON CONFLICT (unit_id) DO UPDATE SET
        ip_address = $2,
        port = $3,
        description = $4,
        gps_enabled = $5,
        gps_latitude = $6,
        gps_longitude = $7,
        gps_description = $8,
        nickname = $9,
        last_updated = NOW()
      RETURNING *`,
      [
        unitId,
        ipAddress || null,
        port || null,
        description || null,
        gpsOverride?.enabled || false,
        gpsOverride?.latitude || null,
        gpsOverride?.longitude || null,
        gpsOverride?.description || null,
        nickname || null,
      ]
    );

    const row = result.rows[0];
    res.json({
      unitId: row.unit_id,
      ipAddress: row.ip_address,
      port: row.port,
      description: row.description,
      gpsOverride: row.gps_enabled ? {
        enabled: true,
        latitude: parseFloat(row.gps_latitude),
        longitude: parseFloat(row.gps_longitude),
        description: row.gps_description,
      } : { enabled: false },
      nickname: row.nickname,
      lastUpdated: row.last_updated,
    });
  } catch (error) {
    console.error('❌ Failed to save unit settings:', error);
    res.status(500).json({ error: 'Failed to save settings' });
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
      note: 'base_status 404 can be normal if settings not yet created; health_status 200 indicates server reachable.'
    });
  } catch (err) {
    res.status(502).json({ error: 'Health check failed', details: err instanceof Error ? err.message : String(err), base, health });
  }
};
