/**
 * Creates the empty DTB P level structure: one program with P1-P9 per P apparatus.
 * Exercise texts of the DTB are copyrighted and are deliberately not shipped.
 */

import { PrismaClient } from '@prisma/client';
import prisma from '../lib/prisma';

export const standardProgramName = 'DTB P-Stufen';
const stages = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export async function importStandardExercises(customPrismaClient?: PrismaClient) {
  const db = customPrismaClient || prisma;
  const apparatus = await db.tfx_disziplinen.findMany({
    where: { tfx_sport: { var_name: 'Turnen DTB P' }, var_name: { contains: 'P1-P9' } },
    select: { int_disziplinenid: true },
    orderBy: { int_disziplinenid: 'asc' },
  });
  if (!apparatus.length) {
    throw new Error('No P apparatus found. Run the GymNet preset or the production disciplines step first (GymNet-Voreinstellungen).');
  }

  const program = await db.tfx_uebungsprogramme.upsert({
    where: { var_name: standardProgramName }, create: { var_name: standardProgramName }, update: {},
  });
  const levels = apparatus.flatMap(({ int_disziplinenid }) => stages.map(stage => ({
    int_uebungsprogrammid: program.int_uebungsprogrammid,
    int_disziplinenid,
    var_stufe: `P${stage}`,
    rel_maximalpunktzahl: 10 + stage,
  })));
  // Existing levels keep their maximum, texts and files.
  const { count } = await db.tfx_uebungen.createMany({ data: levels, skipDuplicates: true });

  return {
    success: true,
    stats: { apparatus: apparatus.length, createdExercises: count, skippedExercises: levels.length - count },
  };
}
