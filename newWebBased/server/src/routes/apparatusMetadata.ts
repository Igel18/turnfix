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
  exerciseId: z.number().int().positive().max(2147483647).nullable().optional(),
  notes: z.string().max(100000).nullable().optional(),
}).strict().refine(value =>
  value.statusId !== undefined || value.exerciseLevel !== undefined || value.exerciseId !== undefined || value.notes !== undefined,
).refine(value => value.exerciseLevel === undefined || value.exerciseId === undefined);

router.use(authenticateToken);

async function responseData(
  db: Prisma.TransactionClient,
  row: Prisma.tfx_wertungen_geraeteGetPayload<object> | null,
  showExerciseLevel: boolean,
  competitionId: number,
  disciplineId: number,
) {
  const assignment = await db.tfx_wettkampf_uebungsprogramme.findUnique({
    where: { int_wettkaempfeid_int_disziplinenid: { int_wettkaempfeid: competitionId, int_disziplinenid: disciplineId } },
  });
  const include = { tfx_uebungen_bilder: { select: { int_uebungen_bilderid: true }, orderBy: { int_uebungen_bilderid: 'asc' as const } } };
  const options = assignment ? await db.tfx_uebungen.findMany({
    where: { int_uebungsprogrammid: assignment.int_uebungsprogrammid, int_disziplinenid: disciplineId },
    include, orderBy: { var_stufe: 'asc' },
  }) : [];
  const selected = row?.int_uebungenid ? await db.tfx_uebungen.findUnique({
    where: { int_uebungenid: row.int_uebungenid },
    include: { ...include, tfx_uebungsprogramme: { select: { var_name: true } } },
  }) : null;
  const format = (exercise: typeof options[number]) => ({
    id: exercise.int_uebungenid,
    level: exercise.var_stufe,
    maxScore: exercise.rel_maximalpunktzahl === null ? null : Number(exercise.rel_maximalpunktzahl),
    imageIds: exercise.tfx_uebungen_bilder.map(image => image.int_uebungen_bilderid),
  });
  return {
    statusId: row?.int_statusid ?? null,
    exerciseLevel: row?.var_uebungsstufe ?? null,
    exerciseId: row?.int_uebungenid ?? null,
    exerciseOptions: options.map(format),
    selectedExercise: selected ? {
      ...format(selected), programName: selected.tfx_uebungsprogramme.var_name,
      isCurrent: selected.int_uebungsprogrammid === assignment?.int_uebungsprogrammid && selected.int_disziplinenid === disciplineId,
    } : null,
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
    return res.json(await responseData(prisma, row, target.bol_uebungsstufe, target.competitionId, disciplineId.data));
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
  const { version, statusId, exerciseLevel, exerciseId, notes } = body.data;
  try {
    const target = await findApparatusTarget(evaluationId.data, disciplineId.data);
    if (!target) return res.status(404).json({ error: 'Participant or competition discipline not found' });
    if ((exerciseLevel !== undefined || exerciseId !== undefined) && !target.bol_uebungsstufe) {
      return res.status(409).json({ error: 'Exercise levels are disabled for this competition' });
    }
    if (statusId !== undefined && statusId !== null) {
      const status = await prisma.tfx_status.findUnique({ where: { int_statusid: statusId }, select: { int_statusid: true } });
      if (!status) return res.status(400).json({ error: 'Unknown status' });
    }
    const fields = {
      ...(statusId !== undefined ? { int_statusid: statusId } : {}),
      ...(exerciseLevel !== undefined ? { var_uebungsstufe: exerciseLevel, int_uebungenid: null } : {}),
      ...(exerciseId !== undefined ? { int_uebungenid: exerciseId, var_uebungsstufe: null } : {}),
      ...(notes !== undefined ? { txt_uebungsaufzeichnung: notes } : {}),
    };
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "int_wettkaempfeid" FROM "tfx_wettkaempfe" WHERE "int_wettkaempfeid" = ${target.competitionId} FOR UPDATE`;
      if (exerciseId !== undefined && exerciseId !== null) {
        await tx.$queryRaw`SELECT "int_uebungenid" FROM "tfx_uebungen" WHERE "int_uebungenid" = ${exerciseId} FOR UPDATE`;
        const assignment = await tx.tfx_wettkampf_uebungsprogramme.findUnique({
          where: { int_wettkaempfeid_int_disziplinenid: { int_wettkaempfeid: target.competitionId, int_disziplinenid: disciplineId.data } },
        });
        const exercise = await tx.tfx_uebungen.findFirst({
          where: { int_uebungenid: exerciseId, int_disziplinenid: disciplineId.data, int_uebungsprogrammid: assignment?.int_uebungsprogrammid ?? -1 },
          select: { int_uebungenid: true },
        });
        if (!exercise) return { invalid: true as const };
      }
      if (version === 0) {
        const row = await tx.tfx_wertungen_geraete.create({
          data: { int_wertungenid: evaluationId.data, int_disziplinenid: disciplineId.data, ...fields },
        });
        return { row };
      }
      const result = await tx.tfx_wertungen_geraete.updateMany({
        where: { int_wertungenid: evaluationId.data, int_disziplinenid: disciplineId.data, int_version: version },
        data: { ...fields, int_version: { increment: 1 } },
      });
      if (!result.count) return { row: null };
      const row = await tx.tfx_wertungen_geraete.findUniqueOrThrow({
        where: { int_wertungenid_int_disziplinenid: { int_wertungenid: evaluationId.data, int_disziplinenid: disciplineId.data } },
      });
      return { row };
    });
    if ('invalid' in result) return res.status(400).json({ error: 'Exercise does not belong to this competition and discipline' });
    if (!result.row) return res.status(409).json({ error: 'Apparatus metadata was changed by another user' });
    return res.json(await responseData(prisma, result.row, target.bol_uebungsstufe, target.competitionId, disciplineId.data));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Apparatus metadata was changed by another user' });
    }
    console.error('Failed to update apparatus metadata:', error);
    return res.status(500).json({ error: 'Failed to update apparatus metadata' });
  }
});

export default router;
