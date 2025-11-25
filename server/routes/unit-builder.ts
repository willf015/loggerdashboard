import { RequestHandler } from 'express';
import { query } from '../lib/db';

// Initialize unit builder tables
export const initializeUnitBuilderDB: RequestHandler = async (req, res) => {
  try {
    // Create tables if they don't exist
    await query(`
      CREATE TABLE IF NOT EXISTS unit_builder_categories (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) UNIQUE NOT NULL,
        description TEXT,
        required BOOLEAN DEFAULT false,
        order_index INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS unit_builder_kits (
        id SERIAL PRIMARY KEY,
        category_id INT NOT NULL REFERENCES unit_builder_categories(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        image_url VARCHAR(500),
        cost DECIMAL(10, 2),
        power_consumption DECIMAL(10, 2),
        mass DECIMAL(10, 2),
        dimensions VARCHAR(255),
        parameters JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(category_id, name)
      );
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS unit_builder_configurations (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255),
        name VARCHAR(255) NOT NULL DEFAULT 'Untitled Configuration',
        core_kit_id INT REFERENCES unit_builder_kits(id),
        power_kit_id INT REFERENCES unit_builder_kits(id),
        interface_kit_id INT REFERENCES unit_builder_kits(id),
        comm_kit_id INT REFERENCES unit_builder_kits(id),
        sensors_kit_id INT REFERENCES unit_builder_kits(id),
        mod_kit_id INT REFERENCES unit_builder_kits(id),
        total_cost DECIMAL(12, 2),
        total_power DECIMAL(10, 2),
        total_mass DECIMAL(10, 2),
        bom JSONB,
        specifications JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS unit_builder_compatibility_rules (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        rule_type VARCHAR(50),
        kit_id_1 INT REFERENCES unit_builder_kits(id),
        kit_id_2 INT REFERENCES unit_builder_kits(id),
        compatible BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Insert default categories
    const categories = [
      { name: 'Core Kit', required: true, order_index: 0 },
      { name: 'Power Kit', required: true, order_index: 1 },
      { name: 'Interface Kit', required: false, order_index: 2 },
      { name: 'Comm Kit', required: false, order_index: 3 },
      { name: 'Sensors', required: false, order_index: 4 },
      { name: 'Mod Kit', required: false, order_index: 5 },
    ];

    for (const cat of categories) {
      await query(
        `INSERT INTO unit_builder_categories (name, required, order_index)
         VALUES ($1, $2, $3)
         ON CONFLICT (name) DO NOTHING`,
        [cat.name, cat.required, cat.order_index]
      );
    }

    res.json({ success: true, message: 'Unit builder database initialized' });
  } catch (error) {
    console.error('Unit builder DB init error:', error);
    res.status(500).json({ error: 'Failed to initialize database' });
  }
};

// Get all categories
export const getCategories: RequestHandler = async (req, res) => {
  try {
    const result = await query(
      `SELECT * FROM unit_builder_categories ORDER BY order_index ASC`
    );
    res.json({ success: true, categories: result.rows });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
};

// Get kits by category
export const getKitsByCategory: RequestHandler = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const result = await query(
      `SELECT k.*, c.name as category_name
       FROM unit_builder_kits k
       JOIN unit_builder_categories c ON k.category_id = c.id
       WHERE k.category_id = $1
       ORDER BY k.name ASC`,
      [categoryId]
    );
    res.json({ success: true, kits: result.rows });
  } catch (error) {
    console.error('Get kits error:', error);
    res.status(500).json({ error: 'Failed to fetch kits' });
  }
};

// Get all kits
export const getAllKits: RequestHandler = async (req, res) => {
  try {
    const result = await query(
      `SELECT k.*, c.name as category_name, c.id as category_id
       FROM unit_builder_kits k
       JOIN unit_builder_categories c ON k.category_id = c.id
       ORDER BY c.order_index ASC, k.name ASC`
    );
    res.json({ success: true, kits: result.rows });
  } catch (error) {
    console.error('Get all kits error:', error);
    res.status(500).json({ error: 'Failed to fetch kits' });
  }
};

// Validate configuration based on rules
export const validateConfiguration: RequestHandler = async (req, res) => {
  try {
    const { coreKitId, powerKitId, interfaceKitId, commKitId, sensorsKitId, modKitId } = req.body;

    const errors: string[] = [];
    const warnings: string[] = [];

    // Check required selections
    if (!coreKitId) errors.push('Core Kit is required');
    if (!powerKitId) errors.push('Power Kit is required');

    // Check Interface Kit requirement for additional selections
    const hasAdditionalSelections = commKitId || sensorsKitId || modKitId;
    if (hasAdditionalSelections && !interfaceKitId) {
      errors.push('Interface Kit is required to select additional kits');
    }

    // TODO: Check compatibility rules from database

    res.json({
      success: errors.length === 0,
      errors,
      warnings,
      isValid: errors.length === 0
    });
  } catch (error) {
    console.error('Validate config error:', error);
    res.status(500).json({ error: 'Failed to validate configuration' });
  }
};

// Save configuration
export const saveConfiguration: RequestHandler = async (req, res) => {
  try {
    const {
      name,
      coreKitId,
      powerKitId,
      interfaceKitId,
      commKitId,
      sensorsKitId,
      modKitId,
      totalCost,
      totalPower,
      totalMass,
      bom,
      specifications
    } = req.body;

    const userId = req.user?.id || 'anonymous';

    // Validate first
    const validation = await (validateConfiguration as any)({ body: req.body }, { json: (data: any) => data });

    if (!validation.isValid) {
      return res.status(400).json(validation);
    }

    const result = await query(
      `INSERT INTO unit_builder_configurations
       (user_id, name, core_kit_id, power_kit_id, interface_kit_id, comm_kit_id, sensors_kit_id, mod_kit_id,
        total_cost, total_power, total_mass, bom, specifications)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        userId,
        name || 'Untitled Configuration',
        coreKitId || null,
        powerKitId || null,
        interfaceKitId || null,
        commKitId || null,
        sensorsKitId || null,
        modKitId || null,
        totalCost,
        totalPower,
        totalMass,
        JSON.stringify(bom),
        JSON.stringify(specifications)
      ]
    );

    res.json({ success: true, configuration: result.rows[0] });
  } catch (error) {
    console.error('Save config error:', error);
    res.status(500).json({ error: 'Failed to save configuration' });
  }
};

