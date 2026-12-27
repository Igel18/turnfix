import { z } from 'zod';
import { findDuplicateImportEventIds, findImportEventId, saveImportEventId } from './importEventIdStore';

export const GYMNET_SOURCE = 'gymnet';

export interface GymnetEventIdMapping {
  gymnetEventId: string;
  evName: string;
  evStart: string;
  evStop: string;
  updatedAt: string;
}

const metadataSchema = z.object({
  evName: z.string(),
  evStart: z.string(),
  evStop: z.string(),
});

export async function saveGymnetEventIdMapping(
  eventId: number,
  mapping: Omit<GymnetEventIdMapping, 'updatedAt'>,
): Promise<GymnetEventIdMapping> {
  const { gymnetEventId, ...metadata } = mapping;
  const record = await saveImportEventId(eventId, GYMNET_SOURCE, gymnetEventId, metadata);
  return { gymnetEventId: record.var_import_id, ...metadata, updatedAt: record.dat_aktualisiert.toISOString() };
}

export async function loadGymnetEventIdMapping(eventId: number): Promise<GymnetEventIdMapping | null> {
  const record = await findImportEventId(eventId, GYMNET_SOURCE);
  if (!record) return null;
  const metadata = metadataSchema.parse(record.js_metadaten);
  return { gymnetEventId: record.var_import_id, ...metadata, updatedAt: record.dat_aktualisiert.toISOString() };
}

export async function getGymnetDuplicateWarning(eventId: number, gymnetEventId: string): Promise<string | null> {
  const duplicates = await findDuplicateImportEventIds(eventId, GYMNET_SOURCE, gymnetEventId);
  if (!duplicates.length) return null;
  const events = duplicates.map(duplicate => duplicate.int_veranstaltungenid).join(', ');
  return `Diese GymNet-Event-ID ist auch anderen TurnFix-Veranstaltungen zugeordnet (ID: ${events}).`;
}

export function buildGymnetResultsServiceUrl(gymnetEventId: string): string {
  return `https://m.ergebnisse.dtb-gymnet.de/index.php?eventID=${encodeURIComponent(gymnetEventId)}`;
}
