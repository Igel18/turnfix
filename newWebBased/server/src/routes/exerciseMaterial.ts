import { Router } from 'express';
import fs from 'fs/promises';
import multer from 'multer';
import path from 'path';
import { z } from 'zod';
import { getPrismaTarget } from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';
import { apparatusId } from '../utils/apparatusTarget';
import { attachmentDirectories, attachmentOriginalName, createAttachmentUpload, isAttachmentStorageName, lockAttachmentStorage, markAttachmentForCleanup, maxAttachmentSize, processAttachmentDeletion } from '../utils/apparatusAttachments';
import { exerciseFileType } from '../utils/exerciseFileType';

const router = Router();
const faultSchema = z.object({
  text: z.string().max(1000), small: z.boolean(), medium: z.boolean(), large: z.boolean(),
}).strict();
const partSchema = z.object({
  value: z.number().min(0).max(99.999).nullable(), faults: z.array(faultSchema).max(20),
}).strict();
const elementSchema = z.object({ content: z.string().max(5000), parts: z.array(partSchema).max(20) }).strict();
const materialSchema = z.object({
  version: z.number().int().nonnegative().max(2147483646),
  notes: z.string().max(100000).nullable(),
  errors: z.string().max(100000).nullable(),
  description: z.string().max(100000).nullable(),
  elements: z.array(elementSchema).max(50).optional(),
}).strict();
const kindSchema = z.enum(['head', 'description']);
const extensions: Record<string, string[]> = {
  'application/pdf': ['.pdf'], 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'],
  'image/gif': ['.gif'], 'image/webp': ['.webp'],
};

router.use(authenticateToken);

async function material(exerciseId: number) {
  const { client } = getPrismaTarget();
  const exercise = await client.tfx_uebungen.findUnique({
    where: { int_uebungenid: exerciseId },
    include: { tfx_uebungen_material_anlagen: { orderBy: { int_uebungen_material_anlagenid: 'asc' } } },
  });
  if (!exercise) return null;
  return {
    version: exercise.int_materialversion, notes: exercise.txt_hinweise, errors: exercise.txt_fehlerkategorien,
    description: exercise.txt_uebungsbeschreibung,
    elements: exercise.json_elemente ?? [],
    attachments: exercise.tfx_uebungen_material_anlagen.map(file => ({
      id: file.int_uebungen_material_anlagenid, kind: file.var_typ, name: file.var_dateiname,
      contentType: file.var_inhaltstyp,
    })),
  };
}

router.get('/exercises/:exerciseId/material', async (req, res) => {
  const id = apparatusId.safeParse(req.params.exerciseId);
  if (!id.success) return res.status(400).json({ error: 'Invalid exercise ID' });
  try {
    const data = await material(id.data);
    return data ? res.json(data) : res.status(404).json({ error: 'Exercise not found' });
  } catch (error) {
    console.error('Failed to load exercise material:', error);
    return res.status(500).json({ error: 'Failed to load exercise material' });
  }
});

router.put('/exercises/:exerciseId/material', async (req, res) => {
  const id = apparatusId.safeParse(req.params.exerciseId);
  const body = materialSchema.safeParse(req.body);
  if (!id.success || !body.success) return res.status(400).json({ error: 'Invalid exercise material' });
  try {
    const { client } = getPrismaTarget();
    const outcome = await client.$transaction(async tx => {
      // relationMode "prisma" does not guarantee an atomic version check in updateMany, so lock the row first.
      await tx.$queryRaw`SELECT "int_uebungenid" FROM "tfx_uebungen" WHERE "int_uebungenid" = ${id.data} FOR UPDATE`;
      const exercise = await tx.tfx_uebungen.findUnique({ where: { int_uebungenid: id.data }, select: { int_materialversion: true } });
      if (!exercise) return 'missing';
      if (exercise.int_materialversion !== body.data.version) return 'stale';
      await tx.tfx_uebungen.update({
        where: { int_uebungenid: id.data },
        data: {
          txt_hinweise: body.data.notes, txt_fehlerkategorien: body.data.errors,
          txt_uebungsbeschreibung: body.data.description, json_elemente: body.data.elements,
          int_materialversion: { increment: 1 },
        },
      });
      return 'saved';
    });
    if (outcome === 'missing') return res.status(404).json({ error: 'Exercise not found' });
    if (outcome === 'stale') return res.status(409).json({ error: 'Exercise material was changed' });
    const data = await material(id.data);
    return data ? res.json(data) : res.status(404).json({ error: 'Exercise not found' });
  } catch (error) {
    console.error('Failed to save exercise material:', error);
    return res.status(500).json({ error: 'Failed to save exercise material' });
  }
});

