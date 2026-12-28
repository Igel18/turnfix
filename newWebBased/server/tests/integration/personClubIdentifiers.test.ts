import express from 'express';
import request from 'supertest';
import prisma from '../../src/lib/prisma';
import persons from '../../src/routes/persons';
import clubs from '../../src/routes/clubs';

const app = express();
app.use(express.json());
app.use('/persons', persons);
app.use('/clubs', clubs);

describe('person clubs and external club identifiers', () => {
  let clubA: number;
  let clubB: number;
  let personId: number;
  let regionId: number;
  let associationId: number;
  let countryId: number;

  beforeAll(async () => {
    const country = await prisma.tfx_laender.create({ data: { var_name: 'Test country' } });
    countryId = country.int_laenderid;
    const association = await prisma.tfx_verbaende.create({ data: { int_laenderid: countryId, var_name: 'Test association' } });
    associationId = association.int_verbaendeid;
    const region = await prisma.tfx_gaue.create({ data: { int_verbaendeid: associationId, var_name: 'Test region' } });
    regionId = region.int_gaueid;
    const a = await prisma.tfx_vereine.create({ data: { var_name: 'Club A', int_gaueid: regionId } });
    const b = await prisma.tfx_vereine.create({ data: { var_name: 'Club B', int_gaueid: regionId } });
    clubA = a.int_vereineid;
    clubB = b.int_vereineid;
  });

  afterAll(async () => {
    await prisma.tfx_vereine_import_ids.deleteMany({ where: { int_vereineid: { in: [clubA, clubB] } } });
    await prisma.tfx_personen.deleteMany({ where: { int_personenid: personId } });
    await prisma.tfx_vereine.deleteMany({ where: { int_vereineid: { in: [clubA, clubB] } } });
    await prisma.tfx_gaue.delete({ where: { int_gaueid: regionId } });
    await prisma.tfx_verbaende.delete({ where: { int_verbaendeid: associationId } });
    await prisma.tfx_laender.delete({ where: { int_laenderid: countryId } });
    await prisma.$disconnect();
  });

  it('assigns, changes and removes an optional person club without affecting the club contact', async () => {
    const created = await request(app).post('/persons').send({ var_vorname: 'Test', var_nachname: 'Person' }).expect(201);
    personId = created.body.person.int_personenid;
    await prisma.tfx_vereine.update({ where: { int_vereineid: clubA }, data: { int_personenid: personId } });

    await request(app).put(`/persons/${personId}`).send({ int_vereineid: clubB }).expect(200);
    const person = await request(app).get(`/persons/${personId}`).expect(200);
    expect(person.body).toMatchObject({ int_vereineid: clubB, verein_name: 'Club B' });
    const contactClub = await request(app).get(`/clubs/${clubA}`).expect(200);
    expect(contactClub.body.int_personenid).toBe(personId);
    await request(app).delete(`/clubs/${clubB}`).expect(409);
    await request(app).put(`/persons/${personId}`).send({ int_vereineid: 2147483647 }).expect(400);
    await request(app).put(`/persons/${personId}`).send({ int_vereineid: null }).expect(200);
    const cleared = await request(app).get(`/persons/${personId}`).expect(200);
    expect(cleared.body.int_vereineid).toBeNull();
    await prisma.tfx_vereine.update({ where: { int_vereineid: clubA }, data: { int_personenid: null } });
  });

  it('preserves identifiers as strings and reports duplicates without merging clubs', async () => {
    const empty = await request(app).get(`/clubs/${clubA}/import-ids`).expect(200);
    expect(empty.body).toEqual({ verID: '', verDTBKennung: '', conflicts: [] });
    await request(app).put(`/clubs/${clubA}/import-ids`).send({ verID: '00123', verDTBKennung: 'DTB-A' }).expect(200);
    await request(app).put(`/clubs/${clubB}/import-ids`).send({ verID: '00123', verDTBKennung: 'DTB-B' }).expect(200);
    const result = await request(app).get(`/clubs/${clubA}/import-ids`).expect(200);
    expect(result.body).toMatchObject({ verID: '00123', verDTBKennung: 'DTB-A' });
    expect(result.body.conflicts).toEqual([{ type: 'verID', value: '00123', clubId: clubB, clubName: 'Club B' }]);
    await request(app).put(`/clubs/${clubA}/import-ids`).send({ verID: 123, verDTBKennung: '' }).expect(400);
    const unchanged = await request(app).get(`/clubs/${clubA}/import-ids`).expect(200);
    expect(unchanged.body.verID).toBe('00123');
    await request(app).put(`/clubs/${clubA}/import-ids`).send({ verID: '', verDTBKennung: 'DTB-A' }).expect(200);
    const updated = await request(app).get(`/clubs/${clubA}/import-ids`).expect(200);
    expect(updated.body).toMatchObject({ verID: '', verDTBKennung: 'DTB-A', conflicts: [] });
  });
});
