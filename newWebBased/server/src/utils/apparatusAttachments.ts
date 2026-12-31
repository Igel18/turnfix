import { Prisma, PrismaClient } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import fs from 'fs/promises';
import multer from 'multer';
import path from 'path';
import { getPrismaTarget } from '../lib/prisma';

const storageNamePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isAttachmentStorageName(storageName: string): boolean {
  return storageNamePattern.test(storageName);
}

export function attachmentDirectories(databaseUrl: string = getPrismaTarget().databaseUrl) {
  const url = new URL(databaseUrl);
  const identity = JSON.stringify([url.hostname.toLowerCase(), url.port || '5432', url.pathname, url.searchParams.get('schema') || 'public']);
  const key = createHash('sha256').update(identity).digest('hex');
  const root = path.join(process.cwd(), 'private-uploads', 'apparatus', key);
  return { files: path.join(root, 'files'), staging: path.join(root, 'staging') };
}

export type AttachmentContext = { client: PrismaClient; databaseUrl: string };
export const maxAttachmentSize = 50 * 1024 * 1024;

export function attachmentOriginalName(originalName: string): string {
  const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
  return path.win32.basename(decoded.includes('\ufffd') ? originalName : decoded).replace(/[\x00-\x1f\x7f]/g, '').trim();
}

export function createAttachmentUpload(context: AttachmentContext) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, callback) => {
        const staging = attachmentDirectories(context.databaseUrl).staging;
        fs.mkdir(staging, { recursive: true }).then(() => callback(null, staging), error => callback(error, ''));
      },
      filename: (_req, _file, callback) => {
        const storageName = randomUUID();
        context.client.tfx_wertungen_anlagen_loeschungen.create({
          data: { var_speichername: storageName, dat_faellig: new Date(Date.now() + 24 * 60 * 60 * 1000) },
        }).then(() => callback(null, storageName), error => callback(error, ''));
      },
    }),
    limits: { fileSize: maxAttachmentSize + 1, files: 1 },
  });
}

export async function markAttachmentForCleanup(storageName: string, context: AttachmentContext) {
  await context.client.tfx_wertungen_anlagen_loeschungen.upsert({
    where: { var_speichername: storageName },
    create: { var_speichername: storageName },
    update: { dat_faellig: new Date() },
  });
  await processAttachmentDeletion(storageName, context);
}

export async function lockAttachmentStorage(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(746329105206::bigint)`;
}

async function unlinkIfPresent(file: string) {
  try {
    await fs.unlink(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

export async function processAttachmentDeletion(storageName: string, context: AttachmentContext = getPrismaTarget()): Promise<void> {
  if (!isAttachmentStorageName(storageName)) throw new Error('Invalid attachment storage name');
  await context.client.$transaction(async tx => {
    await lockAttachmentStorage(tx);
    const pending = await tx.tfx_wertungen_anlagen_loeschungen.findUnique({ where: { var_speichername: storageName } });
    if (!pending || pending.dat_faellig > new Date()) return;
    const active = await tx.tfx_wertungen_anlagen.findUnique({ where: { var_speichername: storageName } });
    const activeExerciseImage = await tx.tfx_uebungen_bilder.findUnique({ where: { var_speichername: storageName } });
    const activeExerciseMaterial = await tx.tfx_uebungen_material_anlagen.findUnique({ where: { var_speichername: storageName } });
    if (!active && !activeExerciseImage && !activeExerciseMaterial) {
      const directories = attachmentDirectories(context.databaseUrl);
      await unlinkIfPresent(path.join(directories.staging, storageName));
      await unlinkIfPresent(path.join(directories.files, storageName));
    }
    await tx.tfx_wertungen_anlagen_loeschungen.delete({ where: { var_speichername: storageName } });
  }, { timeout: 60000 });
}

export async function processPendingAttachmentDeletions(): Promise<void> {
  const context = getPrismaTarget();
  const pending = await context.client.tfx_wertungen_anlagen_loeschungen.findMany({
    where: { dat_faellig: { lte: new Date() } },
    select: { var_speichername: true },
    orderBy: { dat_faellig: 'asc' },
    take: 100,
  });
  for (const item of pending) {
    try {
      await processAttachmentDeletion(item.var_speichername, context);
    } catch (error) {
      console.error('Failed to remove an attachment; it will be retried:', error);
    }
  }
}

export function startAttachmentCleanup(): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await processPendingAttachmentDeletions();
    } catch (error) {
      console.error('Failed to process pending attachment deletions:', error);
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(() => { void run(); }, 60000).unref();
}
