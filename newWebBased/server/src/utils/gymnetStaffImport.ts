import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import prisma from '../lib/prisma';
import type { GymnetStaffRow } from './gymnetStaffParser';

export class StaffImportConflict extends Error {}
function taskKey(row: GymnetStaffRow) {
  return row.taskId === '0'
    ? createHash('sha256').update(`${Buffer.byteLength(row.taskNumber, 'utf8')}:${row.taskNumber}${row.task}`, 'utf8').digest('hex')
    : '';
}
export class StaffTaskMappingConflict extends Error {
  constructor(public tasks: Array<{ number: string; name: string; candidateIds: number[] }>) {
    super('Aufgabentypen müssen manuell zugeordnet werden.');
  }
}

export async function importGymnetStaff(eventId: number, rows: GymnetStaffRow[],
  mappings: Array<{ number: string; name: string; typeId: number }> = []) {
  const personRows = new Map<string, GymnetStaffRow>();
  const taskRows = new Map<string, GymnetStaffRow>();
  for (const row of rows) {
    const previous = personRows.get(row.personId);
    if (previous && (previous.firstName !== row.firstName || previous.lastName !== row.lastName
      || previous.clubId !== row.clubId || previous.clubDtbId !== row.clubDtbId)) {
      throw new StaffImportConflict(`Zeile ${row.row}: Widersprüchliche Daten zur selben Personen-ID.`);
    }
    if (previous) {
      const merged = { ...previous };
      for (const field of ['gender', 'country', 'address', 'postalCode', 'city', 'phone', 'email'] as const) {
        if (previous[field] && row[field] && previous[field] !== row[field]) {
          throw new StaffImportConflict(`Zeile ${row.row}: Widersprüchliche Personendaten zur selben Personen-ID.`);
        }
        merged[field] = previous[field] || row[field];
      }
      if (previous.birthDate && row.birthDate && previous.birthDate.getTime() !== row.birthDate.getTime()) {
        throw new StaffImportConflict(`Zeile ${row.row}: Widersprüchliche Geburtsdaten zur selben Personen-ID.`);
      }
      merged.birthDate = previous.birthDate ?? row.birthDate;
      personRows.set(row.personId, merged);
    } else {
      personRows.set(row.personId, row);
    }
    const key = JSON.stringify([row.personId, row.taskId, row.bookingId, taskKey(row)]);
    const existing = taskRows.get(key);
    if (existing && (existing.task !== row.task || existing.taskNumber !== row.taskNumber
      || existing.category !== row.category || existing.licences !== row.licences)) {
      throw new StaffImportConflict(`Zeile ${row.row}: Widersprüchliche Aufgaben zur selben Buchung.`);
    }
    taskRows.set(key, existing ?? row);
  }

  return prisma.$transaction(async tx => {
    const event = await tx.tfx_veranstaltungen.findUnique({
      where: { int_veranstaltungenid: eventId }, select: { int_veranstaltungenid: true },
    });
    if (!event) throw new StaffImportConflict('Veranstaltung nicht gefunden.');
    const catalog = await tx.tfx_mitarbeiter_aufgabentypen.findMany();
    const previousTasks = await tx.tfx_veranstaltungen_mitarbeiter_aufgaben.findMany({
      where: { tfx_mitarbeiter: { int_veranstaltungenid: eventId }, int_aufgabentypid: { not: null } },
      select: { var_wa_nr: true, var_bezeichnung: true, int_aufgabentypid: true },
    });
    const previousMappings = new Map<string, Set<number>>();
    for (const task of previousTasks) {
      if (task.int_aufgabentypid === null) continue;
      const key = JSON.stringify([task.var_wa_nr || '', task.var_bezeichnung]);
      const ids = previousMappings.get(key) ?? new Set<number>();
      ids.add(task.int_aufgabentypid);
      previousMappings.set(key, ids);
    }
    const selections = new Map(mappings.map(mapping => [JSON.stringify([mapping.number, mapping.name]), mapping.typeId]));
    if (selections.size !== mappings.length) throw new StaffImportConflict('Mehrfache Aufgabenzuordnung.');
    const resolved = new Map<string, number>();
    const unresolved = new Map<string, { number: string; name: string; candidateIds: number[] }>();
    for (const row of taskRows.values()) {
      const key = JSON.stringify([row.taskNumber, row.task]);
      const candidates = catalog.filter(type => type.var_wa_nr === row.taskNumber);
      const selectedId = selections.get(key);
      if (selectedId !== undefined) {
        const selected = catalog.find(type => type.int_aufgabentypid === selectedId);
        if (!selected || (candidates.length > 0 && !candidates.some(type => type.int_aufgabentypid === selectedId)))
          throw new StaffImportConflict(`Zeile ${row.row}: Ungültige Aufgabenzuordnung.`);
        resolved.set(key, selectedId);
      } else if (previousMappings.get(key)?.size === 1) {
        resolved.set(key, [...previousMappings.get(key)!][0]);
      } else if (!previousMappings.has(key) && candidates.length === 1) {
        resolved.set(key, candidates[0].int_aufgabentypid);
      } else {
        unresolved.set(key, { number: row.taskNumber, name: row.task, candidateIds: candidates.map(type => type.int_aufgabentypid) });
      }
    }
    if (unresolved.size) throw new StaffTaskMappingConflict([...unresolved.values()]);
    const personToStaff = new Map<string, number>();
    const warnings: string[] = [];

    for (const row of personRows.values()) {
      const requestedIds = [
        ...(row.clubId ? [{ var_typ: 'verID', var_import_id: row.clubId }] : []),
        ...(row.clubDtbId ? [{ var_typ: 'verDTBKennung', var_import_id: row.clubDtbId }] : []),
      ];
      const ids = await tx.tfx_vereine_import_ids.findMany({
        where: { var_quelle: 'gymnet', OR: requestedIds },
        include: { tfx_vereine: { select: { int_vereineid: true, var_name: true } } },
      });
      const clubIds = new Set(ids.map(id => id.int_vereineid));
      const allMapped = requestedIds.every(id =>
        ids.filter(match => match.var_typ === id.var_typ && match.var_import_id === id.var_import_id).length === 1);
      if (!allMapped || clubIds.size !== 1) {
        throw new StaffImportConflict(`Zeile ${row.row}: Vereinskennungen fehlen oder sind mehrdeutig. Bitte im Verein manuell zuordnen.`);
      }
      const club = ids[0].tfx_vereine;
      if (row.clubName && club.var_name?.trim().toLocaleLowerCase() !== row.clubName.toLocaleLowerCase()) {
        warnings.push(`Zeile ${row.row}: Der Vereinsname in der Datei weicht vom gespeicherten Namen ab; er wurde nicht geändert.`);
      }
      let person = await tx.tfx_personen.findUnique({ where: { var_gymnet_id: row.personId } });
      if (!person) {
        const sameName = await tx.$queryRaw<Array<{ int_personenid: number }>>`
          SELECT int_personenid FROM tfx_personen
          WHERE LOWER(TRIM(var_vorname)) = LOWER(${row.firstName})
            AND LOWER(TRIM(var_nachname)) = LOWER(${row.lastName})
          LIMIT 1
        `;
        if (sameName.length) {
          throw new StaffImportConflict(`Zeile ${row.row}: Eine gleichnamige Person existiert bereits. Bitte die GymNet-Personen-ID manuell zuordnen.`);
        }
        person = await tx.tfx_personen.create({
          data: {
            var_gymnet_id: row.personId, var_vorname: row.firstName, var_nachname: row.lastName,
            int_vereineid: club.int_vereineid, dat_geburtstag: row.birthDate,
            var_geschlecht: row.gender || null, var_land: row.country || null,
            var_adresse: row.address || null, var_plz: row.postalCode || null,
            var_ort: row.city || null, var_telefon: row.phone || null, var_email: row.email || null,
          },
        });
      } else {
        if (person.int_vereineid !== null && person.int_vereineid !== club.int_vereineid) {
          throw new StaffImportConflict(`Zeile ${row.row}: Der Stammverein der Person weicht ab. Bitte die Zuordnung prüfen.`);
        }
        if (person.dat_geburtstag && row.birthDate && person.dat_geburtstag.getTime() !== row.birthDate.getTime()) {
          warnings.push(`Zeile ${row.row}: Das Geburtsdatum weicht ab; das gespeicherte Datum wurde beibehalten.`);
        }
        if (person.var_vorname?.trim().toLocaleLowerCase() !== row.firstName.toLocaleLowerCase()
          || person.var_nachname?.trim().toLocaleLowerCase() !== row.lastName.toLocaleLowerCase()) {
          warnings.push(`Zeile ${row.row}: Der Personenname weicht ab; der gespeicherte Name wurde beibehalten.`);
        }
        person = await tx.tfx_personen.update({
          where: { int_personenid: person.int_personenid },
          data: {
            int_vereineid: person.int_vereineid ?? club.int_vereineid,
            dat_geburtstag: person.dat_geburtstag ?? row.birthDate,
            var_geschlecht: person.var_geschlecht || row.gender || null,
            var_land: person.var_land || row.country || null,
            var_adresse: person.var_adresse || row.address || null,
            var_plz: person.var_plz || row.postalCode || null,
            var_ort: person.var_ort || row.city || null,
            var_telefon: person.var_telefon || row.phone || null,
            var_email: person.var_email || row.email || null,
          },
        });
      }
      const staff = await tx.tfx_veranstaltungen_mitarbeiter.upsert({
        where: { int_veranstaltungenid_int_personenid: {
          int_veranstaltungenid: eventId, int_personenid: person.int_personenid,
        } },
        create: { int_veranstaltungenid: eventId, int_personenid: person.int_personenid },
        update: {},
      });
      personToStaff.set(row.personId, staff.int_veranstaltungen_mitarbeiterid);
    }

    for (const row of taskRows.values()) {
      const staffId = personToStaff.get(row.personId);
      if (!staffId) throw new Error('Staff assignment missing during import');
      const data = {
        var_wa_id: row.taskId, var_wa_nr: row.taskNumber || null, var_bezeichnung: row.task,
        var_kategorie: row.category || null, var_buchung_id: row.bookingId,
        var_aufgaben_schluessel: taskKey(row),
        txt_lizenzen: row.licences || null,
        int_aufgabentypid: resolved.get(JSON.stringify([row.taskNumber, row.task]))!,
      };
      await tx.tfx_veranstaltungen_mitarbeiter_aufgaben.upsert({
        where: { int_veranstaltungen_mitarbeiterid_var_wa_id_var_buchung_id_var_aufgaben_schluessel: {
          int_veranstaltungen_mitarbeiterid: staffId, var_wa_id: row.taskId, var_buchung_id: row.bookingId,
          var_aufgaben_schluessel: data.var_aufgaben_schluessel,
        } },
        create: { ...data, int_veranstaltungen_mitarbeiterid: staffId },
        update: {
          var_bezeichnung: data.var_bezeichnung,
          var_wa_nr: data.var_wa_nr ?? undefined,
          var_kategorie: data.var_kategorie ?? undefined,
          txt_lizenzen: data.txt_lizenzen ?? undefined,
          int_aufgabentypid: data.int_aufgabentypid,
        },
      });
    }
    return { persons: personRows.size, tasks: taskRows.size, warnings };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60000 });
}
