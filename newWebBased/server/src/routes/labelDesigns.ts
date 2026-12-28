import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';

const router = Router();
const defaultFields = [
  { id: 'name', type: 'nameAndNumber', x: 0.04, y: 0.06, width: 0.92, height: 0.22, fontSize: 10, bold: true, align: 'left', text: '' },
  { id: 'club', type: 'club', x: 0.04, y: 0.28, width: 0.92, height: 0.22, fontSize: 8, bold: false, align: 'left', text: '' },
  { id: 'competition', type: 'competition', x: 0.04, y: 0.5, width: 0.92, height: 0.22, fontSize: 7, bold: false, align: 'left', text: '' },
  { id: 'squad', type: 'squad', x: 0.04, y: 0.72, width: 0.92, height: 0.22, fontSize: 7, bold: false, align: 'left', text: '' },
];
export const defaultLayout = { format: { width: 48.5, height: 16.9 }, mode: 'flow', fields: defaultFields };
const fieldSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(['nameAndNumber', 'name', 'startNumber', 'club', 'competition', 'squad', 'text']),
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  width: z.number().finite().min(0.01).max(1),
  height: z.number().finite().min(0.01).max(1),
  fontSize: z.number().finite().min(4).max(40),
  bold: z.boolean(),
  align: z.enum(['left', 'center', 'right']),
  text: z.string().max(200),
}).strict().refine(f => f.x + f.width <= 1.000001 && f.y + f.height <= 1.000001);
const layoutSchema = z.object({
  format: z.object({ width: z.number().finite().min(10).max(200), height: z.number().finite().min(10).max(100) }).strict(),
  mode: z.enum(['flow', 'free']),
  fields: z.array(fieldSchema).min(1).max(64),
}).strict().refine(layout => new Set(layout.fields.map(f => f.id)).size === layout.fields.length)
  .refine(layout => layout.mode !== 'flow' || JSON.stringify(layout.fields) === JSON.stringify(defaultFields));
const designSchema = z.object({
  name: z.string().trim().min(1).max(100),
  layout: layoutSchema,
}).strict();

const serialize = (row: { int_etiketten_designsid: number; var_name: string; js_layout: Prisma.JsonValue }) => ({
  id: row.int_etiketten_designsid, name: row.var_name, layout: row.js_layout,
});

router.get('/label-designs', authenticateToken, async (_req, res) => {
  try {
    let rows = await prisma.tfx_etiketten_designs.findMany({ orderBy: { int_etiketten_designsid: 'asc' } });
    if (!rows.length) {
      await prisma.tfx_etiketten_designs.upsert({
        where: { var_name: 'Standard' },
        create: { var_name: 'Standard', js_layout: defaultLayout },
        update: {},
      });
      rows = await prisma.tfx_etiketten_designs.findMany({ orderBy: { int_etiketten_designsid: 'asc' } });
    }
    if (rows.some(row => !designSchema.safeParse({ name: row.var_name, layout: row.js_layout }).success)) {
      throw new Error('Stored label design is invalid');
    }
    res.set('Cache-Control', 'no-store');
    return res.json(rows.map(serialize));
  } catch (error) {
    console.error('Failed to load label designs:', error);
    return res.status(500).json({ error: 'Failed to load label designs' });
  }
});

router.post('/label-designs', authenticateToken, async (req, res) => {
  const parsed = designSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid label design' });
  try {
    const row = await prisma.tfx_etiketten_designs.create({
      data: { var_name: parsed.data.name, js_layout: parsed.data.layout },
    });
    return res.status(201).json(serialize(row));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Label design name already exists' });
    }
    console.error('Failed to create label design:', error);
    return res.status(500).json({ error: 'Failed to create label design' });
  }
});

router.put('/label-designs/:id', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = designSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647 || !parsed.success) {
    return res.status(400).json({ error: 'Invalid label design' });
  }
  try {
    const result = await prisma.tfx_etiketten_designs.updateMany({
      where: { int_etiketten_designsid: id },
      data: { var_name: parsed.data.name, js_layout: parsed.data.layout },
    });
    if (!result.count) return res.status(404).json({ error: 'Label design not found' });
    return res.json({ id, ...parsed.data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Label design name already exists' });
    }
    console.error('Failed to update label design:', error);
    return res.status(500).json({ error: 'Failed to update label design' });
  }
});

router.delete('/label-designs/:id', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: 'Invalid design ID' });
  try {
    const result = await prisma.$transaction(async tx => {
      const settings = await tx.tfx_etiketten_einstellungen.upsert({
        where: { int_id: 1 }, create: { int_id: 1 }, update: { int_id: 1 },
      });
      const deleted = await tx.tfx_etiketten_designs.deleteMany({ where: { int_etiketten_designsid: id } });
      if (deleted.count && settings.int_standard_designsid === id) {
        const replacement = await tx.tfx_etiketten_designs.findFirst({ orderBy: { int_etiketten_designsid: 'asc' } });
        await tx.tfx_etiketten_einstellungen.update({
          where: { int_id: 1 }, data: { int_standard_designsid: replacement?.int_etiketten_designsid ?? null },
        });
      }
      return deleted;
    });
    if (!result.count) return res.status(404).json({ error: 'Label design not found' });
    return res.json({ success: true });
  } catch (error) {
    console.error('Failed to delete label design:', error);
    return res.status(500).json({ error: 'Failed to delete label design' });
  }
});

export default router;
