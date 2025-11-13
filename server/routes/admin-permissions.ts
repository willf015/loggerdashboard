import { RequestHandler } from 'express';
import fs from 'fs';
import path from 'path';

const PERMISSIONS_FILE = path.join(process.cwd(), 'role-permissions.json');

interface RolePermissions {
  [role: string]: string[];
}

const DEFAULT_PERMISSIONS: RolePermissions = {
  admin: [
    'dashboard', 'map_view', 'system_config', 'logs', 'settings',
    'meshtastic', 'lora_mesh', 'network_diagnostics', 'auth_database'
  ],
  user: ['dashboard', 'map_view', 'logs'],
  operator: ['dashboard', 'map_view', 'meshtastic', 'lora_mesh'],
};

// Load permissions from file or use defaults
const loadPermissions = (): RolePermissions => {
  try {
    if (fs.existsSync(PERMISSIONS_FILE)) {
      const data = fs.readFileSync(PERMISSIONS_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading permissions file:', error);
  }
  return DEFAULT_PERMISSIONS;
};

// Save permissions to file
const savePermissions = (permissions: RolePermissions): void => {
  try {
    fs.writeFileSync(PERMISSIONS_FILE, JSON.stringify(permissions, null, 2));
  } catch (error) {
    console.error('Error saving permissions file:', error);
    throw error;
  }
};

// Check if user is admin
const isAdmin = (req: any): boolean => {
  const roles = req.user?.roles || [];
  return roles.includes('admin');
};

// GET all role permissions
export const getPermissions: RequestHandler = (req, res) => {
  try {
    // Only allow admins
    if (!isAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden: Admin access required' });
    }

    const permissions = loadPermissions();
    res.json(permissions);
  } catch (error) {
    console.error('Error getting permissions:', error);
    res.status(500).json({ error: 'Failed to load permissions' });
  }
};

// GET available features
export const getAvailableFeatures: RequestHandler = (req, res) => {
  try {
    const features = [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'map_view', label: 'Map View' },
      { id: 'system_config', label: 'System Configuration' },
      { id: 'logs', label: 'Logs' },
      { id: 'settings', label: 'Settings' },
      { id: 'meshtastic', label: 'Meshtastic Network' },
      { id: 'lora_mesh', label: 'LoRa Mesh' },
      { id: 'network_diagnostics', label: 'Network Diagnostics' },
      { id: 'auth_database', label: 'Auth Database' },
    ];
    res.json(features);
  } catch (error) {
    console.error('Error getting features:', error);
    res.status(500).json({ error: 'Failed to load features' });
  }
};

// UPDATE role permissions
export const updatePermissions: RequestHandler = (req, res) => {
  try {
    // Only allow admins
    if (!isAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden: Admin access required' });
    }

    const { permissions } = req.body;

    // Validate permissions format
    if (!permissions || typeof permissions !== 'object') {
      return res.status(400).json({ error: 'Invalid permissions format' });
    }

    // Save permissions
    savePermissions(permissions);

    res.json({ success: true, permissions });
  } catch (error) {
    console.error('Error updating permissions:', error);
    res.status(500).json({ error: 'Failed to update permissions' });
  }
};

// RESET to default permissions
export const resetPermissions: RequestHandler = (req, res) => {
  try {
    // Only allow admins
    if (!isAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden: Admin access required' });
    }

    savePermissions(DEFAULT_PERMISSIONS);
    res.json({ success: true, permissions: DEFAULT_PERMISSIONS });
  } catch (error) {
    console.error('Error resetting permissions:', error);
    res.status(500).json({ error: 'Failed to reset permissions' });
  }
};
