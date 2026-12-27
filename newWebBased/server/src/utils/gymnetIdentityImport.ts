import { Prisma } from '@prisma/client';
import type { ExtractedData } from './gymnetXmlParser';

type Tx = Prisma.TransactionClient;
export type GymnetIdentityChange = { kind: 'club' | 'participant'; id: number; label: string; field: string; before: string; after: string };
type ClubInput = { name?: unknown; id?: unknown; code?: unknown };
type ParticipantInput = {
  id?: unknown; firstName?: unknown; lastName?: unknown; birthDate?: unknown; gender?: unknown;
  club?: unknown; clubId?: unknown; clubCode?: unknown; _resolvedParticipantId?: number; _resolvedClubId?: number;
};

export class GymnetIdentityError extends Error {}

const value = (input: unknown): string => typeof input === 'string' || typeof input === 'number' ? String(input).trim() : '';

function birthDate(input: unknown): Date | null {
  const raw = value(input);
  if (!raw) return null;
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(raw);
  const iso = match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new GymnetIdentityError(`Ungültiges Geburtsdatum: ${raw}`);
  const date = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new GymnetIdentityError(`Ungültiges Geburtsdatum: ${raw}`);
  }
  return date;
}

function genderValue(input: unknown): number | null {
  const raw = value(input).toLowerCase();
  if (!raw) return null;
  if (['1', 'm', 'male', 'männlich', 'maennlich'].includes(raw)) return 1;
  if (['2', 'w', 'f', 'female', 'weiblich'].includes(raw)) return 2;
  throw new GymnetIdentityError(`Ungültiges Geschlecht: ${raw}`);
}

function recordChange(
  changes: GymnetIdentityChange[], kind: GymnetIdentityChange['kind'], id: number, label: string, field: string,
  before: string | null, after: string | null,
): void {
  if (before && after && before !== after) changes.push({ kind, id, label, field, before, after });
}

/**
 * Resolves and writes identities inside the caller's transaction. The caller must
 * compare the proposed changes with the user's confirmation before committing.
 */
