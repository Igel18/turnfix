import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';

export async function findImportEventId(eventId: number, source: string) {
  return prisma.tfx_veranstaltungen_import_ids.findUnique({
    where: { int_veranstaltungenid_var_quelle: { int_veranstaltungenid: eventId, var_quelle: source } },
  });
}

export async function findDuplicateImportEventIds(eventId: number, source: string, externalId: string) {
  return prisma.tfx_veranstaltungen_import_ids.findMany({
    where: { int_veranstaltungenid: { not: eventId }, var_quelle: source, var_import_id: externalId },
    select: { int_veranstaltungenid: true },
    orderBy: { int_veranstaltungenid: 'asc' },
  });
}

export async function saveImportEventId(
  eventId: number,
  source: string,
  externalId: string,
  metadata: Prisma.InputJsonValue,
) {
  return prisma.tfx_veranstaltungen_import_ids.upsert({
    where: { int_veranstaltungenid_var_quelle: { int_veranstaltungenid: eventId, var_quelle: source } },
    create: { int_veranstaltungenid: eventId, var_quelle: source, var_import_id: externalId, js_metadaten: metadata },
    update: { var_import_id: externalId, js_metadaten: metadata },
  });
}
