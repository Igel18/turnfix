import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { attachmentDirectories, lockAttachmentStorage, markAttachmentForCleanup, type AttachmentContext } from './apparatusAttachments';

const include = {
  tfx_uebungen_bilder: { orderBy: { int_uebungen_bilderid: 'asc' } },
  tfx_uebungen_material_anlagen: { orderBy: { int_uebungen_material_anlagenid: 'asc' } },
} satisfies Prisma.tfx_uebungenInclude;

export type ExerciseWithFiles = Prisma.tfx_uebungenGetPayload<{ include: typeof include }>;

/**
 * Runs a copy operation while attachment storage is locked. Storage names are reserved for cleanup
 * before the transaction (which may hold the only connection), so a failed copy leaves nothing behind.
 */
export async function duplicateExercises<T>(
  context: AttachmentContext,
  sources: Prisma.tfx_uebungenWhereInput,
  operation: (tx: Prisma.TransactionClient, copy: (source: ExerciseWithFiles, programId: number, level: string) => Promise<number>) => Promise<T>,
): Promise<T> {
  const directories = attachmentDirectories(context.databaseUrl);
  const fileCount = await context.client.tfx_uebungen_bilder.count({ where: { tfx_uebungen: sources } })
    + await context.client.tfx_uebungen_material_anlagen.count({ where: { tfx_uebungen: sources } });
  const reserved = Array.from({ length: fileCount }, () => randomUUID());
  const due = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await context.client.tfx_wertungen_anlagen_loeschungen.createMany({
    data: reserved.map(name => ({ var_speichername: name, dat_faellig: due })),
  });
  const unused = [...reserved];

  const copyFile = async (storageName: string) => {
    const name = unused.pop();
    if (!name) throw new Error('Exercise files changed while being copied');
    await fs.copyFile(path.join(directories.files, storageName), path.join(directories.files, name));
    return name;
  };

  try {
    return await context.client.$transaction(async tx => {
      await lockAttachmentStorage(tx);
      const result = await operation(tx, async (source, programId, level) => {
        const images = [];
        for (const { int_uebungen_bilderid: _id, int_uebungenid: _exercise, dat_erstellt: _created, ...image } of source.tfx_uebungen_bilder) {
          images.push({ ...image, var_speichername: await copyFile(image.var_speichername) });
        }
        const materials = [];
        for (const { int_uebungen_material_anlagenid: _id, int_uebungenid: _exercise, dat_erstellt: _created, ...material } of source.tfx_uebungen_material_anlagen) {
          materials.push({ ...material, var_speichername: await copyFile(material.var_speichername) });
        }
        const created = await tx.tfx_uebungen.create({
          data: {
            int_uebungsprogrammid: programId, int_disziplinenid: source.int_disziplinenid, var_stufe: level,
            rel_maximalpunktzahl: source.rel_maximalpunktzahl, txt_hinweise: source.txt_hinweise,
            txt_fehlerkategorien: source.txt_fehlerkategorien, txt_uebungsbeschreibung: source.txt_uebungsbeschreibung,
            json_elemente: source.json_elemente ?? undefined,
            tfx_uebungen_bilder: { create: images },
            tfx_uebungen_material_anlagen: { create: materials },
          },
        });
        return created.int_uebungenid;
      });
      await tx.tfx_wertungen_anlagen_loeschungen.deleteMany({ where: { var_speichername: { in: reserved } } });
      return result;
    }, { timeout: 5 * 60000 });
  } catch (error) {
    for (const name of reserved) {
      try { await markAttachmentForCleanup(name, context); }
      catch (cleanupError) { console.error('Failed to queue copied file cleanup:', cleanupError); }
    }
    throw error;
  }
}

export const exerciseFiles = include;
