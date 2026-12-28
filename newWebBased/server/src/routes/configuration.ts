/**
 * Configuration routes for TurnFix.
 * 
 * Refactored for Separation of Concerns:
 * - configurationUtils.ts    → Utility functions (encrypt, loadConfig, saveConfig, etc.)
 * - configurationSeeding.ts  → Data seeding routes (gymnet-preset, production-*, sample-data, discipline-groups)
 * - configurationDatabase.ts → Database management routes (test-database, create-database, create-schema, init-database)
 * - configuration.ts         → This file: core config CRUD routes (GET /, save, reset, export, import)
 */

import express from 'express';
import { AppConfig, loadConfig, saveConfig, getDefaultConfig } from '../utils/configurationUtils';
import { getCurrentDatabaseName } from '../lib/prisma';
import { backupScheduler, readBackupSettings } from '../utils/backupRuntime';
import { validateBackupSettings } from '../utils/backup';

// Import sub-routers
import seedingRouter from './configurationSeeding';
import databaseRouter from './configurationDatabase';
import labelTemplatesRouter, { labelLayoutSchema } from './labelTemplates';
import labelDesignsRouter from './labelDesigns';
import labelPreferencesRouter from './labelPreferences';
import { authenticateToken } from '../middleware/authBypass';

const router = express.Router();

router.get('/backup/status', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(backupScheduler.status);
});

// Mount sub-routers (all routes are relative to /api/configuration)
router.use('/', seedingRouter);
router.use('/', databaseRouter);
router.use('/', labelTemplatesRouter);
router.use('/', labelDesignsRouter);
router.use('/', labelPreferencesRouter);

