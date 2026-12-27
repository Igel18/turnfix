import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import prisma, { getCurrentDatabaseName } from '../lib/prisma';
import { findDuplicateImportEventIds, findImportEventId } from '../utils/importEventIdStore';
import { GYMNET_SOURCE } from '../utils/gymnetEventIdStore';

const legacySchema = z.object({
  gymnetEventId: z.string().trim().min(1).max(255),
  evName: z.string(),
  evStart: z.string(),
  evStop: z.string(),
  updatedAt: z.string().datetime(),
});

export async function importLegacyGymnetEventId(args: string[]) {
  const valueAfter = (option: string) => {
    const index = args.indexOf(option);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const id = valueAfter('--event');
  if (!id || !/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    throw new Error('Verwendung: --event <TurnFix-ID> [--apply --confirm-target <Host:Port/Datenbank>]');
  }
  const eventId = Number(id);
  const database = await getCurrentDatabaseName();
  if (!database || !process.env.DATABASE_URL) throw new Error('Datenbankverbindung konnte nicht geprüft werden');
  const url = new URL(process.env.DATABASE_URL);
  const target = `${url.hostname}:${url.port || '5432'}/${database}?schema=${url.searchParams.get('schema') || 'public'}`;
  const file = path.join(process.cwd(), 'uploads', 'gymnet-meta', `event-${eventId}.json`);
  const legacy = legacySchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
  const event = await prisma.tfx_veranstaltungen.findUnique({
    where: { int_veranstaltungenid: eventId },
    select: { int_veranstaltungenid: true, var_name: true, dat_von: true, dat_bis: true },
  });
  if (!event) throw new Error(`TurnFix-Veranstaltung ${eventId} wurde nicht gefunden`);
  const existing = await findImportEventId(eventId, GYMNET_SOURCE);
  const duplicates = await findDuplicateImportEventIds(eventId, GYMNET_SOURCE, legacy.gymnetEventId);

  console.log(JSON.stringify({ target, file, event, legacy, existing, duplicates }, null, 2));
  if (!args.includes('--apply')) {
    console.log(`Vorschau: Keine Änderungen. Nach Prüfung erneut mit --apply --confirm-target "${target}" aufrufen.`);
    return;
  }
  if (valueAfter('--confirm-target') !== target) {
    throw new Error('Das bestätigte Datenbankziel stimmt nicht mit der aktuellen Verbindung überein');
  }
  if (existing) throw new Error('Für diese Veranstaltung existiert bereits eine GymNet-Zuordnung; nichts überschrieben');

  await prisma.tfx_veranstaltungen_import_ids.create({
    data: {
      int_veranstaltungenid: eventId,
      var_quelle: GYMNET_SOURCE,
      var_import_id: legacy.gymnetEventId,
      js_metadaten: { evName: legacy.evName, evStart: legacy.evStart, evStop: legacy.evStop },
      dat_aktualisiert: new Date(legacy.updatedAt),
    },
  });
  console.log('Zuordnung übernommen; die JSON-Datei bleibt unverändert.');
}

if (require.main === module) {
  importLegacyGymnetEventId(process.argv.slice(2))
    .catch(error => {
      console.error('Übernahme fehlgeschlagen:', error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