// Get user configurations
export const getConfigurations: RequestHandler = async (req, res) => {
  try {
    const userId = req.user?.id || 'anonymous';
    const result = await query(
      `SELECT * FROM unit_builder_configurations
       WHERE user_id = $1
       ORDER BY updated_at DESC`,
      [userId]
    );
    res.json({ success: true, configurations: result.rows });
  } catch (error) {
    console.error('Get configs error:', error);
    res.status(500).json({ error: 'Failed to fetch configurations' });
  }
};

// Get single configuration
export const getConfiguration: RequestHandler = async (req, res) => {
  try {
    const { configId } = req.params;
    const result = await query(
      `SELECT * FROM unit_builder_configurations WHERE id = $1`,
      [configId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Configuration not found' });
    }

    res.json({ success: true, configuration: result.rows[0] });
  } catch (error) {
    console.error('Get config error:', error);
    res.status(500).json({ error: 'Failed to fetch configuration' });
  }
};

// Delete configuration
export const deleteConfiguration: RequestHandler = async (req, res) => {
  try {
    const { configId } = req.params;
    const userId = req.user?.id || 'anonymous';

    const result = await query(
      `DELETE FROM unit_builder_configurations
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [configId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Configuration not found or unauthorized' });
    }

    res.json({ success: true, message: 'Configuration deleted' });
  } catch (error) {
    console.error('Delete config error:', error);
    res.status(500).json({ error: 'Failed to delete configuration' });
  }
};
