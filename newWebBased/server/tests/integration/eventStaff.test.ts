import express from 'express';
import request from 'supertest';
import * as XLSX from 'xlsx';
import prisma from '../../src/lib/prisma';
import eventStaff from '../../src/routes/eventStaff';
import persons from '../../src/routes/persons';

const app = express();
app.use(express.json());
app.use('/event-staff', eventStaff);
app.use('/persons', persons);

function workbook(rows: Array<Record<string, unknown>>) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Tabelle1');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx', cellDates: true }) as Buffer;
}

const row = {
  waID: '190', waNr: '22', waBezeichnung: 'Kampfrichter', Kategorie: 'Kampfgericht',
  verID: '000301', verDTBKennung: '00099', verKurzname: 'Staff Test Club',
  BuchungsID: 'A', perID: '000100', perName: 'Alpha', perVorname: 'Alex',
  perGeburt: new Date('1991-04-03T00:00:00Z'), perGeschlecht: 'm', perStrasse: 'Teststrasse',
  perHaus: '1', perPLZ: '01234', perOrt: 'Teststadt', perLand: 'DE',
  perTelefon: '', perEmail: '', Lizenzen: 'C',
};

describe('event staff', () => {
  let eventId: number;
  let otherEventId: number;
  let clubId: number;
  let otherClubId: number;
  let regionId: number;
  let associationId: number;
  let countryId: number;
  let personId: number;

  beforeAll(async () => {
    const country = await prisma.tfx_laender.create({ data: { var_name: 'Staff test country' } });
    countryId = country.int_laenderid;
    const association = await prisma.tfx_verbaende.create({ data: { int_laenderid: countryId, var_name: 'Staff test association' } });
    associationId = association.int_verbaendeid;
    const region = await prisma.tfx_gaue.create({ data: { int_verbaendeid: associationId, var_name: 'Staff test region' } });
    regionId = region.int_gaueid;
    const club = await prisma.tfx_vereine.create({ data: { int_gaueid: regionId, var_name: 'Staff Test Club' } });
    clubId = club.int_vereineid;
    const otherClub = await prisma.tfx_vereine.create({ data: { int_gaueid: regionId, var_name: 'Other Staff Club' } });
    otherClubId = otherClub.int_vereineid;
    await prisma.tfx_vereine_import_ids.createMany({ data: [
      { int_vereineid: clubId, var_quelle: 'gymnet', var_typ: 'verID', var_import_id: '000301' },
      { int_vereineid: clubId, var_quelle: 'gymnet', var_typ: 'verDTBKennung', var_import_id: '00099' },
    ] });
    const eventData = { var_name: 'Staff test event', dat_von: new Date('2026-01-01'), dat_bis: new Date('2026-01-01') };
    eventId = (await prisma.tfx_veranstaltungen.create({ data: eventData })).int_veranstaltungenid;
    otherEventId = (await prisma.tfx_veranstaltungen.create({ data: eventData })).int_veranstaltungenid;
    personId = (await prisma.tfx_personen.create({ data: {
      var_vorname: ' Alex ', var_nachname: 'Alpha', int_vereineid: clubId, var_email: 'preserve@example.test',
    } })).int_personenid;
  });

  afterAll(async () => {
    await prisma.tfx_veranstaltungen_mitarbeiter_aufgaben.deleteMany({
      where: { tfx_mitarbeiter: { int_veranstaltungenid: { in: [eventId, otherEventId] } } },
    });
    await prisma.tfx_veranstaltungen_mitarbeiter.deleteMany({ where: { int_veranstaltungenid: { in: [eventId, otherEventId] } } });
    await prisma.tfx_personen.deleteMany({ where: { int_vereineid: { in: [clubId, otherClubId] } } });
    await prisma.tfx_veranstaltungen.deleteMany({ where: { int_veranstaltungenid: { in: [eventId, otherEventId] } } });
    await prisma.tfx_vereine_import_ids.deleteMany({ where: { int_vereineid: { in: [clubId, otherClubId] } } });
    await prisma.tfx_vereine.deleteMany({ where: { int_vereineid: { in: [clubId, otherClubId] } } });
    await prisma.tfx_gaue.delete({ where: { int_gaueid: regionId } });
    await prisma.tfx_verbaende.delete({ where: { int_verbaendeid: associationId } });
    await prisma.tfx_laender.delete({ where: { int_laenderid: countryId } });
    await prisma.$disconnect();
  });

  it('requires manual matching, then imports, repeats safely and retains multiple tasks', async () => {
    await request(app).post(`/event-staff/${eventId}/import`).attach('file', workbook([row]), 'staff.xlsx').expect(409);
    await request(app).put(`/persons/${personId}`).send({ var_gymnet_id: '000100' }).expect(200);
    const rows = [row, { ...row, waID: '191', waBezeichnung: 'Helfer', BuchungsID: 'B' }];
    await request(app).post(`/event-staff/${eventId}/import`).attach('file', workbook(rows), 'staff.xlsx').expect(200);
    await request(app).post(`/event-staff/${eventId}/import`).attach('file', workbook(rows), 'staff.xlsx').expect(200);
    const staff = await request(app).get(`/event-staff/${eventId}`).expect(200);
    expect(staff.body.staff).toHaveLength(1);
    expect(staff.body.staff[0].int_personenid).toBe(personId);
    expect(staff.body.staff[0].tfx_aufgaben.map((task: { var_bezeichnung: string }) => task.var_bezeichnung).sort()).toEqual(['Helfer', 'Kampfrichter']);
    const person = await prisma.tfx_personen.findUniqueOrThrow({ where: { int_personenid: personId } });
    expect(person.var_gymnet_id).toBe('000100');
    expect(person.var_email).toBe('preserve@example.test');
    expect(person.var_plz).toBe('01234');
    expect(person.dat_geburtstag?.toISOString().slice(0, 10)).toBe('1991-04-03');
  });

  it('rejects missing IDs and rolls back all rows on a club conflict', async () => {
    await request(app).post(`/event-staff/${otherEventId}/import`)
      .attach('file', workbook([{ ...row, perID: '' }]), 'staff.xlsx').expect(400);
    await request(app).post(`/event-staff/${otherEventId}/import`)
      .attach('file', workbook([row, { ...row, perID: '000200', perName: 'Beta', verID: 'unmapped' }]), 'staff.xlsx').expect(409);
    const staff = await request(app).get(`/event-staff/${otherEventId}`).expect(200);
    expect(staff.body.staff).toHaveLength(0);
    expect(await prisma.tfx_personen.findUnique({ where: { var_gymnet_id: '000200' } })).toBeNull();
    await prisma.tfx_vereine_import_ids.create({ data: { int_vereineid: otherClubId, var_quelle: 'gymnet', var_typ: 'verID', var_import_id: '000301' } });
    await request(app).post(`/event-staff/${otherEventId}/import`).attach('file', workbook([row]), 'staff.xlsx').expect(409);
    await prisma.tfx_vereine_import_ids.deleteMany({ where: { int_vereineid: otherClubId } });
  });

  it('manages event assignments independently and protects assigned persons', async () => {
    const created = await request(app).post(`/event-staff/${otherEventId}`).send({ personId, task: 'Helfer' }).expect(201);
    const staffId = created.body.staff.int_veranstaltungen_mitarbeiterid;
    await request(app).post(`/event-staff/${otherEventId}`).send({ personId }).expect(409);
    await request(app).put(`/event-staff/${eventId}/${staffId}`).send({ task: 'Other' }).expect(404);
    await request(app).put(`/event-staff/${otherEventId}/${staffId}`).send({ task: 'Leitung' }).expect(200);
    await request(app).delete(`/persons/${personId}`).expect(409);
    await request(app).delete(`/event-staff/${otherEventId}/${staffId}`).expect(200);
    expect((await request(app).get(`/event-staff/${eventId}`).expect(200)).body.staff).toHaveLength(1);
    expect(await prisma.tfx_personen.findUnique({ where: { int_personenid: personId } })).not.toBeNull();
  });

  it('rejects duplicate person IDs', async () => {
    await request(app).post('/persons').send({ var_vorname: 'Other', var_nachname: 'Person', var_gymnet_id: '000100' }).expect(409);
  });

  it('creates new people and reuses their IDs across events', async () => {
    const newRow = { ...row, perID: '000200', perName: 'Beta', perVorname: 'Bailey' };
    await request(app).post(`/event-staff/${eventId}/import`).attach('file', workbook([newRow]), 'staff.xlsx').expect(200);
    await request(app).post(`/event-staff/${otherEventId}/import`).attach('file', workbook([newRow]), 'staff.xlsx').expect(200);
    const person = await prisma.tfx_personen.findUniqueOrThrow({ where: { var_gymnet_id: '000200' } });
    expect(person).toMatchObject({ int_vereineid: clubId, var_geschlecht: 'm', var_land: 'DE' });
    expect(await prisma.tfx_veranstaltungen_mitarbeiter.count({ where: { int_personenid: person.int_personenid } })).toBe(2);
  });

  it('validates and saves imported person fields through the person API', async () => {
    await request(app).put(`/persons/${personId}`).send({
      dat_geburtstag: '2023-02-30', var_geschlecht: 'w', var_land: 'DE',
    }).expect(400);
    await request(app).put(`/persons/${personId}`).send({
      dat_geburtstag: '2000-02-29', var_geschlecht: 'w', var_land: 'DE',
    }).expect(200);
    const response = await request(app).get(`/persons/${personId}`).expect(200);
    expect(response.body).toMatchObject({
      dat_geburtstag: '2000-02-29T00:00:00.000Z', var_geschlecht: 'w', var_land: 'DE',
    });
  });
});
