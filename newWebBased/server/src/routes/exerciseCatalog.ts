import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import fs from 'fs/promises';
import multer from 'multer';
import path from 'path';
import prisma from '../lib/prisma';
import { getPrismaTarget } from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';
import { apparatusId } from '../utils/apparatusTarget';
import { attachmentDirectories, attachmentOriginalName, createAttachmentUpload, isAttachmentStorageName, lockAttachmentStorage, markAttachmentForCleanup, maxAttachmentSize, processAttachmentDeletion } from '../utils/apparatusAttachments';
import { exerciseFileType } from '../utils/exerciseFileType';
import { duplicateExercises, exerciseFiles } from '../utils/exerciseDuplicate';

const router = Router();
const programSchema = z.object({ name: z.string().trim().min(1).max(150) }).strict();
const exerciseSchema = z.object({
  disciplineId: z.number().int().positive().max(2147483647),
  level: z.string().trim().min(1).max(100),
  maxScore: z.number().finite().min(0).max(99999.999).refine(value => new Prisma.Decimal(value).decimalPlaces() <= 3).nullable(),
}).strict();
const assignmentSchema = z.object({ programId: z.number().int().positive().max(2147483647).nullable() }).strict();
const editExerciseSchema = exerciseSchema.omit({ disciplineId: true });
const duplicateExerciseSchema = z.object({
  programId: z.number().int().positive().max(2147483647),
  level: exerciseSchema.shape.level,
}).strict();

router.use(authenticateToken);

function handleError(res: import('express').Response, error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return res.status(409).json({ error: 'Program or exercise already exists' });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2003', 'P2014'].includes(error.code)) {
    return res.status(409).json({ error: 'Program or exercise is in use' });
  }
  console.error('Exercise catalog request failed:', error);
  return res.status(500).json({ error: 'Exercise catalog request failed' });
}

router.get('/programs', async (_req, res) => {
  try {
    const programs = await prisma.tfx_uebungsprogramme.findMany({ orderBy: { var_name: 'asc' } });
    return res.json(programs.map(program => ({ id: program.int_uebungsprogrammid, name: program.var_name, used: program.bol_verwendet })));
  } catch (error) { return handleError(res, error); }
});

router.post('/programs', async (req, res) => {
  const body = programSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: 'Invalid program' });
  try {
    const program = await prisma.tfx_uebungsprogramme.create({ data: { var_name: body.data.name } });
    return res.status(201).json({ id: program.int_uebungsprogrammid, name: program.var_name });
  } catch (error) { return handleError(res, error); }
});

router.put('/programs/:programId', async (req, res) => {
  const programId = apparatusId.safeParse(req.params.programId);
  const body = programSchema.safeParse(req.body);
  if (!programId.success || !body.success) return res.status(400).json({ error: 'Invalid program' });
  try {
    const outcome = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "int_uebungsprogrammid" FROM "tfx_uebungsprogramme" WHERE "int_uebungsprogrammid" = ${programId.data} FOR UPDATE`;
      const program = await tx.tfx_uebungsprogramme.findUnique({ where: { int_uebungsprogrammid: programId.data } });
      if (!program) return 'missing';
      if (program.bol_verwendet) return 'used';
      await tx.tfx_uebungsprogramme.update({ where: { int_uebungsprogrammid: programId.data }, data: { var_name: body.data.name } });
      return 'ok';
    });
    if (outcome === 'missing') return res.status(404).json({ error: 'Program not found' });
    if (outcome === 'used') return res.status(409).json({ error: 'Program has been used' });
    return res.sendStatus(204);
  } catch (error) { return handleError(res, error); }
});

router.delete('/programs/:programId', async (req, res) => {
  const programId = apparatusId.safeParse(req.params.programId);
  if (!programId.success) return res.status(400).json({ error: 'Invalid program ID' });
  try {
    const outcome = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "int_uebungsprogrammid" FROM "tfx_uebungsprogramme" WHERE "int_uebungsprogrammid" = ${programId.data} FOR UPDATE`;
      const program = await tx.tfx_uebungsprogramme.findUnique({ where: { int_uebungsprogrammid: programId.data } });
      if (!program) return 'missing';
      if (program.bol_verwendet || await tx.tfx_uebungen.findFirst({ where: { int_uebungsprogrammid: programId.data }, select: { int_uebungenid: true } })) return 'used';
      await tx.tfx_uebungsprogramme.delete({ where: { int_uebungsprogrammid: programId.data } });
      return 'ok';
    });
    if (outcome === 'missing') return res.status(404).json({ error: 'Program not found' });
    if (outcome === 'used') return res.status(409).json({ error: 'Program has been used or contains exercises' });
    return res.sendStatus(204);
  } catch (error) { return handleError(res, error); }
});

