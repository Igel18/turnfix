import { Router } from 'express';
import fs from 'fs/promises';
import multer from 'multer';
import path from 'path';
import { getPrismaTarget } from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';
import { apparatusId, findApparatusTarget } from '../utils/apparatusTarget';
import { AttachmentContext, attachmentDirectories, attachmentOriginalName, createAttachmentUpload, isAttachmentStorageName, lockAttachmentStorage, markAttachmentForCleanup, maxAttachmentSize, processAttachmentDeletion } from '../utils/apparatusAttachments';

const router = Router();

router.use(authenticateToken);

function parseTarget(params: Record<string, string>) {
  const evaluationId = apparatusId.safeParse(params.evaluationId);
  const disciplineId = apparatusId.safeParse(params.disciplineId);
  return evaluationId.success && disciplineId.success
    ? { evaluationId: evaluationId.data, disciplineId: disciplineId.data }
    : null;
}

router.get('/:evaluationId/:disciplineId', async (req, res) => {
  const target = parseTarget(req.params);
  if (!target) return res.status(400).json({ error: 'Invalid evaluation or discipline ID' });
  try {
    const { client } = getPrismaTarget();
    if (!await findApparatusTarget(target.evaluationId, target.disciplineId, client)) {
      return res.status(404).json({ error: 'Participant or competition discipline not found' });
    }
    const attachments = await client.tfx_wertungen_anlagen.findMany({
      where: { tfx_wertungen_geraete: { int_wertungenid: target.evaluationId, int_disziplinenid: target.disciplineId } },
      select: { int_wertungen_anlagenid: true, var_dateiname: true, int_groesse: true, dat_erstellt: true },
      orderBy: { int_wertungen_anlagenid: 'asc' },
    });
    return res.json(attachments.map(item => ({
      id: item.int_wertungen_anlagenid, name: item.var_dateiname, size: item.int_groesse, createdAt: item.dat_erstellt,
    })));
  } catch (error) {
    console.error('Failed to list apparatus attachments:', error);
    return res.status(500).json({ error: 'Failed to list attachments' });
  }
});

router.post('/:evaluationId/:disciplineId', async (req, res) => {
  const target = parseTarget(req.params);
  if (!target) return res.status(400).json({ error: 'Invalid evaluation or discipline ID' });
  let context: AttachmentContext;
  try {
    context = getPrismaTarget();
    if (!await findApparatusTarget(target.evaluationId, target.disciplineId, context.client)) {
      return res.status(404).json({ error: 'Participant or competition discipline not found' });
    }
  } catch (error) {
    console.error('Failed to validate attachment target:', error);
    return res.status(500).json({ error: 'Failed to validate attachment target' });
  }
  const uploadTimeout = setTimeout(() => {
    console.error('Attachment upload exceeded its time limit');
    req.destroy(new Error('Attachment upload timed out'));
  }, 60 * 60 * 1000);
  uploadTimeout.unref();
  createAttachmentUpload(context).single('file')(req, res, async uploadError => {
    clearTimeout(uploadTimeout);
    if (uploadError) {
      console.error('Attachment upload failed:', uploadError);
      const code = uploadError instanceof multer.MulterError
        ? (uploadError.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
        : 500;
      return res.status(code)
        .json({ error: 'Attachment upload failed' });
    }
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'A file is required' });
    if (file.size > maxAttachmentSize) {
      try { await markAttachmentForCleanup(file.filename, context); } catch (error) { console.error('Failed to remove oversized upload:', error); }
      return res.status(413).json({ error: 'Attachment exceeds 50 MiB' });
    }
    const name = attachmentOriginalName(file.originalname);
    if (!name || Array.from(name).length > 255) {
      try { await markAttachmentForCleanup(file.filename, context); } catch (error) { console.error('Failed to remove rejected upload:', error); }
      return res.status(400).json({ error: 'Invalid attachment filename' });
    }
    try {
      const directories = attachmentDirectories(context.databaseUrl);
      await fs.mkdir(directories.files, { recursive: true });
      const created = await context.client.$transaction(async tx => {
        await lockAttachmentStorage(tx);
        if (!await findApparatusTarget(target.evaluationId, target.disciplineId, tx)) {
          throw new Error('Participant or competition discipline no longer exists');
        }
        const metadata = await tx.tfx_wertungen_geraete.upsert({
          where: { int_wertungenid_int_disziplinenid: { int_wertungenid: target.evaluationId, int_disziplinenid: target.disciplineId } },
          create: { int_wertungenid: target.evaluationId, int_disziplinenid: target.disciplineId },
          update: {},
        });
        await fs.rename(file.path, path.join(directories.files, file.filename));
        const attachment = await tx.tfx_wertungen_anlagen.create({
          data: { int_wertungen_geraeteid: metadata.int_wertungen_geraeteid, var_dateiname: name, var_speichername: file.filename, int_groesse: file.size },
          select: { int_wertungen_anlagenid: true, var_dateiname: true, int_groesse: true, dat_erstellt: true },
        });
        await tx.tfx_wertungen_anlagen_loeschungen.delete({ where: { var_speichername: file.filename } });
        return attachment;
      }, { timeout: 60000 });
      return res.status(201).json({
        id: created.int_wertungen_anlagenid, name: created.var_dateiname, size: created.int_groesse, createdAt: created.dat_erstellt,
      });
    } catch (error) {
      console.error('Failed to save apparatus attachment:', error);
      try { await markAttachmentForCleanup(file.filename, context); } catch (cleanupError) { console.error('Failed to queue upload cleanup:', cleanupError); }
      return res.status(500).json({ error: 'Failed to save attachment' });
    }
  });
});

