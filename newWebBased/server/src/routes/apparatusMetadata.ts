import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';
import { apparatusId, findApparatusTarget } from '../utils/apparatusTarget';

const router = Router();
const updateSchema = z.object({
  version: z.number().int().nonnegative(),
  statusId: z.number().int().positive().max(2147483647).nullable().optional(),
  exerciseLevel: z.string().max(100).nullable().optional(),
  notes: z.string().max(100000).nullable().optional(),
}).strict().refine(value =>
  value.statusId !== undefined || value.exerciseLevel !== undefined || value.notes !== undefined,
);

router.use(authenticateToken);

function responseData(
  row: {
    int_statusid: number | null;
    var_uebungsstufe: string | null;
    txt_uebungsaufzeichnung: string | null;
    int_version: number;
  } | null,
  showExerciseLevel: boolean,
) {
  return {
    statusId: row?.int_statusid ?? null,
    exerciseLevel: row?.var_uebungsstufe ?? null,
    notes: row?.txt_uebungsaufzeichnung ?? null,
    version: row?.int_version ?? 0,
    showExerciseLevel,
  };
}

router.get('/:evaluationId/:disciplineId', async (req, res) => {
  const evaluationId = apparatusId.safeParse(req.params.evaluationId);
  const disciplineId = apparatusId.safeParse(req.params.disciplineId);
  if (!evaluationId.success || !disciplineId.success) return res.status(400).json({ error: 'Invalid evaluation or discipline ID' });
  try {
    const target = await findApparatusTarget(evaluationId.data, disciplineId.data);
    if (!target) return res.status(404).json({ error: 'Participant or competition discipline not found' });
    const row = await prisma.tfx_wertungen_geraete.findUnique({
      where: { int_wertungenid_int_disziplinenid: { int_wertungenid: evaluationId.data, int_disziplinenid: disciplineId.data } },
    });
    return res.json(responseData(row, target.bol_uebungsstufe));
  } catch (error) {
    console.error('Failed to load apparatus metadata:', error);
    return res.status(500).json({ error: 'Failed to load apparatus metadata' });
  }
});

router.put('/:evaluationId/:disciplineId', async (req, res) => {
  const evaluationId = apparatusId.safeParse(req.params.evaluationId);
  const disciplineId = apparatusId.safeParse(req.params.disciplineId);
  const body = updateSchema.safeParse(req.body);
  if (!evaluationId.success || !disciplineId.success || !body.success) {
    return res.status(400).json({ error: 'Invalid apparatus metadata' });
  }
  const { version, statusId, exerciseLevel, notes } = body.data;
  try {
    const target = await findApparatusTarget(evaluationId.data, disciplineId.data);
    if (!target) return res.status(404).json({ error: 'Participant or competition discipline not found' });
    if (exerciseLevel !== undefined && !target.bol_uebungsstufe) {
      return res.status(409).json({ error: 'Exercise levels are disabled for this competition' });
    }
    if (statusId !== undefined && statusId !== null) {
      const status = await prisma.tfx_status.findUnique({ where: { int_statusid: statusId }, select: { int_statusid: true } });
      if (!status) return res.status(400).json({ error: 'Unknown status' });
    }
    const fields = {
      ...(statusId !== undefined ? { int_statusid: statusId } : {}),
      ...(exerciseLevel !== undefined ? { var_uebungsstufe: exerciseLevel } : {}),
      ...(notes !== undefined ? { txt_uebungsaufzeichnung: notes } : {}),
    };
    if (version === 0) {
      const row = await prisma.tfx_wertungen_geraete.create({
        data: { int_wertungenid: evaluationId.data, int_disziplinenid: disciplineId.data, ...fields },
      });
      return res.json(responseData(row, target.bol_uebungsstufe));
    }
    const row = await prisma.$transaction(async tx => {
      const result = await tx.tfx_wertungen_geraete.updateMany({
        where: { int_wertungenid: evaluationId.data, int_disziplinenid: disciplineId.data, int_version: version },
        data: { ...fields, int_version: { increment: 1 } },
      });
      if (!result.count) return null;
      return tx.tfx_wertungen_geraete.findUniqueOrThrow({
        where: { int_wertungenid_int_disziplinenid: { int_wertungenid: evaluationId.data, int_disziplinenid: disciplineId.data } },
      });
    });
    if (!row) return res.status(409).json({ error: 'Apparatus metadata was changed by another user' });
    return res.json(responseData(row, target.bol_uebungsstufe));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Apparatus metadata was changed by another user' });
    }
    console.error('Failed to update apparatus metadata:', error);
    return res.status(500).json({ error: 'Failed to update apparatus metadata' });
  }
});

export default router;
