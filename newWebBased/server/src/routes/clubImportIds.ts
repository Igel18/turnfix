import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';

const router = Router();
const schema = z.object({
  verID: z.string().trim().max(255),
  verDTBKennung: z.string().trim().max(255),
}).strict();
const types = ['verID', 'verDTBKennung'] as const;

router.get('/:id/import-ids', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: 'Invalid club ID' });
  try {
    const club = await prisma.tfx_vereine.findUnique({ where: { int_vereineid: id }, select: { int_vereineid: true } });
    if (!club) return res.status(404).json({ error: 'Club not found' });
    const ids = await prisma.tfx_vereine_import_ids.findMany({
      where: { int_vereineid: id, var_quelle: 'gymnet', var_typ: { in: [...types] } },
    });
    const values = {
      verID: ids.find(row => row.var_typ === 'verID')?.var_import_id ?? '',
      verDTBKennung: ids.find(row => row.var_typ === 'verDTBKennung')?.var_import_id ?? '',
    };
    const matches = await prisma.tfx_vereine_import_ids.findMany({
      where: {
        int_vereineid: { not: id },
        var_quelle: 'gymnet',
        OR: types.filter(type => values[type]).map(type => ({ var_typ: type, var_import_id: values[type] })),
      },
      include: { tfx_vereine: { select: { int_vereineid: true, var_name: true } } },
    });
    return res.json({
      ...values,
      conflicts: matches.map(row => ({
        type: row.var_typ,
        value: row.var_import_id,
        clubId: row.tfx_vereine.int_vereineid,
        clubName: row.tfx_vereine.var_name,
      })),
    });
  } catch (error) {
    console.error('Failed to load club import IDs:', error);
    return res.status(500).json({ error: 'Failed to load club import IDs' });
  }
});

router.put('/:id/import-ids', async (req, res) => {
  const id = Number(req.params.id);
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647 || !parsed.success) {
    return res.status(400).json({ error: 'Invalid club or import IDs' });
  }
  try {
    const club = await prisma.tfx_vereine.findUnique({ where: { int_vereineid: id }, select: { int_vereineid: true } });
    if (!club) return res.status(404).json({ error: 'Club not found' });
    await prisma.$transaction(async tx => {
      await tx.tfx_vereine_import_ids.deleteMany({
        where: { int_vereineid: id, var_quelle: 'gymnet', var_typ: { in: [...types] } },
      });
      const rows = types.filter(type => parsed.data[type]).map(type => ({
        int_vereineid: id, var_quelle: 'gymnet', var_typ: type, var_import_id: parsed.data[type],
      }));
      if (rows.length) await tx.tfx_vereine_import_ids.createMany({ data: rows });
    });
    return res.json(parsed.data);
  } catch (error) {
    console.error('Failed to save club import IDs:', error);
    return res.status(500).json({ error: 'Failed to save club import IDs' });
  }
});

export default router;