router.get('/:evaluationId/:disciplineId/:attachmentId', async (req, res) => {
  const target = parseTarget(req.params);
  const attachmentId = apparatusId.safeParse(req.params.attachmentId);
  if (!target || !attachmentId.success) return res.status(400).json({ error: 'Invalid attachment ID' });
  try {
    const context = getPrismaTarget();
    const attachment = await context.client.tfx_wertungen_anlagen.findFirst({
      where: {
        int_wertungen_anlagenid: attachmentId.data,
        tfx_wertungen_geraete: { int_wertungenid: target.evaluationId, int_disziplinenid: target.disciplineId },
      },
    });
    if (!attachment) return res.status(404).json({ error: 'Attachment not found' });
    if (!isAttachmentStorageName(attachment.var_speichername)) throw new Error('Invalid attachment storage name');
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' });
    return res.download(path.join(attachmentDirectories(context.databaseUrl).files, attachment.var_speichername), attachment.var_dateiname, error => {
      if (error) {
        console.error('Failed to download attachment:', error);
        if (!res.headersSent) res.status(500).json({ error: 'Failed to download attachment' });
        else res.destroy(error);
      }
    });
  } catch (error) {
    console.error('Failed to load attachment:', error);
    return res.status(500).json({ error: 'Failed to load attachment' });
  }
});

router.delete('/:evaluationId/:disciplineId/:attachmentId', async (req, res) => {
  const target = parseTarget(req.params);
  const attachmentId = apparatusId.safeParse(req.params.attachmentId);
  if (!target || !attachmentId.success) return res.status(400).json({ error: 'Invalid attachment ID' });
  try {
    const context = getPrismaTarget();
    const attachment = await context.client.tfx_wertungen_anlagen.findFirst({
      where: {
        int_wertungen_anlagenid: attachmentId.data,
        tfx_wertungen_geraete: { int_wertungenid: target.evaluationId, int_disziplinenid: target.disciplineId },
      },
    });
    if (!attachment) return res.status(404).json({ error: 'Attachment not found' });
    const result = await context.client.tfx_wertungen_anlagen.deleteMany({
      where: { int_wertungen_anlagenid: attachmentId.data },
    });
    if (!result.count) return res.status(404).json({ error: 'Attachment not found' });
    try {
      await processAttachmentDeletion(attachment.var_speichername, context);
      return res.sendStatus(204);
    } catch (error) {
      console.error('Attachment removal queued for retry:', error);
      return res.status(202).json({ pending: true });
    }
  } catch (error) {
    console.error('Failed to delete apparatus attachment:', error);
    return res.status(500).json({ error: 'Failed to delete attachment' });
  }
});

export default router;
