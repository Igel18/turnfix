import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';
import { loadConfig } from '../utils/configurationUtils';
import { labelLayoutSchema } from './labelTemplates';
import { defaultLayout } from './labelDesigns';

const router = Router();
const preferenceSchema = z.object({
  templateId: z.number().int().positive().max(2147483647).optional(),
  designId: z.number().int().positive().max(2147483647).optional(),
}).strict().refine(value => value.templateId !== undefined || value.designId !== undefined);

async function initializePreferences() {
  return prisma.$transaction(async tx => {
    const settings = await tx.tfx_etiketten_einstellungen.upsert({
      where: { int_id: 1 },
      create: { int_id: 1 },
      update: { int_id: 1 },
    });
    const templates = await tx.tfx_etiketten_vorlagen.findMany({ orderBy: { var_name: 'asc' } });
    let templateId = settings.int_standard_vorlagenid;
    if (!settings.bol_altwerte_uebernommen) {
      const { printing: p } = await loadConfig();
      const legacy = labelLayoutSchema.parse({
        rows: Number(p?.label_rows ?? 16), columns: Number(p?.label_columns ?? 4),
        width: Number(p?.label_width ?? 48.5), height: Number(p?.label_height ?? 16.9),
        marginTop: Number(p?.label_margin_top ?? 13), marginLeft: Number(p?.label_margin_left ?? 8),
        marginRight: Number(p?.label_margin_right ?? 8), marginBottom: Number(p?.label_margin_bottom ?? 13),
        gapX: 0, gapY: 0, offsetX: 0, offsetY: 0,
        showBorders: p?.label_show_borders === undefined ? true : Boolean(p.label_show_borders),
      });
      let existing = templates.find(item => {
        const parsed = labelLayoutSchema.safeParse(item.js_einstellungen);
        return parsed.success && JSON.stringify(parsed.data) === JSON.stringify(legacy);
      });
      if (!existing) {
        const names = new Set(templates.map(item => item.var_name));
        let name = 'Standardformat';
        for (let suffix = 2; names.has(name); suffix++) name = `Standardformat ${suffix}`;
        existing = await tx.tfx_etiketten_vorlagen.create({ data: { var_name: name, js_einstellungen: legacy } });
        templates.push(existing);
      }
      if (!templateId) templateId = templates[0].int_etiketten_vorlagenid;
    }
    if (!templates.some(item => item.int_etiketten_vorlagenid === templateId)) {
      templateId = templates[0]?.int_etiketten_vorlagenid ?? null;
    }
    let designs = await tx.tfx_etiketten_designs.findMany({ orderBy: { int_etiketten_designsid: 'asc' } });
    if (!designs.length) {
      const standard = await tx.tfx_etiketten_designs.upsert({
        where: { var_name: 'Standard' },
        create: { var_name: 'Standard', js_layout: defaultLayout },
        update: {},
      });
      designs = [standard];
    }
    const designId = designs.some(item => item.int_etiketten_designsid === settings.int_standard_designsid)
      ? settings.int_standard_designsid : designs[0].int_etiketten_designsid;
    const updated = await tx.tfx_etiketten_einstellungen.update({
      where: { int_id: 1 },
      data: { bol_altwerte_uebernommen: true, int_standard_vorlagenid: templateId, int_standard_designsid: designId },
    });
    return { templateId: updated.int_standard_vorlagenid, designId: updated.int_standard_designsid };
  });
}

router.get('/label-preferences', authenticateToken, async (_req, res) => {
  try {
    const preferences = await initializePreferences();
    res.set('Cache-Control', 'no-store');
    return res.json(preferences);
  } catch (error) {
    console.error('Failed to initialize label preferences:', error);
    if (error instanceof z.ZodError) return res.status(422).json({ error: 'Invalid legacy label settings' });
    return res.status(500).json({ error: 'Failed to initialize label preferences' });
  }
});

router.put('/label-preferences', authenticateToken, async (req, res) => {
  const parsed = preferenceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid label preferences' });
  try {
    const result = await prisma.$transaction(async tx => {
      const settings = await tx.tfx_etiketten_einstellungen.upsert({
        where: { int_id: 1 }, create: { int_id: 1 }, update: { int_id: 1 },
      });
      if (parsed.data.templateId !== undefined && !await tx.tfx_etiketten_vorlagen.findUnique({
        where: { int_etiketten_vorlagenid: parsed.data.templateId }, select: { int_etiketten_vorlagenid: true },
      })) return null;
      if (parsed.data.designId !== undefined && !await tx.tfx_etiketten_designs.findUnique({
        where: { int_etiketten_designsid: parsed.data.designId }, select: { int_etiketten_designsid: true },
      })) return null;
      const updated = await tx.tfx_etiketten_einstellungen.update({
        where: { int_id: 1 },
        data: {
          int_standard_vorlagenid: parsed.data.templateId ?? settings.int_standard_vorlagenid,
          int_standard_designsid: parsed.data.designId ?? settings.int_standard_designsid,
        },
      });
      return { templateId: updated.int_standard_vorlagenid, designId: updated.int_standard_designsid };
    });
    if (!result) return res.status(404).json({ error: 'Label profile or design not found' });
    return res.json(result);
  } catch (error) {
    console.error('Failed to save label preferences:', error);
    return res.status(500).json({ error: 'Failed to save label preferences' });
  }
});

export default router;
