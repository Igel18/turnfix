import prisma from '../../src/lib/prisma';
import { GymnetIdentityError, resolveGymnetIdentities } from '../../src/utils/gymnetIdentityImport';
import { extractAllData, parseXmlAsync } from '../../src/utils/gymnetXmlParser';
import express from 'express';
import request from 'supertest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import gymnetImport from '../../src/routes/gymnetImport';

const app = express();
app.use('/events', gymnetImport);

const xml = (clubName: string, lastName: string, birth: string) => `<?xml version="1.0"?>
<Wettkämpfe><Wettkampf><waID>1</waID><waNr>1</waNr><waBezeichnung>Test</waBezeichnung>
<Mannschaften><Mannschaft><etID>99</etID><verID>00042</verID><verDTBKennung>00007</verDTBKennung>
<verKurzname>${clubName}</verKurzname><Teilnehmer><TN><espID>999</espID><perID>0001</perID>
<perVorname>Alex</perVorname><perName>${lastName}</perName><perGeburt>${birth}</perGeburt><perGeschlecht>2</perGeschlecht>
</TN></Teilnehmer></Mannschaft></Mannschaften></Wettkampf></Wettkämpfe>`;
const parse = async (content: string) => extractAllData(await parseXmlAsync(content, {
  explicitArray: false, ignoreAttrs: false, mergeAttrs: true,
}));

