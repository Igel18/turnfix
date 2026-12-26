import express from 'express';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { Client } from 'pg';
import squadRoutes from '../../src/routes/squadManagement';
import { TestUtils } from '../utils/testUtils';

const app = express();
app.use(express.json());
app.use('/api/squad-management', squadRoutes);

describe('Persistent event squads', () => {
  let prisma: PrismaClient;
  let eventId: number;

  beforeAll(() => { prisma = TestUtils.getPrisma(); });
  beforeEach(async () => {
    const event = await TestUtils.createTestEvent();
    eventId = event.int_veranstaltungenid;
  });
  afterEach(async () => {
    await prisma.tfx_riegen_x_disziplinen.deleteMany({ where: { int_veranstaltungenid: eventId } });
    await prisma.tfx_riegen.deleteMany({ where: { int_veranstaltungenid: eventId } });
    await TestUtils.cleanupCreatedRecords();
  });
  afterAll(async () => {
    await TestUtils.cleanup();
    await TestUtils.disconnect();
  });

  it('stores an empty squad with its properties and reads it back', async () => {
    const area = await prisma.tfx_bereiche.findFirstOrThrow();
    const properties = { number: 3, areaId: area.int_bereicheid, backgroundColor: '#ff0202', textColor: '#ffffff' };
    await request(app).post('/api/squad-management/create').send({ eventId, name: 'gelb', ...properties }).expect(201);
    await request(app).post('/api/squad-management/create').send({ eventId, name: 'gelb' }).expect(400);

    const stored = await prisma.tfx_riegen.findUniqueOrThrow({
      where: { int_veranstaltungenid_var_name: { int_veranstaltungenid: eventId, var_name: 'gelb' } }
    });
    expect(stored).toMatchObject({ int_nummer: 3, int_bereicheid: area.int_bereicheid, var_hintergrundfarbe: '#ff0202', var_schriftfarbe: '#ffffff' });
    const response = await request(app).get(`/api/squad-management?eventId=${eventId}`).expect(200);
    expect(response.body.squads).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'gelb', participantCount: 0, isVirtual: false, ...properties })
    ]));
  });

  it('accepts names up to 100 characters and rejects longer names', async () => {
    const name = 'R'.repeat(100);
    await request(app).post('/api/squad-management/create').send({ eventId, name }).expect(201);
    await request(app).post('/api/squad-management/create').send({ eventId, name: `${name}x` }).expect(400);
    const response = await request(app).get(`/api/squad-management?eventId=${eventId}`).expect(200);
    expect(response.body.squads).toEqual(expect.arrayContaining([expect.objectContaining({ name })]));
  });

  it('does not list a participant in the squad named Unassigned as available', async () => {
    const competition = await TestUtils.createTestCompetition({ int_veranstaltungenid: eventId });
    const club = await prisma.tfx_vereine.findFirstOrThrow();
    const participant = await TestUtils.createTestParticipant({ clubId: club.int_vereineid });
    const status = await prisma.tfx_status.findFirstOrThrow();
    await prisma.tfx_wertungen.create({
      data: {
        int_wettkaempfeid: competition.int_wettkaempfeid,
        int_teilnehmerid: participant.int_teilnehmerid,
        int_statusid: status.int_statusid,
        var_riege: 'Unassigned',
      },
    });

    const response = await request(app).get('/api/squad-management/available-participants')
      .query({ eventId }).expect(200);
    expect(response.body.participants).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: participant.int_teilnehmerid }),
    ]));
  });

  it('renames device assignments and blocks deletion while they exist', async () => {
    await request(app).post('/api/squad-management/create').send({ eventId, name: 'rot' }).expect(201);
    const discipline = await prisma.tfx_disziplinen.findFirstOrThrow();
    const status = await prisma.tfx_status.findFirstOrThrow();
    await prisma.tfx_riegen_x_disziplinen.create({
      data: { int_veranstaltungenid: eventId, int_disziplinenid: discipline.int_disziplinenid, int_statusid: status.int_statusid, var_riege: 'rot' }
    });

    await request(app).put('/api/squad-management/update')
      .send({ eventId, oldSquadName: 'rot', newSquadName: 'blau', backgroundColor: '#123456' }).expect(200);
    expect(await prisma.tfx_riegen_x_disziplinen.count({ where: { int_veranstaltungenid: eventId, var_riege: 'blau' } })).toBe(1);
    await request(app).delete(`/api/squad-management/delete?eventId=${eventId}&squadName=blau`).expect(409);
    expect(await prisma.tfx_riegen.count({ where: { int_veranstaltungenid: eventId, var_name: 'blau' } })).toBe(1);
    await prisma.tfx_riegen_x_disziplinen.deleteMany({ where: { int_veranstaltungenid: eventId } });
    await request(app).delete(`/api/squad-management/delete?eventId=${eventId}&squadName=blau`).expect(200);
  });

  it('serializes device assignment with a squad deletion lock', async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl || !new URL(databaseUrl).pathname.startsWith('/turnfix_test_')) {
      throw new Error('Squad locking test requires an isolated test database');
    }
    await request(app).post('/api/squad-management/create').send({ eventId, name: 'rot' }).expect(201);
    const discipline = await prisma.tfx_disziplinen.findFirstOrThrow();
    const status = await prisma.tfx_status.findFirstOrThrow();
    const locker = new Client({ connectionString: databaseUrl });
    const writer = new Client({ connectionString: databaseUrl });
    await locker.connect();
    await writer.connect();
    try {
      await locker.query('BEGIN');
      await locker.query('SELECT "int_riegenid" FROM "tfx_riegen" WHERE "int_veranstaltungenid" = $1 AND "var_name" = $2 FOR UPDATE', [eventId, 'rot']);
      await writer.query("SET lock_timeout = '200ms'");
      const insert = 'INSERT INTO "tfx_riegen_x_disziplinen" ("int_veranstaltungenid", "int_disziplinenid", "int_statusid", "var_riege") VALUES ($1, $2, $3, $4)';
      const values = [eventId, discipline.int_disziplinenid, status.int_statusid, 'rot'];
      await expect(writer.query(insert, values)).rejects.toMatchObject({ code: '55P03' });
      await locker.query('COMMIT');
      await writer.query(insert, values);
      await request(app).delete(`/api/squad-management/delete?eventId=${eventId}&squadName=rot`).expect(409);
    } finally {
      await locker.query('ROLLBACK');
      await locker.end();
      await writer.end();
    }
  });

  it('does not delete a squad while a concurrent device assignment commits', async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl || !new URL(databaseUrl).pathname.startsWith('/turnfix_test_')) {
      throw new Error('Squad locking test requires an isolated test database');
    }
    await request(app).post('/api/squad-management/create').send({ eventId, name: 'rot' }).expect(201);
    const discipline = await prisma.tfx_disziplinen.findFirstOrThrow();
    const status = await prisma.tfx_status.findFirstOrThrow();
    const writer = new Client({ connectionString: databaseUrl });
    await writer.connect();
    try {
      await writer.query('BEGIN');
      await writer.query(
        'INSERT INTO "tfx_riegen_x_disziplinen" ("int_veranstaltungenid", "int_disziplinenid", "int_statusid", "var_riege") VALUES ($1, $2, $3, $4)',
        [eventId, discipline.int_disziplinenid, status.int_statusid, 'rot']
      );
      let settled = false;
      const deletion = request(app).delete(`/api/squad-management/delete?eventId=${eventId}&squadName=rot`)
        .then(response => { settled = true; return response; });
      await new Promise(resolve => setTimeout(resolve, 200));
      expect(settled).toBe(false);
      await writer.query('COMMIT');
      const response = await deletion;
      expect(response.status).toBe(409);
      expect(['SQUAD_HAS_DEVICES', 'SQUAD_CONCURRENT_CHANGE']).toContain(response.body.code);
      expect(await prisma.tfx_riegen.count({ where: { int_veranstaltungenid: eventId, var_name: 'rot' } })).toBe(1);
      expect(await prisma.tfx_riegen_x_disziplinen.count({ where: { int_veranstaltungenid: eventId, var_riege: 'rot' } })).toBe(1);
    } finally {
      await writer.query('ROLLBACK');
      await writer.end();
    }
  });

  it('rejects a rename to a legacy device-only squad name', async () => {
    await request(app).post('/api/squad-management/create').send({ eventId, name: 'rot' }).expect(201);
    const discipline = await prisma.tfx_disziplinen.findFirstOrThrow();
    const status = await prisma.tfx_status.findFirstOrThrow();
    await prisma.tfx_riegen_x_disziplinen.create({
      data: { int_veranstaltungenid: eventId, int_disziplinenid: discipline.int_disziplinenid, int_statusid: status.int_statusid, var_riege: 'blau' }
    });

    await request(app).put('/api/squad-management/update')
      .send({ eventId, oldSquadName: 'rot', newSquadName: 'blau' }).expect(400);
    expect(await prisma.tfx_riegen.count({ where: { int_veranstaltungenid: eventId, var_name: 'rot' } })).toBe(1);
  });

  it('keeps existing squads and settings during automatic reassignment', async () => {
    await request(app).post('/api/squad-management/create')
      .send({ eventId, name: 'rot', backgroundColor: '#ff0000' }).expect(201);
    const competition = await TestUtils.createTestCompetition({ int_veranstaltungenid: eventId });
    const club = await prisma.tfx_vereine.findFirstOrThrow();
    const participant = await TestUtils.createTestParticipant({ clubId: club.int_vereineid });
    const status = await prisma.tfx_status.findFirstOrThrow();
    await prisma.tfx_wertungen.create({
      data: { int_wettkaempfeid: competition.int_wettkaempfeid, int_teilnehmerid: participant.int_teilnehmerid, int_statusid: status.int_statusid, var_riege: 'rot' }
    });

    await request(app).post('/api/squad-management/auto-assign/apply')
      .send({ eventId, clearExisting: true, squads: [{ name: 'blau', participantIds: [participant.int_teilnehmerid] }] }).expect(200);
    const squads = await request(app).get(`/api/squad-management?eventId=${eventId}`).expect(200);
    expect(squads.body.squads).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'rot', participantCount: 0, backgroundColor: '#ff0000' }),
      expect.objectContaining({ name: 'blau', participantCount: 1 }),
    ]));
  });
});