router.post('/programs/:programId/duplicate', async (req, res) => {
  const programId = apparatusId.safeParse(req.params.programId);
  const body = programSchema.safeParse(req.body);
  if (!programId.success || !body.success) return res.status(400).json({ error: 'Invalid program' });
  try {
    const program = await duplicateExercises(getPrismaTarget(), { int_uebungsprogrammid: programId.data }, async (tx, copy) => {
      const source = await tx.tfx_uebungsprogramme.findUnique({ where: { int_uebungsprogrammid: programId.data } });
      if (!source) return null;
      const created = await tx.tfx_uebungsprogramme.create({ data: { var_name: body.data.name } });
      const exercises = await tx.tfx_uebungen.findMany({
        where: { int_uebungsprogrammid: programId.data }, include: exerciseFiles, orderBy: { int_uebungenid: 'asc' },
      });
      for (const exercise of exercises) await copy(exercise, created.int_uebungsprogrammid, exercise.var_stufe);
      return { id: created.int_uebungsprogrammid, name: created.var_name };
    });
    return program ? res.status(201).json(program) : res.status(404).json({ error: 'Program not found' });
  } catch (error) { return handleError(res, error); }
});

router.post('/exercises/:exerciseId/duplicate', async (req, res) => {
  const exerciseId = apparatusId.safeParse(req.params.exerciseId);
  const body = duplicateExerciseSchema.safeParse(req.body);
  if (!exerciseId.success || !body.success) return res.status(400).json({ error: 'Invalid exercise' });
  try {
    const id = await duplicateExercises(getPrismaTarget(), { int_uebungenid: exerciseId.data }, async (tx, copy) => {
      const source = await tx.tfx_uebungen.findUnique({ where: { int_uebungenid: exerciseId.data }, include: exerciseFiles });
      const program = await tx.tfx_uebungsprogramme.findUnique({ where: { int_uebungsprogrammid: body.data.programId } });
      if (!source || !program) return null;
      return copy(source, body.data.programId, body.data.level);
    });
    return id === null ? res.status(404).json({ error: 'Exercise or program not found' }) : res.status(201).json({ id });
  } catch (error) { return handleError(res, error); }
});

router.get('/exercises', async (_req, res) => {
  try {
    const exercises = await prisma.tfx_uebungen.findMany({
      include: {
        tfx_uebungen_bilder: { select: { int_uebungen_bilderid: true, var_dateiname: true }, orderBy: { int_uebungen_bilderid: 'asc' } },
        tfx_uebungen_material_anlagen: { select: { int_uebungen_material_anlagenid: true } },
      },
      orderBy: [{ int_uebungsprogrammid: 'asc' }, { int_disziplinenid: 'asc' }, { var_stufe: 'asc' }],
    });
    return res.json(exercises.map(exercise => ({
      id: exercise.int_uebungenid, programId: exercise.int_uebungsprogrammid, disciplineId: exercise.int_disziplinenid,
      level: exercise.var_stufe, used: exercise.bol_verwendet,
      maxScore: exercise.rel_maximalpunktzahl === null ? null : Number(exercise.rel_maximalpunktzahl),
      images: exercise.tfx_uebungen_bilder.map(image => ({ id: image.int_uebungen_bilderid, name: image.var_dateiname })),
      hasTexts: [exercise.txt_hinweise, exercise.txt_fehlerkategorien, exercise.txt_uebungsbeschreibung]      .some(text => !!text?.trim())
              || (Array.isArray(exercise.json_elemente) && exercise.json_elemente.length > 0),
      attachmentCount: exercise.tfx_uebungen_material_anlagen.length,
    })));
  } catch (error) { return handleError(res, error); }
});