describe('GymNet identity import', () => {
  let clubId: number;
  let participantId: number;
  let regionId: number;
  let associationId: number;
  let countryId: number;
  let eventId: number | undefined;
  let testDirectory: string;
  let originalDirectory: string;

  beforeAll(async () => {
    originalDirectory = process.cwd();
    testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'gymnet-identity-'));
    process.chdir(testDirectory);
    countryId = (await prisma.tfx_laender.create({ data: { var_name: 'Identity country' } })).int_laenderid;
    associationId = (await prisma.tfx_verbaende.create({ data: { int_laenderid: countryId, var_name: 'Identity association' } })).int_verbaendeid;
    regionId = (await prisma.tfx_gaue.create({ data: { int_gaueid: 910001, int_verbaendeid: associationId, var_name: 'Identity region' } })).int_gaueid;
    clubId = (await prisma.tfx_vereine.create({ data: { int_gaueid: regionId, var_name: 'Identity Club' } })).int_vereineid;
    participantId = (await prisma.tfx_teilnehmer.create({ data: {
      int_vereineid: clubId, var_vorname: 'Alex', var_nachname: 'Original',
      dat_geburtstag: new Date('2010-03-15T00:00:00Z'), bool_nur_jahr: false, int_geschlecht: 2,
    } })).int_teilnehmerid;
  });

  afterAll(async () => {
    try {
      if (eventId) {
        await prisma.tfx_wertungen.deleteMany({ where: { tfx_wettkaempfe: { int_veranstaltungenid: eventId } } });
        await prisma.tfx_wettkaempfe_x_disziplinen.deleteMany({ where: { tfx_wettkaempfe: { int_veranstaltungenid: eventId } } });
        await prisma.tfx_wettkaempfe.deleteMany({ where: { int_veranstaltungenid: eventId } });
        await prisma.tfx_veranstaltungen.delete({ where: { int_veranstaltungenid: eventId } });
      }
      await prisma.tfx_vereine_import_ids.deleteMany({ where: { int_vereineid: clubId } });
      await prisma.tfx_teilnehmer.deleteMany({ where: { int_vereineid: clubId } });
      await prisma.tfx_vereine.delete({ where: { int_vereineid: clubId } });
      await prisma.tfx_gaue.delete({ where: { int_gaueid: regionId } });
      await prisma.tfx_verbaende.delete({ where: { int_verbaendeid: associationId } });
      await prisma.tfx_laender.delete({ where: { int_laenderid: countryId } });
    } finally {
      await prisma.$disconnect();
      process.chdir(originalDirectory);
      fs.rmSync(testDirectory, { recursive: true, force: true });
    }
  });

  it('matches existing records and stores leading-zero identifiers', async () => {
    const data = await parse(xml('Identity Club', 'Original', '15.03.2010'));
    const result = await prisma.$transaction(tx => resolveGymnetIdentities(tx, data));
    expect(result.changes).toEqual([]);
    expect(await prisma.tfx_teilnehmer.findUnique({ where: { var_gymnet_id: '0001' } }))
      .toMatchObject({ int_teilnehmerid: participantId, int_vereineid: clubId });
    expect(await prisma.tfx_vereine_import_ids.findMany({ where: { int_vereineid: clubId }, orderBy: { var_typ: 'asc' } }))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ var_typ: 'verID', var_import_id: '00042' }),
        expect.objectContaining({ var_typ: 'verDTBKennung', var_import_id: '00007' }),
      ]));
    expect(data.participants.every(person => person.id === '0001' && person._resolvedParticipantId === participantId)).toBe(true);
  });

  it('does not mistake an event-registration ID for a missing person ID', async () => {
    const data = await parse(xml('Identity Club', 'Original', '15.03.2010').replace('<perID>0001</perID>', ''));
    expect(data.participants.every(person => !person.id)).toBe(true);
    expect(data.clubs).toEqual(expect.arrayContaining([expect.objectContaining({ id: '00042', code: '00007' })]));
  });

  it('detects changed values and rolls them back when confirmation is required', async () => {
    const data = await parse(xml('Renamed Club', 'Changed', '16.03.2010'));
    let changes: Awaited<ReturnType<typeof resolveGymnetIdentities>>['changes'] = [];
    await expect(prisma.$transaction(async tx => {
      changes = (await resolveGymnetIdentities(tx, data)).changes;
      throw new Error('confirmation required');
    })).rejects.toThrow('confirmation required');
    expect(changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'club', field: 'name', before: 'Identity Club', after: 'Renamed Club' }),
      expect.objectContaining({ kind: 'participant', field: 'lastName', before: 'Original', after: 'Changed' }),
      expect.objectContaining({ kind: 'participant', field: 'birthDate', before: '2010-03-15', after: '2010-03-16' }),
    ]));
    expect(await prisma.tfx_vereine.findUnique({ where: { int_vereineid: clubId } })).toMatchObject({ var_name: 'Identity Club' });
    expect(await prisma.tfx_teilnehmer.findUnique({ where: { int_teilnehmerid: participantId } })).toMatchObject({ var_nachname: 'Original' });
    const confirmed = await prisma.$transaction(tx => resolveGymnetIdentities(tx, data));
    expect(confirmed.changes).toEqual(changes);
    expect(await prisma.tfx_teilnehmer.findUnique({ where: { int_teilnehmerid: participantId } })).toMatchObject({ var_nachname: 'Changed' });
  });

  it('rejects conflicting club identifiers rather than merging clubs', async () => {
    const data = await parse(xml('Renamed Club', 'Changed', '16.03.2010'));
    data.clubs[0].code = 'different';
    await expect(prisma.$transaction(tx => resolveGymnetIdentities(tx, data))).rejects.toBeInstanceOf(GymnetIdentityError);
  });

  it('creates no event or changes before approval, and imports only the confirmed snapshot', async () => {
    const body = Buffer.from(xml('Renamed Club', 'Final', '16.03.2010'));
    const send = (approved?: string) => {
      const call = request(app).post('/events/import-gymnet')
        .field('eventName', 'Identity test event')
        .field('startDate', '2026-01-01').field('endDate', '2026-01-01')
        .attach('files', body, 'identity.xml');
      return approved ? call.field('approvedChanges', approved) : call;
    };
    const preview = await send().expect(409);
    expect(preview.body.code).toBe('CONFIRM_IDENTITY_CHANGES');
    expect(preview.body.changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'lastName', before: 'Changed', after: 'Final' }),
    ]));
    expect(await prisma.tfx_veranstaltungen.count({ where: { var_name: 'Identity test event' } })).toBe(0);
    expect(await prisma.tfx_teilnehmer.findUnique({ where: { int_teilnehmerid: participantId } })).toMatchObject({ var_nachname: 'Changed' });
    await prisma.tfx_teilnehmer.update({ where: { int_teilnehmerid: participantId }, data: { var_nachname: 'Changed again' } });
    const stale = await send(JSON.stringify(preview.body.changes)).expect(409);
    expect(stale.body.changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'lastName', before: 'Changed again', after: 'Final' }),
    ]));
    expect(await prisma.tfx_veranstaltungen.count({ where: { var_name: 'Identity test event' } })).toBe(0);
    const result = await send(JSON.stringify(stale.body.changes)).expect(200);
    eventId = result.body.createdEvent.id;
    expect(await prisma.tfx_teilnehmer.findUnique({ where: { int_teilnehmerid: participantId } })).toMatchObject({ var_nachname: 'Final' });
    expect(await prisma.tfx_wertungen.count({ where: {
      int_teilnehmerid: participantId, tfx_wettkaempfe: { int_veranstaltungenid: eventId },
    } })).toBe(1);
  });

  it('refuses ambiguous same-name athletes rather than guessing', async () => {
    await prisma.tfx_teilnehmer.createMany({ data: [1, 2].map(() => ({
      int_vereineid: clubId, var_vorname: 'Alex', var_nachname: 'Twin',
      dat_geburtstag: new Date('2010-03-15T00:00:00Z'), int_geschlecht: 2,
    })) });
    const data = await parse(xml('Renamed Club', 'Twin', '15.03.2010').replace('<perID>0001</perID>', '<perID>other</perID>'));
    await expect(prisma.$transaction(tx => resolveGymnetIdentities(tx, data))).rejects.toThrow('nicht eindeutig');
    expect(await prisma.tfx_teilnehmer.findUnique({ where: { var_gymnet_id: 'other' } })).toBeNull();
  });

  it('matches an existing year-only date and requests confirmation for the full date', async () => {
    const athlete = await prisma.tfx_teilnehmer.create({ data: {
      int_vereineid: clubId, var_vorname: 'Alex', var_nachname: 'YearOnly',
      dat_geburtstag: new Date('2012-01-01T00:00:00Z'), bool_nur_jahr: true, int_geschlecht: 2,
    } });
    const data = await parse(xml('Renamed Club', 'YearOnly', '15.03.2012').replace('<perID>0001</perID>', '<perID>year</perID>'));
    await expect(prisma.$transaction(async tx => {
      const { changes } = await resolveGymnetIdentities(tx, data);
      expect(changes).toContainEqual(expect.objectContaining({
        id: athlete.int_teilnehmerid, field: 'birthDate', before: '2012', after: '2012-03-15',
      }));
      throw new Error('test rollback');
    })).rejects.toThrow('test rollback');
  });

  it('requests confirmation for a club change even when both clubs have the same name', async () => {
    const data = await parse(xml('Renamed Club', 'Final', '16.03.2010')
      .replace('<verID>00042</verID>', '<verID>00043</verID>')
      .replace('<verDTBKennung>00007</verDTBKennung>', '<verDTBKennung>00008</verDTBKennung>'));
    await expect(prisma.$transaction(async tx => {
      const other = await tx.tfx_vereine.create({ data: { int_gaueid: regionId, var_name: 'Renamed Club' } });
      await tx.tfx_vereine_import_ids.createMany({ data: [
        { int_vereineid: other.int_vereineid, var_quelle: 'gymnet', var_typ: 'verID', var_import_id: '00043' },
        { int_vereineid: other.int_vereineid, var_quelle: 'gymnet', var_typ: 'verDTBKennung', var_import_id: '00008' },
      ] });
      const { changes } = await resolveGymnetIdentities(tx, data);
      expect(changes).toContainEqual(expect.objectContaining({
        id: participantId, field: 'club', before: `Renamed Club (#${clubId})`, after: 'Renamed Club (verID 00043)',
      }));
      throw new Error('test rollback');
    })).rejects.toThrow('test rollback');
  });

  it('rejects contradictory club identifiers for a team', async () => {
    const data = await parse(xml('Renamed Club', 'Final', '16.03.2010'));
    data.clubs.push({ name: 'Other club', id: '00043', code: '00008' });
    data.teams.push({
      clubName: 'Renamed Club', clubId: '00042', clubCode: '00008', competitionNumber: '1', participants: [],
    });
    await expect(prisma.$transaction(async tx => {
      await tx.tfx_vereine.create({ data: { int_gaueid: regionId, var_name: 'Other club' } });
      await resolveGymnetIdentities(tx, data);
    })).rejects.toThrow('Vereinsangaben für Mannschaft');
  });

  it('preserves the correct member IDs for team competitions', async () => {
    const fixture = fs.readFileSync(path.resolve(__dirname, '../fixtures/team-import-test.xml'), 'utf8');
    const data = await parse(fixture);
    await expect(prisma.$transaction(async tx => {
      await resolveGymnetIdentities(tx, data);
      expect(data.teams.length).toBeGreaterThan(0);
      for (const team of data.teams) {
        expect(team._resolvedClubId).toBeDefined();
        for (const member of team.participants) {
          expect(member._resolvedParticipantId).toBeDefined();
          expect(data.participants.some(person =>
            person.id === member.id && person._resolvedParticipantId === member._resolvedParticipantId)).toBe(true);
        }
      }
      throw new Error('test rollback');
    })).rejects.toThrow('test rollback');
  });
});
