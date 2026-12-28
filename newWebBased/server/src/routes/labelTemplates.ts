import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';

const router = Router();
const spacing = z.number().finite().min(0).max(50);
export const labelLayoutSchema = z.object({
    rows: z.number().int().min(1).max(20),
    columns: z.number().int().min(1).max(10),
    width: z.number().finite().min(10).max(200),
    height: z.number().finite().min(10).max(100),
    marginTop: spacing,
    marginLeft: spacing,
    marginRight: spacing,
    marginBottom: spacing,
    gapX: spacing,
    gapY: spacing,
    offsetX: z.number().finite().min(-20).max(20),
    offsetY: z.number().finite().min(-20).max(20),
    showBorders: z.boolean(),
  }).strict().refine(c =>
    c.marginLeft + c.columns * c.width + (c.columns - 1) * c.gapX + c.marginRight <= 210.0001 &&
    c.marginTop + c.rows * c.height + (c.rows - 1) * c.gapY + c.marginBottom <= 297.0001 &&
    c.marginLeft + c.offsetX >= 0 && c.marginTop + c.offsetY >= 0 &&
    c.marginLeft + c.offsetX + c.columns * c.width + (c.columns - 1) * c.gapX <= 210.0001 &&
    c.marginTop + c.offsetY + c.rows * c.height + (c.rows - 1) * c.gapY <= 297.0001,
  'Label layout does not fit on A4');

const templateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  config: labelLayoutSchema,
}).strict();

const serialize = (row: { int_etiketten_vorlagenid: number; var_name: string; js_einstellungen: Prisma.JsonValue }) => ({
  id: row.int_etiketten_vorlagenid,
  name: row.var_name,
  config: row.js_einstellungen,
});

router.get('/label-templates', authenticateToken, async (_req, res) => {
  try {
    const rows = await prisma.tfx_etiketten_vorlagen.findMany({ orderBy: { var_name: 'asc' } });
    res.set('Cache-Control', 'no-store');
    return res.json(rows.map(serialize));
  } catch (error) {
    console.error('Failed to load label templates:', error);
    return res.status(500).json({ error: 'Failed to load label templates' });
  }
});

router.post('/label-templates', authenticateToken, async (req, res) => {
  const parsed = templateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid label template or A4 layout' });
  try {
    const row = await prisma.tfx_etiketten_vorlagen.create({
      data: { var_name: parsed.data.name, js_einstellungen: parsed.data.config },
    });
    return res.status(201).json(serialize(row));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Label template name already exists' });
    }
    console.error('Failed to create label template:', error);
    return res.status(500).json({ error: 'Failed to create label template' });
  }
});

router.put('/label-templates/:id', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = templateSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647 || !parsed.success) {
    return res.status(400).json({ error: 'Invalid label template or A4 layout' });
  }
  try {
    const result = await prisma.tfx_etiketten_vorlagen.updateMany({
      where: { int_etiketten_vorlagenid: id },
      data: { var_name: parsed.data.name, js_einstellungen: parsed.data.config },
    });
    if (!result.count) return res.status(404).json({ error: 'Label template not found' });
    return res.json({ id, ...parsed.data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Label template name already exists' });
    }
    console.error('Failed to update label template:', error);
    return res.status(500).json({ error: 'Failed to update label template' });
  }
});

router.delete('/label-templates/:id', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: 'Invalid template ID' });
  try {
    const result = await prisma.$transaction(async tx => {
      const settings = await tx.tfx_etiketten_einstellungen.upsert({
        where: { int_id: 1 }, create: { int_id: 1 }, update: { int_id: 1 },
      });
      const deleted = await tx.tfx_etiketten_vorlagen.deleteMany({ where: { int_etiketten_vorlagenid: id } });
      if (deleted.count && settings.int_standard_vorlagenid === id) {
        const replacement = await tx.tfx_etiketten_vorlagen.findFirst({ orderBy: { var_name: 'asc' } });
        await tx.tfx_etiketten_einstellungen.update({
          where: { int_id: 1 }, data: { int_standard_vorlagenid: replacement?.int_etiketten_vorlagenid ?? null },
        });
      }
      return deleted;
    });
    if (!result.count) return res.status(404).json({ error: 'Label template not found' });
    return res.json({ success: true });
  } catch (error) {
    console.error('Failed to delete label template:', error);
    return res.status(500).json({ error: 'Failed to delete label template' });
  }
});

export default router;
