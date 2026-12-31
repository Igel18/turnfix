import { z } from 'zod';
import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';

export const apparatusId = z.coerce.number().int().positive().max(2147483647);

export async function findApparatusTarget(evaluationId: number, disciplineId: number, db: Prisma.TransactionClient = prisma) {
  const evaluation = await db.tfx_wertungen.findUnique({
    where: { int_wertungenid: evaluationId },
    select: {
      int_teilnehmerid: true,
      int_wettkaempfeid: true,
      tfx_wettkaempfe: {
        select: {
          bol_uebungsstufe: true,
          tfx_wettkaempfe_x_disziplinen: {
            where: { int_disziplinenid: disciplineId },
            select: { int_wettkaempfe_x_disziplinenid: true },
            take: 1,
          },
        },
      },
    },
  });
  if (!evaluation?.int_teilnehmerid || !evaluation.tfx_wettkaempfe.tfx_wettkaempfe_x_disziplinen.length) {
    return null;
  }
  return { ...evaluation.tfx_wettkaempfe, competitionId: evaluation.int_wettkaempfeid };
}
