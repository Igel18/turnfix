import express from 'express';
import request from 'supertest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import prisma from '../../src/lib/prisma';
import metadataRouter from '../../src/routes/apparatusMetadata';
import attachmentsRouter from '../../src/routes/apparatusAttachments';
import competitionsRouter from '../../src/routes/competitions';
import { attachmentDirectories, lockAttachmentStorage, processPendingAttachmentDeletions } from '../../src/utils/apparatusAttachments';

const app = express();
app.use(express.json());
app.use('/metadata', metadataRouter);
app.use('/attachments', attachmentsRouter);
app.use('/competitions', competitionsRouter);

describe('participant apparatus data', () => {
  const originalCwd = process.cwd();
  let temporaryRoot: string;
  let country: number;
  let association: number;
  let region: number;
  let club: number;
  let sport: number;
  let area: number;
  let event: number;
  let competition: number;
  let participant: number;
  let evaluation: number;
  let firstDiscipline: number;
  let otherDiscipline: number;
  let participantStatus: number;
  let apparatusStatus: number;

  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || !new URL(url).pathname.startsWith('/turnfix_test_')) throw new Error('Requires an isolated test database');
    temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'turnfix-apparatus-'));
    process.chdir(temporaryRoot);
    country = (await prisma.tfx_laender.create({ data: { var_name: 'Apparatus test' } })).int_laenderid;
    association = (await prisma.tfx_verbaende.create({ data: { int_laenderid: country } })).int_verbaendeid;
    region = (await prisma.tfx_gaue.create({ data: { int_verbaendeid: association } })).int_gaueid;
    club = (await prisma.tfx_vereine.create({ data: { int_gaueid: region } })).int_vereineid;
    sport = (await prisma.tfx_sport.create({ data: { var_name: 'Apparatus test' } })).int_sportid;
    area = (await prisma.tfx_bereiche.create({ data: { var_name: 'Apparatus test' } })).int_bereicheid;
    firstDiscipline = (await prisma.tfx_disziplinen.create({ data: { int_sportid: sport, var_name: 'A' } })).int_disziplinenid;
    otherDiscipline = (await prisma.tfx_disziplinen.create({ data: { int_sportid: sport, var_name: 'B' } })).int_disziplinenid;
    const date = new Date('2026-01-01');
    event = (await prisma.tfx_veranstaltungen.create({ data: { dat_von: date, dat_bis: date } })).int_veranstaltungenid;
    competition = (await prisma.tfx_wettkaempfe.create({
      data: { int_veranstaltungenid: event, int_bereicheid: area, yer_von: 2000 },
    })).int_wettkaempfeid;
    await prisma.tfx_wettkaempfe_x_disziplinen.create({ data: { int_wettkaempfeid: competition, int_disziplinenid: firstDiscipline } });
    participantStatus = (await prisma.tfx_status.create({ data: { var_name: 'Participant' } })).int_statusid;
    apparatusStatus = (await prisma.tfx_status.create({ data: { var_name: 'Apparatus' } })).int_statusid;
    participant = (await prisma.tfx_teilnehmer.create({ data: { int_vereineid: club, int_geschlecht: 1 } })).int_teilnehmerid;
    evaluation = (await prisma.tfx_wertungen.create({
      data: { int_wettkaempfeid: competition, int_teilnehmerid: participant, int_statusid: participantStatus },
    })).int_wertungenid;
  });

  afterAll(async () => {
    try {
      if (evaluation) await prisma.tfx_wertungen.deleteMany({ where: { int_wertungenid: evaluation } });
      await processPendingAttachmentDeletions();
      if (competition) await prisma.tfx_wettkaempfe_x_disziplinen.deleteMany({ where: { int_wettkaempfeid: competition } });
      if (competition) await prisma.tfx_wettkaempfe.deleteMany({ where: { int_wettkaempfeid: competition } });
      if (event) await prisma.tfx_veranstaltungen.deleteMany({ where: { int_veranstaltungenid: event } });
      if (participant) await prisma.tfx_teilnehmer.deleteMany({ where: { int_teilnehmerid: participant } });
      if (firstDiscipline) await prisma.tfx_disziplinen.deleteMany({ where: { int_disziplinenid: { in: [firstDiscipline, otherDiscipline] } } });
      if (sport) await prisma.tfx_sport.deleteMany({ where: { int_sportid: sport } });
      if (area) await prisma.tfx_bereiche.deleteMany({ where: { int_bereicheid: area } });
      if (participantStatus) await prisma.tfx_status.deleteMany({ where: { int_statusid: { in: [participantStatus, apparatusStatus] } } });
      if (club) await prisma.tfx_vereine.deleteMany({ where: { int_vereineid: club } });
      if (region) await prisma.tfx_gaue.deleteMany({ where: { int_gaueid: region } });
      if (association) await prisma.tfx_verbaende.deleteMany({ where: { int_verbaendeid: association } });
      if (country) await prisma.tfx_laender.deleteMany({ where: { int_laenderid: country } });
      await prisma.$disconnect();
    } finally {
      process.chdir(originalCwd);
      if (temporaryRoot) await fs.rm(temporaryRoot, { recursive: true, force: true });
    }
  });

  it('stores manual apparatus data independently and rejects stale updates', async () => {
    const url = `/metadata/${evaluation}/${firstDiscipline}`;
    expect((await request(app).get(url).expect(200)).body).toMatchObject({
      statusId: null, exerciseLevel: null, notes: null, version: 0, showExerciseLevel: false,
      exerciseId: null, exerciseOptions: [], selectedExercise: null,
    });
    await request(app).get(`/metadata/${evaluation}/${otherDiscipline}`).expect(404);
    await request(app).put(url).send({ version: 0, statusId: 2147483647 }).expect(400);
    await request(app).put(url).send({ version: 0, exerciseLevel: 'P4' }).expect(409);
    expect((await request(app).put(`/competitions/${competition}`).send({ showExerciseLevel: true }).expect(200)).body.showExerciseLevel).toBe(true);
    const saved = await request(app).put(url).send({ version: 0, statusId: apparatusStatus, exerciseLevel: 'P4', notes: 'Salto' }).expect(200);
    expect(saved.body).toMatchObject({ version: 1, statusId: apparatusStatus, exerciseLevel: 'P4', notes: 'Salto' });
    await request(app).put(url).send({ version: 0, notes: 'stale' }).expect(409);
    const concurrent = await Promise.all([
      request(app).put(url).send({ version: 1, notes: 'first' }),
      request(app).put(url).send({ version: 1, notes: 'second' }),
    ]);
    expect(concurrent.map(response => response.status).sort()).toEqual([200, 409]);
    await prisma.tfx_wertungen_details.create({ data: { int_wertungenid: evaluation, int_disziplinenid: firstDiscipline, rel_leistung: 0 } });
    const latest = (await request(app).get(url).expect(200)).body;
    expect(latest).toMatchObject({ version: 2, statusId: apparatusStatus, exerciseLevel: 'P4' });
    expect((await prisma.tfx_wertungen.findUniqueOrThrow({ where: { int_wertungenid: evaluation } })).int_statusid).toBe(participantStatus);
    await request(app).put(`/competitions/${competition}`).send({ showExerciseLevel: false }).expect(200);
    expect((await request(app).get(url).expect(200)).body).toMatchObject({ showExerciseLevel: false, exerciseLevel: 'P4' });
    await request(app).put(url).send({ version: 2, exerciseLevel: 'P5' }).expect(409);
  });

  it('stores arbitrary attachments privately and queues deletion when their evaluation is deleted', async () => {
    const url = `/attachments/${evaluation}/${firstDiscipline}`;
    const contents = Buffer.from('<script>alert(1)</script>');
    const uploaded = await request(app).post(url).attach('file', contents, 'test.html').expect(201);
    expect((await request(app).get(url).expect(200)).body).toEqual([expect.objectContaining({ name: 'test.html', size: contents.length })]);
    const stored = await prisma.tfx_wertungen_anlagen.findUniqueOrThrow({ where: { int_wertungen_anlagenid: uploaded.body.id } });
    const file = path.join(attachmentDirectories().files, stored.var_speichername);
    expect(await fs.readFile(file)).toEqual(contents);
    const download = await request(app).get(`${url}/${uploaded.body.id}`).expect(200);
    expect(download.headers['content-disposition']).toMatch(/^attachment;/);
    expect(download.headers['content-type']).toMatch(/^application\/octet-stream/);
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    expect(download.body).toEqual(contents);
    await request(app).get(`/attachments/${evaluation}/${otherDiscipline}/${uploaded.body.id}`).expect(404);
    await prisma.tfx_wertungen.delete({ where: { int_wertungenid: evaluation } });
    expect(await fs.readFile(file)).toEqual(contents);
    await processPendingAttachmentDeletions();
    await expect(fs.stat(file)).rejects.toMatchObject({ code: 'ENOENT' });
    evaluation = 0;
  });

  it('accepts 50 MiB and rejects a file one byte larger', async () => {
    evaluation = (await prisma.tfx_wertungen.create({
      data: { int_wettkaempfeid: competition, int_teilnehmerid: participant, int_statusid: participantStatus },
    })).int_wertungenid;
    const url = `/attachments/${evaluation}/${firstDiscipline}`;
    const max = 50 * 1024 * 1024;
    const accepted = await request(app).post(url).attach('file', Buffer.alloc(max), 'limit.bin').expect(201);
    expect(accepted.body.size).toBe(max);
    await request(app).post(url).attach('file', Buffer.alloc(max + 1), 'too-large.bin').expect(413);
    expect((await request(app).get(url).expect(200)).body).toHaveLength(1);
    await request(app).delete(`${url}/${accepted.body.id}`).expect(204);
  }, 90000);

  it('holds attachment deletion while the backup lock is held', async () => {
    const url = `/attachments/${evaluation}/${firstDiscipline}`;
    const uploaded = await request(app).post(url).attach('file', Buffer.from('backup'), 'backup.txt').expect(201);
    let release!: () => void;
    let locked!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const acquired = new Promise<void>(resolve => { locked = resolve; });
    const backup = prisma.$transaction(async tx => { await lockAttachmentStorage(tx); locked(); await gate; }, { timeout: 10000 });
    await acquired;
    let deleted = false;
    const deletion = prisma.tfx_wertungen_anlagen.delete({ where: { int_wertungen_anlagenid: uploaded.body.id } })
      .then(() => { deleted = true; });
    try {
      await new Promise(resolve => setTimeout(resolve, 200));
      expect(deleted).toBe(false);
    } finally {
      release();
      await Promise.all([backup, deletion]);
    }
    await processPendingAttachmentDeletions();
  });
});