router.post('/exercises/:exerciseId/material-attachments', async (req, res) => {
  const id = apparatusId.safeParse(req.params.exerciseId);
  if (!id.success) return res.status(400).json({ error: 'Invalid exercise ID' });
  let context: ReturnType<typeof getPrismaTarget>;
  try {
    context = getPrismaTarget();
    if (!await context.client.tfx_uebungen.findUnique({ where: { int_uebungenid: id.data }, select: { int_uebungenid: true } })) {
      return res.status(404).json({ error: 'Exercise not found' });
    }
  } catch (error) {
    console.error('Failed to validate exercise:', error);
    return res.status(500).json({ error: 'Failed to validate exercise' });
  }
  const timeout = setTimeout(() => req.destroy(new Error('Exercise material upload timed out')), 60 * 60 * 1000);
  timeout.unref();
  createAttachmentUpload(context).single('file')(req, res, async uploadError => {
    clearTimeout(timeout);
    if (uploadError) {
      console.error('Exercise material upload failed:', uploadError);
      return res.status(uploadError instanceof multer.MulterError ? (uploadError.code === 'LIMIT_FILE_SIZE' ? 413 : 400) : 500)
        .json({ error: 'Exercise material upload failed' });
    }
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'A file is required' });
    try {
      const kind = kindSchema.safeParse(req.body.kind);
      const type = await exerciseFileType(file.path);
      const name = attachmentOriginalName(file.originalname);
      if (!kind.success || !type || !name || Array.from(name).length > 255 ||
          !extensions[type]?.includes(path.extname(name).toLowerCase()) || file.size > maxAttachmentSize) {
        await markAttachmentForCleanup(file.filename, context);
        return res.status(file.size > maxAttachmentSize ? 413 : 400).json({ error: 'Invalid exercise material attachment' });
      }
      const directories = attachmentDirectories(context.databaseUrl);
      await fs.mkdir(directories.files, { recursive: true });
      const created = await context.client.$transaction(async tx => {
        await lockAttachmentStorage(tx);
        if (!await tx.tfx_uebungen.findUnique({ where: { int_uebungenid: id.data }, select: { int_uebungenid: true } })) return null;
        await fs.rename(file.path, path.join(directories.files, file.filename));
        const attachment = await tx.tfx_uebungen_material_anlagen.create({
          data: { int_uebungenid: id.data, var_typ: kind.data, var_dateiname: name, var_speichername: file.filename, var_inhaltstyp: type, int_groesse: file.size },
        });
        await tx.tfx_wertungen_anlagen_loeschungen.delete({ where: { var_speichername: file.filename } });
        return attachment;
      }, { timeout: 60000 });
      if (!created) {
        await markAttachmentForCleanup(file.filename, context);
        return res.status(404).json({ error: 'Exercise not found' });
      }
      return res.status(201).json({ id: created.int_uebungen_material_anlagenid });
    } catch (error) {
      console.error('Failed to store exercise material:', error);
      try { await markAttachmentForCleanup(file.filename, context); } catch (cleanupError) { console.error('Failed to queue material cleanup:', cleanupError); }
      return res.status(500).json({ error: 'Failed to store exercise material' });
    }
  });
});

router.get('/material-attachments/:attachmentId', async (req, res) => {
  const id = apparatusId.safeParse(req.params.attachmentId);
  if (!id.success) return res.status(400).json({ error: 'Invalid attachment ID' });
  try {
    const context = getPrismaTarget();
    const file = await context.client.tfx_uebungen_material_anlagen.findUnique({ where: { int_uebungen_material_anlagenid: id.data } });
    if (!file) return res.status(404).json({ error: 'Attachment not found' });
    if (!isAttachmentStorageName(file.var_speichername) || !extensions[file.var_inhaltstyp]) throw new Error('Invalid stored attachment metadata');
    if (file.var_inhaltstyp === 'application/pdf') res.attachment(file.var_dateiname);
    res.set({ 'Content-Type': file.var_inhaltstyp, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    return res.sendFile(path.join(attachmentDirectories(context.databaseUrl).files, file.var_speichername), error => {
      if (error) {
        console.error('Failed to send exercise material:', error);
        if (!res.headersSent) res.status(500).json({ error: 'Failed to send exercise material' });
        else res.destroy(error);
      }
    });
  } catch (error) {
    console.error('Failed to load exercise attachment:', error);
    return res.status(500).json({ error: 'Failed to load exercise attachment' });
  }
});

router.delete('/material-attachments/:attachmentId', async (req, res) => {
  const id = apparatusId.safeParse(req.params.attachmentId);
  if (!id.success) return res.status(400).json({ error: 'Invalid attachment ID' });
  try {
    const context = getPrismaTarget();
    const file = await context.client.tfx_uebungen_material_anlagen.findUnique({ where: { int_uebungen_material_anlagenid: id.data } });
    if (!file) return res.status(404).json({ error: 'Attachment not found' });
    const deleted = await context.client.tfx_uebungen_material_anlagen.deleteMany({ where: { int_uebungen_material_anlagenid: id.data } });
    if (!deleted.count) return res.status(404).json({ error: 'Attachment not found' });
    try {
      await processAttachmentDeletion(file.var_speichername, context);
      return res.sendStatus(204);
    } catch (error) {
      console.error('Exercise material removal queued for retry:', error);
      return res.status(202).json({ pending: true });
    }
  } catch (error) {
    console.error('Failed to delete exercise attachment:', error);
    return res.status(500).json({ error: 'Failed to delete exercise attachment' });
  }
});

export default router;