export async function resolveGymnetIdentities(tx: Tx, data: ExtractedData) {
  const changes: GymnetIdentityChange[] = [];
  const counts = { clubs: { inserted: 0, updated: 0, errors: 0 }, participants: { inserted: 0, updated: 0, errors: 0 } };
  const seenClubs = new Map<string, string>();
  const seenPersons = new Map<string, string>();
  const clubs = new Map<string, number>();

  const resolveClub = async (input: ClubInput): Promise<number> => {
    const name = value(input.name);
    const id = value(input.id);
    const code = value(input.code);
    if (!name) throw new GymnetIdentityError('Ein Verein im Import hat keinen Namen.');
    const keys = [id && `id:${id}`, code && `code:${code}`].filter(Boolean);
    for (const key of keys) {
      const previous = seenClubs.get(key);
      if (previous && previous !== name) throw new GymnetIdentityError(`Widersprüchliche Vereinsnamen für ${key}: ${previous}, ${name}`);
      seenClubs.set(key, name);
    }

    const mappings = await tx.tfx_vereine_import_ids.findMany({
      where: { var_quelle: 'gymnet', OR: [
        ...(id ? [{ var_typ: 'verID', var_import_id: id }] : []),
        ...(code ? [{ var_typ: 'verDTBKennung', var_import_id: code }] : []),
      ] },
      select: { int_vereineid: true },
    });
    const mappedIds = [...new Set(mappings.map(mapping => mapping.int_vereineid))];
    if (mappedIds.length > 1) throw new GymnetIdentityError(`Vereinskennungen für ${name} sind mehrdeutig.`);
    let existing = mappedIds.length
      ? await tx.tfx_vereine.findUnique({ where: { int_vereineid: mappedIds[0] } })
      : null;
    if (!existing) {
      const matches = await tx.tfx_vereine.findMany({ where: { var_name: { equals: name, mode: 'insensitive' } } });
      if (matches.length > 1) throw new GymnetIdentityError(`Mehrere Vereine heißen ${name}. Bitte Kennungen manuell zuordnen.`);
      existing = matches[0] ?? null;
    }
    if (existing) {
      counts.clubs.updated++;
      for (const [type, identifier] of [['verID', id], ['verDTBKennung', code]] as const) {
        if (!identifier) continue;
        const current = await tx.tfx_vereine_import_ids.findUnique({
          where: { int_vereineid_var_quelle_var_typ: { int_vereineid: existing.int_vereineid, var_quelle: 'gymnet', var_typ: type } },
        });
        if (current && current.var_import_id !== identifier) {
          throw new GymnetIdentityError(`Verein ${name} hat bereits eine andere ${type}.`);
        }
      }
      recordChange(changes, 'club', existing.int_vereineid, existing.var_name || name, 'name', existing.var_name, name);
      if (existing.var_name !== name) {
        existing = await tx.tfx_vereine.update({ where: { int_vereineid: existing.int_vereineid }, data: { var_name: name } });
      }
    } else {
      existing = await tx.tfx_vereine.create({ data: { var_name: name, int_gaueid: 1 } });
      counts.clubs.inserted++;
    }
    for (const [type, identifier] of [['verID', id], ['verDTBKennung', code]] as const) {
      if (!identifier) continue;
      await tx.tfx_vereine_import_ids.upsert({
        where: { int_vereineid_var_quelle_var_typ: { int_vereineid: existing.int_vereineid, var_quelle: 'gymnet', var_typ: type } },
        create: { int_vereineid: existing.int_vereineid, var_quelle: 'gymnet', var_typ: type, var_import_id: identifier },
        update: {},
      });
    }
    for (const key of keys) clubs.set(key, existing.int_vereineid);
    clubs.set(`name:${name.toLocaleLowerCase()}`, existing.int_vereineid);
    return existing.int_vereineid;
  };

  for (const input of data.clubs as ClubInput[]) await resolveClub(input);

  for (const participant of data.participants as ParticipantInput[]) {
    const id = value(participant.id);
    const first = value(participant.firstName);
    const last = value(participant.lastName);
    const date = birthDate(participant.birthDate);
    const gender = genderValue(participant.gender);
    if (!first || !last) throw new GymnetIdentityError('Ein Teilnehmer im Import hat keinen vollständigen Namen.');
    const clubName = value(participant.club);
    const clubId = value(participant.clubId);
    const clubCode = value(participant.clubCode);
    const mappedClubs = [
      clubs.get(`id:${clubId}`), clubs.get(`code:${clubCode}`), clubs.get(`name:${clubName.toLocaleLowerCase()}`),
    ].filter((club): club is number => club !== undefined);
    if (new Set(mappedClubs).size > 1) throw new GymnetIdentityError(`Vereinsangaben für ${first} ${last} sind widersprüchlich.`);
    const resolvedClubId = mappedClubs[0] || (clubName ? await resolveClub({ name: clubName, id: clubId, code: clubCode }) : undefined);
    if (!resolvedClubId) throw new GymnetIdentityError(`Kein eindeutiger Verein für ${first} ${last} gefunden.`);
    const club = await tx.tfx_vereine.findUniqueOrThrow({ where: { int_vereineid: resolvedClubId }, select: { var_name: true } });
    if (id) {
      const signature = JSON.stringify([first, last, date?.toISOString() ?? '', gender, clubId, clubCode, clubName]);
      const previous = seenPersons.get(id);
      if (previous && previous !== signature) throw new GymnetIdentityError(`Widersprüchliche Daten für Personenkennung ${id}.`);
      seenPersons.set(id, signature);
    }
    let existing = id ? await tx.tfx_teilnehmer.findUnique({ where: { var_gymnet_id: id }, include: { tfx_vereine: true } }) : null;
    if (!existing) {
      const candidates = await tx.tfx_teilnehmer.findMany({
        where: {
          var_vorname: { equals: first, mode: 'insensitive' },
          var_nachname: { equals: last, mode: 'insensitive' },
          ...(id ? { var_gymnet_id: null } : {}),
        },
        include: { tfx_vereine: true },
      });
      const matches = candidates.filter(candidate => !date || !candidate.dat_geburtstag
        || candidate.dat_geburtstag.getTime() === date.getTime()
        || (candidate.bool_nur_jahr && candidate.dat_geburtstag.getUTCFullYear() === date.getUTCFullYear()));
      if (matches.length > 1 || (candidates.length && !matches.length)) {
        throw new GymnetIdentityError(`Teilnehmer ${first} ${last} ist nicht eindeutig zuordenbar.`);
      }
      existing = matches[0] ?? null;
    }
    if (existing) {
      counts.participants.updated++;
      const label = `${existing.var_vorname || ''} ${existing.var_nachname || ''}`.trim();
      recordChange(changes, 'participant', existing.int_teilnehmerid, label, 'firstName', existing.var_vorname, first);
      recordChange(changes, 'participant', existing.int_teilnehmerid, label, 'lastName', existing.var_nachname, last);
      recordChange(changes, 'participant', existing.int_teilnehmerid, label, 'birthDate',
        existing.dat_geburtstag
          ? existing.bool_nur_jahr ? String(existing.dat_geburtstag.getUTCFullYear()) : existing.dat_geburtstag.toISOString().slice(0, 10)
          : null,
        date?.toISOString().slice(0, 10) ?? null);
      if (existing.int_vereineid !== resolvedClubId) {
        recordChange(changes, 'participant', existing.int_teilnehmerid, label, 'club',
          `${existing.tfx_vereine.var_name || ''} (#${existing.int_vereineid})`,
          `${club.var_name || ''}${clubId ? ` (verID ${clubId})` : clubCode ? ` (verDTBKennung ${clubCode})` : ''}`);
      }
      if (gender !== null) recordChange(changes, 'participant', existing.int_teilnehmerid, label, 'gender', String(existing.int_geschlecht), String(gender));
      const updated = await tx.tfx_teilnehmer.update({ where: { int_teilnehmerid: existing.int_teilnehmerid }, data: {
        ...(id ? { var_gymnet_id: id } : {}),
        var_vorname: first, var_nachname: last, int_vereineid: resolvedClubId,
        ...(date ? { dat_geburtstag: date, bool_nur_jahr: false } : {}), ...(gender !== null ? { int_geschlecht: gender } : {}),
      } });
      participant._resolvedParticipantId = updated.int_teilnehmerid;
    } else {
      if (gender === null) throw new GymnetIdentityError(`Geschlecht für ${first} ${last} fehlt.`);
      const created = await tx.tfx_teilnehmer.create({ data: {
        var_gymnet_id: id || null, var_vorname: first, var_nachname: last,
        dat_geburtstag: date, bool_nur_jahr: !date, int_vereineid: resolvedClubId, int_geschlecht: gender,
      } });
      participant._resolvedParticipantId = created.int_teilnehmerid;
      counts.participants.inserted++;
    }
    participant._resolvedClubId = resolvedClubId;
  }
  for (const team of data.teams) {
    const mappedClubs = [
      clubs.get(`id:${value(team.clubId)}`), clubs.get(`code:${value(team.clubCode)}`),
      clubs.get(`name:${team.clubName.trim().toLocaleLowerCase()}`),
    ].filter((club): club is number => club !== undefined);
    if (new Set(mappedClubs).size > 1) {
      throw new GymnetIdentityError(`Vereinsangaben für Mannschaft ${team.clubName} sind widersprüchlich.`);
    }
    const clubId = mappedClubs[0];
    if (!clubId) throw new GymnetIdentityError(`Kein eindeutiger Verein für Mannschaft ${team.clubName} gefunden.`);
    team._resolvedClubId = clubId;
    for (const member of team.participants) {
      const candidates = (data.participants as ParticipantInput[]).filter(person =>
        person._resolvedClubId === clubId &&
        (value(member.id) ? value(person.id) === value(member.id)
          : value(person.firstName).toLocaleLowerCase() === value(member.firstName).toLocaleLowerCase()
            && value(person.lastName).toLocaleLowerCase() === value(member.lastName).toLocaleLowerCase()
            && (!member.birthDate || value(person.birthDate) === value(member.birthDate))));
      const ids = [...new Set(candidates.map(candidate => candidate._resolvedParticipantId).filter((id): id is number => id !== undefined))];
      if (ids.length !== 1) throw new GymnetIdentityError(`Mannschaftsmitglied ${member.firstName} ${member.lastName} ist nicht eindeutig.`);
      member._resolvedParticipantId = ids[0];
    }
  }
  return { changes, counts };
}