router.get('/programs/:programId/exercises', async (req, res) => {
  const programId = apparatusId.safeParse(req.params.programId);
  if (!programId.success) return res.status(400).json({ error: 'Invalid program ID' });
  try {
    const exercises = await prisma.tfx_uebungen.findMany({
      where: { int_uebungsprogrammid: programId.data },
      include: { tfx_uebungen_bilder: { select: { int_uebungen_bilderid: true, var_dateiname: true }, orderBy: { int_uebungen_bilderid: 'asc' } } },
      orderBy: [{ int_disziplinenid: 'asc' }, { var_stufe: 'asc' }],
    });
    return res.json(exercises.map(exercise => ({
      id: exercise.int_uebungenid, disciplineId: exercise.int_disziplinenid, level: exercise.var_stufe,
      used: exercise.bol_verwendet,
      maxScore: exercise.rel_maximalpunktzahl === null ? null : Number(exercise.rel_maximalpunktzahl),
      images: exercise.tfx_uebungen_bilder.map(image => ({ id: image.int_uebungen_bilderid, name: image.var_dateiname })),
    })));
  } catch (error) { return handleError(res, error); }
});

router.post('/programs/:programId/exercises', async (req, res) => {
  const programId = apparatusId.safeParse(req.params.programId);
  const body = exerciseSchema.safeParse(req.body);
  if (!programId.success || !body.success) return res.status(400).json({ error: 'Invalid exercise' });
  try {
    const [program, discipline] = await Promise.all([
      prisma.tfx_uebungsprogramme.findUnique({ where: { int_uebungsprogrammid: programId.data } }),
      prisma.tfx_disziplinen.findUnique({ where: { int_disziplinenid: body.data.disciplineId } }),
    ]);
    if (!program || !discipline) return res.status(404).json({ error: 'Program or discipline not found' });
    const exercise = await prisma.tfx_uebungen.create({
      data: { int_uebungsprogrammid: programId.data, int_disziplinenid: body.data.disciplineId, var_stufe: body.data.level, rel_maximalpunktzahl: body.data.maxScore },
    });
    return res.status(201).json({ id: exercise.int_uebungenid });
  } catch (error) { return handleError(res, error); }
});

