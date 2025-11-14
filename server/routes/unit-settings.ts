import { RequestHandler } from 'express';
import { query } from '../lib/db';

// In-memory fallback storage when database is unavailable
const memoryStore = new Map<string, any>();

// Initialize unit_settings table
export const initializeUnitSettingsTable = async () => {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS unit_settings (
        id SERIAL PRIMARY KEY,
        unit_id VARCHAR(255) NOT NULL UNIQUE,
        ip_address VARCHAR(255),
        port VARCHAR(5),
        description TEXT,
        gps_enabled BOOLEAN DEFAULT false,
        gps_latitude NUMERIC,
        gps_longitude NUMERIC,
        gps_description TEXT,
        nickname VARCHAR(255),
        geofence_enabled BOOLEAN DEFAULT false,
        geofence_center_latitude NUMERIC,
        geofence_center_longitude NUMERIC,
        geofence_radius_yards NUMERIC,
        geofence_description TEXT,
        unit_icon_data_url TEXT,
        unit_icon_file_name VARCHAR(255),
        last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Unit settings table initialized');
  } catch (error) {
    console.error('❌ Failed to initialize unit_settings table:', error);
  }
};

// Get all unit settings
export const getAllUnitSettings: RequestHandler = async (_req, res) => {
  try {
    const result = await query('SELECT * FROM unit_settings ORDER BY last_updated DESC');
    res.json({ settings: result.rows });
  } catch (error) {
    console.error('❌ Failed to get unit settings:', error);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
};

// Get settings for a specific unit
export const getUnitSettings: RequestHandler = async (req, res) => {
  try {
    const { unitId } = req.params;
    console.log(`GET unit settings for: ${unitId}`);

    try {
      const result = await query('SELECT * FROM unit_settings WHERE unit_id = $1', [unitId]);

      if (result.rows.length === 0) {
        console.log(`No settings found in DB for unit: ${unitId}`);
        // Return empty settings
        return res.status(200).json({
          unitId,
          ipAddress: null,
          port: null,
          description: null,
          gpsOverride: { enabled: false },
          geofence: { enabled: false },
          unitIcon: null,
          nickname: null,
          lastUpdated: new Date().toISOString(),
        });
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
        geofence: row.geofence_enabled ? {
          enabled: true,
          centerLatitude: parseFloat(row.geofence_center_latitude),
          centerLongitude: parseFloat(row.geofence_center_longitude),
          radiusYards: parseFloat(row.geofence_radius_yards),
          description: row.geofence_description,
        } : { enabled: false },
        unitIcon: row.unit_icon_data_url ? {
          iconDataUrl: row.unit_icon_data_url,
          fileName: row.unit_icon_file_name,
        } : null,
        lastUpdated: row.last_updated,
      };

      console.log(`Retrieved settings for ${unitId} from database`);
      return res.json(settings);
    } catch (dbError) {
      // Database unavailable - use in-memory fallback
      console.log(`Database unavailable, using memory store for ${unitId}`);
      const stored = memoryStore.get(unitId);

      if (!stored) {
        return res.status(200).json({
          unitId,
          ipAddress: null,
          port: null,
          description: null,
          gpsOverride: { enabled: false },
          geofence: { enabled: false },
          unitIcon: null,
          nickname: null,
          lastUpdated: new Date().toISOString(),
        });
      }

      return res.json(stored);
    }
  } catch (error) {
    console.error('Failed to get unit settings:', error);
    res.status(500).json({ error: 'Failed to fetch unit settings', details: error instanceof Error ? error.message : String(error) });
  }
};

// Update unit settings (PATCH - partial update)
export const patchUnitSettings: RequestHandler = async (req, res) => {
  try {
    const { unitId } = req.params;
    const {
      ipAddress,
      port,
      description,
      gpsOverride,
      nickname,
      geofence,
      unitIcon,
    } = req.body;

    console.log(`PATCH unit settings for unit ${unitId}`, JSON.stringify({ ipAddress, port, description, gpsOverride, nickname, geofence, unitIcon }));

    try {
      // Try database first
      const existing = await query('SELECT id FROM unit_settings WHERE unit_id = $1', [unitId]);

      if (existing.rows.length === 0) {
        // Create new settings record
        const result = await query(
          `INSERT INTO unit_settings (
            unit_id, ip_address, port, description,
            gps_enabled, gps_latitude, gps_longitude, gps_description,
            nickname, geofence_enabled, geofence_center_latitude, geofence_center_longitude,
            geofence_radius_yards, geofence_description, unit_icon_data_url, unit_icon_file_name,
            last_updated
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW())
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
            geofence?.enabled || false,
            geofence?.centerLatitude || null,
            geofence?.centerLongitude || null,
            geofence?.radiusYards || null,
            geofence?.description || null,
            unitIcon?.iconDataUrl || null,
            unitIcon?.fileName || null,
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
          geofence: row.geofence_enabled ? {
            enabled: true,
            centerLatitude: parseFloat(row.geofence_center_latitude),
            centerLongitude: parseFloat(row.geofence_center_longitude),
            radiusYards: parseFloat(row.geofence_radius_yards),
            description: row.geofence_description,
          } : { enabled: false },
          unitIcon: row.unit_icon_data_url ? {
            iconDataUrl: row.unit_icon_data_url,
            fileName: row.unit_icon_file_name,
          } : null,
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
          geofence_enabled = COALESCE($10, geofence_enabled),
          geofence_center_latitude = COALESCE($11, geofence_center_latitude),
          geofence_center_longitude = COALESCE($12, geofence_center_longitude),
          geofence_radius_yards = COALESCE($13, geofence_radius_yards),
          geofence_description = COALESCE($14, geofence_description),
          unit_icon_data_url = COALESCE($15, unit_icon_data_url),
          unit_icon_file_name = COALESCE($16, unit_icon_file_name),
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
          geofence?.enabled !== undefined ? geofence.enabled : null,
          geofence?.centerLatitude || null,
          geofence?.centerLongitude || null,
          geofence?.radiusYards || null,
          geofence?.description || null,
          unitIcon?.iconDataUrl || null,
          unitIcon?.fileName || null,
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
        geofence: row.geofence_enabled ? {
          enabled: true,
          centerLatitude: parseFloat(row.geofence_center_latitude),
          centerLongitude: parseFloat(row.geofence_center_longitude),
          radiusYards: parseFloat(row.geofence_radius_yards),
          description: row.geofence_description,
        } : { enabled: false },
        unitIcon: row.unit_icon_data_url ? {
          iconDataUrl: row.unit_icon_data_url,
          fileName: row.unit_icon_file_name,
        } : null,
        lastUpdated: row.last_updated,
      });
    } catch (dbError) {
      // Database unavailable - use in-memory fallback
      console.log(`Database unavailable for PATCH, using memory store for ${unitId}`);

      const existing = memoryStore.get(unitId) || {
        unitId,
        ipAddress: null,
        port: null,
        description: null,
        gpsOverride: { enabled: false },
        geofence: { enabled: false },
        unitIcon: null,
        nickname: null,
      };

      // Merge new data with existing
      const updated = {
        unitId,
        ipAddress: ipAddress !== undefined ? ipAddress : existing.ipAddress,
        port: port !== undefined ? port : existing.port,
        description: description !== undefined ? description : existing.description,
        gpsOverride: gpsOverride || existing.gpsOverride,
        geofence: geofence || existing.geofence,
        unitIcon: unitIcon !== undefined ? unitIcon : existing.unitIcon,
        nickname: nickname !== undefined ? nickname : existing.nickname,
        lastUpdated: new Date().toISOString(),
      };

      memoryStore.set(unitId, updated);
      return res.json(updated);
    }
  } catch (error) {
    console.error('Failed to PATCH unit settings:', error);
    res.status(500).json({ error: 'Failed to update settings', details: error instanceof Error ? error.message : String(error) });
  }
};

// Replace unit settings (PUT - full replacement)
export const putUnitSettings: RequestHandler = async (req, res) => {
  try {
    const { unitId } = req.params;
    const {
      ipAddress,
      port,
      description,
      gpsOverride,
      nickname,
      geofence,
      unitIcon,
    } = req.body;

    console.log(`PUT unit settings for unit ${unitId}`, req.body);

    try {
      const result = await query(
        `INSERT INTO unit_settings (
          unit_id, ip_address, port, description,
          gps_enabled, gps_latitude, gps_longitude, gps_description,
          nickname, geofence_enabled, geofence_center_latitude, geofence_center_longitude,
          geofence_radius_yards, geofence_description, unit_icon_data_url, unit_icon_file_name,
          last_updated
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW())
        ON CONFLICT (unit_id) DO UPDATE SET
          ip_address = $2,
          port = $3,
          description = $4,
          gps_enabled = $5,
          gps_latitude = $6,
          gps_longitude = $7,
          gps_description = $8,
          nickname = $9,
          geofence_enabled = $10,
          geofence_center_latitude = $11,
          geofence_center_longitude = $12,
          geofence_radius_yards = $13,
          geofence_description = $14,
          unit_icon_data_url = $15,
          unit_icon_file_name = $16,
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
          geofence?.enabled || false,
          geofence?.centerLatitude || null,
          geofence?.centerLongitude || null,
          geofence?.radiusYards || null,
          geofence?.description || null,
          unitIcon?.iconDataUrl || null,
          unitIcon?.fileName || null,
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
        geofence: row.geofence_enabled ? {
          enabled: true,
          centerLatitude: parseFloat(row.geofence_center_latitude),
          centerLongitude: parseFloat(row.geofence_center_longitude),
          radiusYards: parseFloat(row.geofence_radius_yards),
          description: row.geofence_description,
        } : { enabled: false },
        unitIcon: row.unit_icon_data_url ? {
          iconDataUrl: row.unit_icon_data_url,
          fileName: row.unit_icon_file_name,
        } : null,
        lastUpdated: row.last_updated,
      });
    } catch (dbError) {
      // Database unavailable - use in-memory fallback
      console.log(`Database unavailable for PUT, using memory store for ${unitId}`);

      const updated = {
        unitId,
        ipAddress: ipAddress || null,
        port: port || null,
        description: description || null,
        gpsOverride: gpsOverride || { enabled: false },
        geofence: geofence || { enabled: false },
        unitIcon: unitIcon || null,
        nickname: nickname || null,
        lastUpdated: new Date().toISOString(),
      };

      memoryStore.set(unitId, updated);
      return res.json(updated);
    }
  } catch (error) {
    console.error('Failed to PUT unit settings:', error);
    res.status(500).json({ error: 'Failed to save settings', details: error instanceof Error ? error.message : String(error) });
  }
};

// Delete unit settings
export const deleteUnitSettings: RequestHandler = async (req, res) => {
  try {
    const { unitId } = req.params;
    
    const result = await query(
      'DELETE FROM unit_settings WHERE unit_id = $1 RETURNING unit_id',
      [unitId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Unit settings not found' });
    }

    res.json({ success: true, unitId });
  } catch (error) {
    console.error('❌ Failed to delete unit settings:', error);
    res.status(500).json({ error: 'Failed to delete settings' });
  }
};
