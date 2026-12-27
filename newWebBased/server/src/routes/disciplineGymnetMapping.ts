import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';

const router = Router();
const code = z.string().regex(/^[1-9]\d*$/).refine(value => Number.isSafeInteger(Number(value)));
const mappingSchema = z.object({
  wedDisIDs: z.array(code).max(100),
  wedDisNrs: z.array(code).max(100),
}).refine(data => new Set(data.wedDisIDs).size === data.wedDisIDs.length &&
  new Set(data.wedDisNrs).size === data.wedDisNrs.length, 'Duplicate codes');

router.get('/:id/gymnet-mapping', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: 'Invalid discipline ID' });
  try {
    const discipline = await prisma.tfx_disziplinen.findUnique({ where: { int_disziplinenid: id } });
    if (!discipline) return res.status(404).json({ error: 'Discipline not found' });
    const rows = await prisma.tfx_disziplinen_import_ids.findMany({
      where: { int_disziplinenid: id, var_quelle: 'gymnet', var_typ: { in: ['wedDisID', 'wedDisNr'] } },
      orderBy: { var_import_id: 'asc' },
    });
    return res.json({
      wedDisIDs: rows.filter(row => row.var_typ === 'wedDisID').map(row => row.var_import_id),
      wedDisNrs: rows.filter(row => row.var_typ === 'wedDisNr').map(row => row.var_import_id),
    });
  } catch (error) {
    console.error('Failed to load GymNet discipline mapping:', error);
    return res.status(500).json({ error: 'Failed to load GymNet discipline mapping' });
  }
});

router.put('/:id/gymnet-mapping', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: 'Invalid discipline ID' });
  const parsed = mappingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid or duplicate GymNet codes' });
  const rows = [
    ...parsed.data.wedDisIDs.map(value => ({ int_disziplinenid: id, var_quelle: 'gymnet', var_typ: 'wedDisID', var_import_id: value })),
    ...parsed.data.wedDisNrs.map(value => ({ int_disziplinenid: id, var_quelle: 'gymnet', var_typ: 'wedDisNr', var_import_id: value })),
  ];
  try {
    const discipline = await prisma.tfx_disziplinen.findUnique({ where: { int_disziplinenid: id } });
    if (!discipline) return res.status(404).json({ error: 'Discipline not found' });
    await prisma.$transaction(async tx => {
      await tx.tfx_disziplinen_import_ids.deleteMany({
        where: { int_disziplinenid: id, var_quelle: 'gymnet', var_typ: { in: ['wedDisID', 'wedDisNr'] } },
      });
      if (rows.length) await tx.tfx_disziplinen_import_ids.createMany({ data: rows });
    });
    return res.json(parsed.data);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'At least one GymNet code is already assigned to another discipline' });
    }
    console.error('Failed to save GymNet discipline mapping:', error);
    return res.status(500).json({ error: 'Failed to save GymNet discipline mapping' });
  }
});

export default router;