router.put('/exercises/:exerciseId', async (req, res) => {
  const exerciseId = apparatusId.safeParse(req.params.exerciseId);
  const body = editExerciseSchema.safeParse(req.body);
  if (!exerciseId.success || !body.success) return res.status(400).json({ error: 'Invalid exercise' });
  try {
    const outcome = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "int_uebungenid" FROM "tfx_uebungen" WHERE "int_uebungenid" = ${exerciseId.data} FOR UPDATE`;
      const exercise = await tx.tfx_uebungen.findUnique({ where: { int_uebungenid: exerciseId.data } });
      if (!exercise) return 'missing';
      if (exercise.bol_verwendet) return 'used';
      await tx.tfx_uebungen.update({
        where: { int_uebungenid: exerciseId.data },
        data: { var_stufe: body.data.level, rel_maximalpunktzahl: body.data.maxScore },
      });
      return 'ok';
    });
    if (outcome === 'missing') return res.status(404).json({ error: 'Exercise not found' });
    if (outcome === 'used') return res.status(409).json({ error: 'Exercise has been used' });
    return res.sendStatus(204);
  } catch (error) { return handleError(res, error); }
});

router.delete('/exercises/:exerciseId', async (req, res) => {
  const exerciseId = apparatusId.safeParse(req.params.exerciseId);
  if (!exerciseId.success) return res.status(400).json({ error: 'Invalid exercise ID' });
  try {
    const context = getPrismaTarget();
    const outcome = await context.client.$transaction(async tx => {
      await lockAttachmentStorage(tx);
      await tx.$queryRaw`SELECT "int_uebungenid" FROM "tfx_uebungen" WHERE "int_uebungenid" = ${exerciseId.data} FOR UPDATE`;
      const exercise = await tx.tfx_uebungen.findUnique({ where: { int_uebungenid: exerciseId.data } });
      if (!exercise) return { status: 'missing' as const };
      if (exercise.bol_verwendet) return { status: 'used' as const };
      const images = await tx.tfx_uebungen_bilder.findMany({ where: { int_uebungenid: exerciseId.data }, select: { var_speichername: true } });
      const materials = await tx.tfx_uebungen_material_anlagen.findMany({ where: { int_uebungenid: exerciseId.data }, select: { var_speichername: true } });
      await tx.tfx_uebungen.delete({ where: { int_uebungenid: exerciseId.data } });
      return { status: 'ok' as const, images: [...images, ...materials] };
    }, { timeout: 60000 });
    if (outcome.status === 'missing') return res.status(404).json({ error: 'Exercise not found' });
    if (outcome.status === 'used') return res.status(409).json({ error: 'Exercise has been used' });
    let pending = false;
    for (const image of outcome.images) {
      try { await processAttachmentDeletion(image.var_speichername, context); }
      catch (error) { console.error('Exercise image removal queued for retry:', error); pending = true; }
    }
    return pending ? res.status(202).json({ pending: true }) : res.sendStatus(204);
  } catch (error) { return handleError(res, error); }
});

router.post('/exercises/:exerciseId/images', async (req, res) => {
  const exerciseId = apparatusId.safeParse(req.params.exerciseId);
  if (!exerciseId.success) return res.status(400).json({ error: 'Invalid exercise ID' });
  let context: ReturnType<typeof getPrismaTarget>;
  try {
    context = getPrismaTarget();
    if (!await context.client.tfx_uebungen.findUnique({ where: { int_uebungenid: exerciseId.data } })) {
      return res.status(404).json({ error: 'Exercise not found' });
    }
  } catch (error) { return handleError(res, error); }
  const timeout = setTimeout(() => req.destroy(new Error('Exercise image upload timed out')), 60 * 60 * 1000);
  timeout.unref();
  createAttachmentUpload(context).single('file')(req, res, async uploadError => {
    clearTimeout(timeout);
    if (uploadError) {
      console.error('Exercise image upload failed:', uploadError);
      return res.status(uploadError instanceof multer.MulterError ? (uploadError.code === 'LIMIT_FILE_SIZE' ? 413 : 400) : 500)
        .json({ error: 'Exercise image upload failed' });
    }
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'A file is required' });
    try {
      const type = await exerciseFileType(file.path);
      const name = attachmentOriginalName(file.originalname);
      if (!type || type === 'application/pdf' || !name || Array.from(name).length > 255 || file.size > maxAttachmentSize) {
        await markAttachmentForCleanup(file.filename, context);
        return res.status(file.size > maxAttachmentSize ? 413 : 400).json({ error: 'Invalid exercise image' });
      }
      const directories = attachmentDirectories(context.databaseUrl);
      await fs.mkdir(directories.files, { recursive: true });
      const image = await context.client.$transaction(async tx => {
        await lockAttachmentStorage(tx);
        if (!await tx.tfx_uebungen.findUnique({ where: { int_uebungenid: exerciseId.data } })) throw new Error('Exercise no longer exists');
        await fs.rename(file.path, path.join(directories.files, file.filename));
        const created = await tx.tfx_uebungen_bilder.create({
          data: { int_uebungenid: exerciseId.data, var_dateiname: name, var_speichername: file.filename, var_inhaltstyp: type, int_groesse: file.size },
        });
        await tx.tfx_wertungen_anlagen_loeschungen.delete({ where: { var_speichername: file.filename } });
        return created;
      }, { timeout: 60000 });
      return res.status(201).json({ id: image.int_uebungen_bilderid, name: image.var_dateiname });
    } catch (error) {
      console.error('Failed to store exercise image:', error);
      try { await markAttachmentForCleanup(file.filename, context); } catch (cleanupError) { console.error('Failed to queue image cleanup:', cleanupError); }
      return res.status(500).json({ error: 'Failed to store exercise image' });
    }
  });
});

router.get('/images/:imageId', async (req, res) => {
  const imageId = apparatusId.safeParse(req.params.imageId);
  if (!imageId.success) return res.status(400).json({ error: 'Invalid image ID' });
  try {
    const context = getPrismaTarget();
    const image = await context.client.tfx_uebungen_bilder.findUnique({ where: { int_uebungen_bilderid: imageId.data } });
    if (!image) return res.status(404).json({ error: 'Image not found' });
    if (!isAttachmentStorageName(image.var_speichername) || !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(image.var_inhaltstyp)) {
      throw new Error('Invalid stored image metadata');
    }
    res.set({ 'Content-Type': image.var_inhaltstyp, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    return res.sendFile(path.join(attachmentDirectories(context.databaseUrl).files, image.var_speichername), error => {
      if (error) {
        console.error('Failed to send exercise image:', error);
        if (!res.headersSent) res.status(500).json({ error: 'Failed to send exercise image' });
        else res.destroy(error);
      }
    });
  } catch (error) { return handleError(res, error); }
});

router.delete('/images/:imageId', async (req, res) => {
  const imageId = apparatusId.safeParse(req.params.imageId);
  if (!imageId.success) return res.status(400).json({ error: 'Invalid image ID' });
  try {
    const context = getPrismaTarget();
    const image = await context.client.tfx_uebungen_bilder.findUnique({ where: { int_uebungen_bilderid: imageId.data } });
    if (!image) return res.status(404).json({ error: 'Image not found' });
    const deleted = await context.client.tfx_uebungen_bilder.deleteMany({ where: { int_uebungen_bilderid: imageId.data } });
    if (!deleted.count) return res.status(404).json({ error: 'Image not found' });
    try {
      await processAttachmentDeletion(image.var_speichername, context);
      return res.sendStatus(204);
    } catch (error) {
      console.error('Exercise image removal queued for retry:', error);
      return res.status(202).json({ pending: true });
    }
  } catch (error) { return handleError(res, error); }
});

router.get('/assignments/:competitionId/:disciplineId', async (req, res) => {
  const competitionId = apparatusId.safeParse(req.params.competitionId);
  const disciplineId = apparatusId.safeParse(req.params.disciplineId);
  if (!competitionId.success || !disciplineId.success) return res.status(400).json({ error: 'Invalid competition or discipline' });
  try {
    const assignment = await prisma.tfx_wettkampf_uebungsprogramme.findUnique({
      where: { int_wettkaempfeid_int_disziplinenid: { int_wettkaempfeid: competitionId.data, int_disziplinenid: disciplineId.data } },
    });
    return res.json({ programId: assignment?.int_uebungsprogrammid ?? null });
  } catch (error) { return handleError(res, error); }
});

router.put('/assignments/:competitionId/:disciplineId', async (req, res) => {
  const competitionId = apparatusId.safeParse(req.params.competitionId);
  const disciplineId = apparatusId.safeParse(req.params.disciplineId);
  const body = assignmentSchema.safeParse(req.body);
  if (!competitionId.success || !disciplineId.success || !body.success) return res.status(400).json({ error: 'Invalid assignment' });
  try {
    const assigned = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "int_wettkaempfeid" FROM "tfx_wettkaempfe" WHERE "int_wettkaempfeid" = ${competitionId.data} FOR UPDATE`;
      const link = await tx.tfx_wettkaempfe_x_disziplinen.findFirst({
        where: { int_wettkaempfeid: competitionId.data, int_disziplinenid: disciplineId.data },
      });
      if (!link) return false;
      if (body.data.programId !== null) {
        const program = await tx.tfx_uebungsprogramme.findUnique({ where: { int_uebungsprogrammid: body.data.programId } });
        if (!program) return false;
        await tx.tfx_wettkampf_uebungsprogramme.upsert({
          where: { int_wettkaempfeid_int_disziplinenid: { int_wettkaempfeid: competitionId.data, int_disziplinenid: disciplineId.data } },
          create: { int_wettkaempfeid: competitionId.data, int_disziplinenid: disciplineId.data, int_uebungsprogrammid: body.data.programId },
          update: { int_uebungsprogrammid: body.data.programId },
        });
      } else {
        await tx.tfx_wettkampf_uebungsprogramme.deleteMany({ where: { int_wettkaempfeid: competitionId.data, int_disziplinenid: disciplineId.data } });
      }
      return true;
    });
    return assigned ? res.sendStatus(204) : res.status(404).json({ error: 'Competition discipline or program not found' });
  } catch (error) { return handleError(res, error); }
});

export default router;