// GET /api/configuration/connected-database - Which database is Prisma actually connected to?
router.get('/connected-database', async (_req, res) => {
  try {
    const connectedDatabase = await getCurrentDatabaseName();
    const envDatabase = process.env.DATABASE_NAME || null;
    const envUrl = process.env.DATABASE_URL;
    // Extract DB name from URL: last path segment before query params
    const urlDatabase = envUrl?.match(/\/([^/?]+)\?/)?.[1] || null;

    res.json({
      connectedDatabase,
      configuredDatabase: envDatabase,
      urlDatabase,
      match: connectedDatabase === envDatabase || connectedDatabase === urlDatabase,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});


// GET /api/configuration - Load configuration
router.get('/', async (req, res) => {
  try {
    const config = await loadConfig();
    
    if (process.env.DEBUG === 'true') {
      console.log('Configuration loaded:', {
        sections: Object.keys(config),
        timestamp: new Date().toISOString()
      });
    }
    
    res.json(config);
  } catch (error: any) {
    console.error('Error loading configuration:', error);
    res.status(500).json({ 
      error: 'Failed to load configuration',
      details: process.env.DEBUG === 'true' ? error.message : undefined
    });
  }
});

const labelSettingKeys = [
  'label_rows', 'label_columns', 'label_width', 'label_height', 'label_margin_top',
  'label_margin_bottom', 'label_margin_left', 'label_margin_right', 'label_show_borders',
] as const;

router.put('/label-defaults', authenticateToken, async (req, res) => {
  const parsed = labelLayoutSchema.safeParse(req.body);
  if (!parsed.success || parsed.data.gapX !== 0 || parsed.data.gapY !== 0 ||
      parsed.data.offsetX !== 0 || parsed.data.offsetY !== 0) {
    return res.status(400).json({ error: 'Invalid legacy label layout' });
  }
  try {
    const config = await loadConfig();
    const c = parsed.data;
    config.printing = { ...config.printing,
      label_rows: c.rows, label_columns: c.columns, label_width: c.width, label_height: c.height,
      label_margin_top: c.marginTop, label_margin_bottom: c.marginBottom,
      label_margin_left: c.marginLeft, label_margin_right: c.marginRight, label_show_borders: c.showBorders,
    };
    await saveConfig(config, { reconfigureDatabase: false });
    return res.json({ success: true });
  } catch (error) {
    console.error('Failed to save label defaults:', error);
    return res.status(500).json({ error: 'Failed to save label defaults' });
  }
});

// POST /api/configuration/save - Save configuration
router.post('/save', async (req, res) => {
  try {
    const config: AppConfig = req.body;

    const backupError = validateBackupSettings(readBackupSettings(config));
    if (backupError) return res.status(400).json({ error: backupError });
    
    // Validate required fields
    if (!config.database || !config.database.db_host || !config.database.db_name) {
      return res.status(400).json({ 
        error: 'Missing required database configuration fields' 
      });
    }

    // Safety check: db_host must not be the same as db_name (common misconfiguration)
    // This can happen when the wizard updates db_name but the host accidentally gets overwritten
    if (config.database.db_host === config.database.db_name && config.database.db_host !== 'localhost') {
      console.warn(`⚠️ WARNING: db_host ("${config.database.db_host}") equals db_name — likely a misconfiguration. Resetting db_host to "localhost".`);
      config.database.db_host = 'localhost';
    }
    
    if (config.printing) {
      const current = await loadConfig();
      for (const key of labelSettingKeys) {
        if (config.printing[key] === undefined && current.printing?.[key] !== undefined) {
          Object.assign(config.printing, { [key]: current.printing[key] });
        }
      }
    }
    const result = await saveConfig(config);
    
    if (process.env.DEBUG === 'true') {
      console.log('Configuration saved successfully:', {
        sections: Object.keys(config),
        connectedDatabase: result.connectedDatabase,
        timestamp: new Date().toISOString()
      });
    }
    
    res.json({ 
      success: true, 
      message: 'Configuration saved successfully',
      connectedDatabase: result.connectedDatabase,
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    console.error('Error saving configuration:', error);
    res.status(500).json({ 
      error: 'Failed to save configuration',
      details: process.env.DEBUG === 'true' ? error.message : undefined
    });
  }
});

// GET /api/configuration/reset - Reset configuration to defaults
router.get('/reset', async (req, res) => {
  try {
    const defaultConfig = getDefaultConfig();
    await saveConfig(defaultConfig);
    
    if (process.env.DEBUG === 'true') {
      console.log('Configuration reset to defaults');
    }
    
    res.json({ 
      success: true, 
      message: 'Configuration reset to defaults',
      config: defaultConfig 
    });
  } catch (error: any) {
    console.error('Error resetting configuration:', error);
    res.status(500).json({ 
      error: 'Failed to reset configuration',
      details: process.env.DEBUG === 'true' ? error.message : undefined
    });
  }
});

// GET /api/configuration/export - Export configuration (excluding sensitive data)
router.get('/export', async (req, res) => {
  try {
    const config = await loadConfig();
    
    // Remove sensitive information for export
    const exportConfig = JSON.parse(JSON.stringify(config));
    if (exportConfig.database) {
      delete exportConfig.database.db_password;
    }
    
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="turnfix-config-export.json"');
    res.json(exportConfig);
  } catch (error: any) {
    console.error('Error exporting configuration:', error);
    res.status(500).json({ 
      error: 'Failed to export configuration',
      details: process.env.DEBUG === 'true' ? error.message : undefined
    });
  }
});

// POST /api/configuration/import - Import configuration
router.post('/import', async (req, res) => {
  try {
    const importedConfig: Partial<AppConfig> = req.body;
    
    // Validate imported configuration structure
    const requiredSections = ['database', 'application', 'localization'];
    for (const section of requiredSections) {
      if (!importedConfig[section as keyof AppConfig]) {
        return res.status(400).json({ 
          error: `Missing required configuration section: ${section}` 
        });
      }
    }
    
    // Merge with current configuration to preserve any missing sections
    const currentConfig = await loadConfig();
    const mergedConfig: AppConfig = { ...currentConfig, ...importedConfig } as AppConfig;
    
    await saveConfig(mergedConfig);
    
    if (process.env.DEBUG === 'true') {
      console.log('Configuration imported successfully:', {
        sections: Object.keys(importedConfig),
        timestamp: new Date().toISOString()
      });
    }
    
    res.json({ 
      success: true,
      message: 'Configuration imported successfully'
    });
  } catch (error: any) {
    console.error('Error importing configuration:', error);
    res.status(500).json({ 
      error: 'Failed to import configuration',
      details: process.env.DEBUG === 'true' ? error.message : undefined
    });
  }
});

export default router;


