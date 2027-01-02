import express from 'express';
import request from 'supertest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import prisma from '../../src/lib/prisma';
import metadataRouter from '../../src/routes/apparatusMetadata';
import exerciseRouter from '../../src/routes/exerciseCatalog';
import materialRouter from '../../src/routes/exerciseMaterial';
import { attachmentDirectories } from '../../src/utils/apparatusAttachments';
import { importStandardExercises } from '../../src/utils/standardExercisesImport';

const app = express();
app.use(express.json());
app.use('/metadata', metadataRouter);
app.use('/exercise-catalog', exerciseRouter);
app.use('/exercise-catalog', materialRouter);

describe('exercise catalog', () => {
  const originalCwd = process.cwd();
  let temporaryRoot: string;
  let discipline: number;
  let competition: number;
  let evaluation: number;
  let program: number;
  let exercise: number;
  const created: Record<'sportIds' | 'areaIds' | 'eventIds' | 'countryIds' | 'associationIds' | 'regionIds' | 'clubIds' |
    'participantIds' | 'statusIds' | 'disciplineIds' | 'competitionIds', number[]> = {
    sportIds: [], areaIds: [], eventIds: [], countryIds: [], associationIds: [], regionIds: [], clubIds: [],
    participantIds: [], statusIds: [], disciplineIds: [], competitionIds: [],
  };

  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || !new URL(url).pathname.startsWith('/turnfix_test_')) throw new Error('Requires an isolated test database');
    temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'turnfix-exercise-'));
    process.chdir(temporaryRoot);
    const sport = await prisma.tfx_sport.create({ data: { var_name: 'Exercise catalog test' } });
    const area = await prisma.tfx_bereiche.create({ data: { var_name: 'Exercise catalog test' } });
    const event = await prisma.tfx_veranstaltungen.create({ data: { dat_von: new Date('2026-01-01'), dat_bis: new Date('2026-01-01') } });
    const country = await prisma.tfx_laender.create({ data: { var_name: 'Exercise catalog test' } });
    const association = await prisma.tfx_verbaende.create({ data: { int_laenderid: country.int_laenderid } });
    const region = await prisma.tfx_gaue.create({ data: { int_verbaendeid: association.int_verbaendeid } });
    const club = await prisma.tfx_vereine.create({ data: { int_gaueid: region.int_gaueid } });
    const participant = await prisma.tfx_teilnehmer.create({ data: { int_vereineid: club.int_vereineid, int_geschlecht: 1 } });
    const status = await prisma.tfx_status.create({ data: { var_name: 'Exercise catalog test' } });
    discipline = (await prisma.tfx_disziplinen.create({ data: { int_sportid: sport.int_sportid, var_name: 'Boden' } })).int_disziplinenid;
    competition = (await prisma.tfx_wettkaempfe.create({
      data: { int_veranstaltungenid: event.int_veranstaltungenid, int_bereicheid: area.int_bereicheid, yer_von: 2000, bol_uebungsstufe: true },
    })).int_wettkaempfeid;
    await prisma.tfx_wettkaempfe_x_disziplinen.create({ data: { int_wettkaempfeid: competition, int_disziplinenid: discipline } });
    Object.assign(created, {
      sportIds: [sport.int_sportid], areaIds: [area.int_bereicheid], eventIds: [event.int_veranstaltungenid],
      countryIds: [country.int_laenderid], associationIds: [association.int_verbaendeid], regionIds: [region.int_gaueid],
      clubIds: [club.int_vereineid], participantIds: [participant.int_teilnehmerid], statusIds: [status.int_statusid],
      disciplineIds: [discipline], competitionIds: [competition],
    });
    evaluation = (await prisma.tfx_wertungen.create({
      data: { int_wettkaempfeid: competition, int_teilnehmerid: participant.int_teilnehmerid, int_statusid: status.int_statusid },
    })).int_wertungenid;
  });

  // Suites share one database and some insert disciplines with fixed low IDs, so nothing may be left behind.
  afterAll(async () => {
    try {
      const { competitionIds, disciplineIds } = created;
      const evaluations = { int_wettkaempfeid: { in: competitionIds } };
      await prisma.tfx_wertungen_geraete.deleteMany({ where: { tfx_wertungen: evaluations } });
      await prisma.tfx_wertungen.deleteMany({ where: evaluations });
      await prisma.tfx_wettkampf_uebungsprogramme.deleteMany({ where: evaluations });
      await prisma.tfx_uebungen.deleteMany({ where: { int_disziplinenid: { in: disciplineIds } } });
      await prisma.tfx_uebungsprogramme.deleteMany();
      await prisma.tfx_wettkaempfe_x_disziplinen.deleteMany({ where: evaluations });
      await prisma.tfx_wettkaempfe.deleteMany({ where: evaluations });
      await prisma.tfx_veranstaltungen.deleteMany({ where: { int_veranstaltungenid: { in: created.eventIds } } });
      await prisma.tfx_teilnehmer.deleteMany({ where: { int_teilnehmerid: { in: created.participantIds } } });
      await prisma.tfx_status.deleteMany({ where: { int_statusid: { in: created.statusIds } } });
      await prisma.tfx_disziplinen.deleteMany({ where: { int_disziplinenid: { in: disciplineIds } } });
      await prisma.tfx_sport.deleteMany({ where: { int_sportid: { in: created.sportIds } } });
      await prisma.tfx_bereiche.deleteMany({ where: { int_bereicheid: { in: created.areaIds } } });
      await prisma.tfx_vereine.deleteMany({ where: { int_vereineid: { in: created.clubIds } } });
      await prisma.tfx_gaue.deleteMany({ where: { int_gaueid: { in: created.regionIds } } });
      await prisma.tfx_verbaende.deleteMany({ where: { int_verbaendeid: { in: created.associationIds } } });
      await prisma.tfx_laender.deleteMany({ where: { int_laenderid: { in: created.countryIds } } });
    } finally {
      await prisma.$disconnect();
      process.chdir(originalCwd);
      if (temporaryRoot) await fs.rm(temporaryRoot, { recursive: true, force: true });
    }
  });

  it('creates a program and a level with an optional maximum and assigns it to a competition apparatus', async () => {
    const createdProgram = await request(app).post('/exercise-catalog/programs').send({ name: 'P-Übungen 2019' }).expect(201);
    program = createdProgram.body.id;
    await request(app).post(`/exercise-catalog/programs/${program}/exercises`)
      .send({ disciplineId: discipline, level: 'P5', maxScore: 10.1234 }).expect(400);
    const createdExercise = await request(app).post(`/exercise-catalog/programs/${program}/exercises`)
      .send({ disciplineId: discipline, level: 'P5', maxScore: 10 }).expect(201);
    exercise = createdExercise.body.id;
    await request(app).put(`/exercise-catalog/assignments/${competition}/${discipline}`).send({ programId: program }).expect(204);
    const metadata = await request(app).get(`/metadata/${evaluation}/${discipline}`).expect(200);
    expect(metadata.body.exerciseOptions).toEqual([expect.objectContaining({ id: exercise, level: 'P5', maxScore: 10, imageIds: [] })]);
  });

  it('preserves a selected exercise when the competition changes program', async () => {
    const url = `/metadata/${evaluation}/${discipline}`;
    await request(app).put(url).send({ version: 0, exerciseId: exercise }).expect(200);
    const other = await request(app).post('/exercise-catalog/programs').send({ name: 'P-Übungen 2024' }).expect(201);
    await request(app).put(`/exercise-catalog/assignments/${competition}/${discipline}`).send({ programId: other.body.id }).expect(204);
    const metadata = await request(app).get(url).expect(200);
    expect(metadata.body).toMatchObject({
      exerciseId: exercise,
      selectedExercise: { id: exercise, level: 'P5', maxScore: 10, programName: 'P-Übungen 2019', isCurrent: false },
      exerciseOptions: [],
    });
    await request(app).put(url).send({ version: 1, notes: 'kept' }).expect(200);
    expect((await request(app).get(url).expect(200)).body.exerciseId).toBe(exercise);
    await request(app).put(url).send({ version: 2, exerciseId: exercise }).expect(400);
  });

  it('stores and displays valid images but rejects files that are not images', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rN8AAAAASUVORK5CYII=', 'base64');
    await request(app).post(`/exercise-catalog/exercises/${exercise}/images`)
      .attach('file', Buffer.from('<script>alert(1)</script>'), 'fake.png').expect(400);
    const upload = await request(app).post(`/exercise-catalog/exercises/${exercise}/images`)
      .attach('file', png, 'P5.png').expect(201);
    const image = await request(app).get(`/exercise-catalog/images/${upload.body.id}`).expect(200);
    expect(image.headers['content-type']).toMatch(/^image\/png/);
    expect(image.headers['x-content-type-options']).toBe('nosniff');
    expect(image.body).toEqual(png);
    expect((await request(app).get(`/metadata/${evaluation}/${discipline}`).expect(200)).body.selectedExercise.imageIds)
      .toEqual([upload.body.id]);
    await request(app).delete(`/exercise-catalog/images/${upload.body.id}`).expect(204);
    await request(app).get(`/exercise-catalog/images/${upload.body.id}`).expect(404);
    expect((await request(app).get(`/metadata/${evaluation}/${discipline}`).expect(200)).body.selectedExercise.imageIds)
      .toEqual([]);
  });

  it('stores editable reference texts and typed attachments for a used exercise', async () => {
    const url = `/exercise-catalog/exercises/${exercise}/material`;
    expect((await request(app).get(url).expect(200)).body).toMatchObject({
      version: 0, notes: null, errors: null, description: null, attachments: [],
    });
    const body = { version: 0, notes: 'Hinweis', errors: 'Klein: 0,1', description: 'Übungsablauf' };
    await request(app).put(url).send(body).expect(200);
    await request(app).put(url).send(body).expect(409);
    expect((await request(app).get(url).expect(200)).body).toMatchObject({ ...body, version: 1 });
    await request(app).post(`/exercise-catalog/exercises/${exercise}/material-attachments`)
      .field('kind', 'head').attach('file', Buffer.from('<script>'), 'fake.pdf').expect(400);
    const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
    const uploaded = await request(app).post(`/exercise-catalog/exercises/${exercise}/material-attachments`)
      .field('kind', 'head').attach('file', pdf, 'Wertungskopf.pdf').expect(201);
    const textDocument = await request(app).post(`/exercise-catalog/exercises/${exercise}/material-attachments`)
      .field('kind', 'description').attach('file', pdf, 'Beschreibung.pdf').expect(201);
    const material = await request(app).get(url).expect(200);
    expect(material.body.attachments).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: uploaded.body.id, kind: 'head', name: 'Wertungskopf.pdf', contentType: 'application/pdf' }),
      expect.objectContaining({ id: textDocument.body.id, kind: 'description', name: 'Beschreibung.pdf', contentType: 'application/pdf' }),
    ]));
    const download = await request(app).get(`/exercise-catalog/material-attachments/${uploaded.body.id}`).expect(200);
    expect(download.headers['content-type']).toMatch(/^application\/pdf/);
    expect(download.headers['content-disposition']).toMatch(/^attachment;/);
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    expect(download.body).toEqual(pdf);
    await request(app).delete(`/exercise-catalog/material-attachments/${uploaded.body.id}`).expect(204);
    await request(app).get(`/exercise-catalog/material-attachments/${uploaded.body.id}`).expect(404);
  });

  it('stores the exercise table, keeps it for older clients and validates it', async () => {
    const url = `/exercise-catalog/exercises/${exercise}/material`;
    const current = (await request(app).get(url).expect(200)).body;
    expect(current.elements).toEqual([]);
    const elements = [{
      content: 'Aus dem Stand: **Beispielelement**',
      parts: [
        { value: 0.5, faults: [{ text: 'Beispielfehler', small: true, medium: true, large: false }] },
        { value: null, faults: [] },
      ],
    }];
    const texts = { notes: current.notes, errors: current.errors, description: current.description };
    const saved = await request(app).put(url).send({ version: current.version, ...texts, elements }).expect(200);
    expect(saved.body.elements).toEqual(elements);
    const list = await request(app).get('/exercise-catalog/exercises').expect(200);
    expect(list.body.find((row: { id: number }) => row.id === exercise).hasTexts).toBe(true);
    const untouched = await request(app).put(url).send({ version: current.version + 1, ...texts }).expect(200);
    expect(untouched.body.elements).toEqual(elements);
    const invalid = [{ content: 'x', parts: [{ value: -1, faults: [] }] }];
    await request(app).put(url).send({ version: current.version + 2, ...texts, elements: invalid }).expect(400);
  });

  it('rejects concurrent stale material changes and invalid attachments', async () => {
    const url = `/exercise-catalog/exercises/${exercise}/material`;
    const current = (await request(app).get(url).expect(200)).body;
    const [first, second] = await Promise.all([
      request(app).put(url).send({ version: current.version, notes: 'First', errors: null, description: '' }),
      request(app).put(url).send({ version: current.version, notes: 'Second', errors: null, description: '' }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    const saved = (await request(app).get(url).expect(200)).body;
    expect(saved).toMatchObject({ version: current.version + 1, notes: first.status === 200 ? 'First' : 'Second', errors: null, description: '' });
    const attachmentUrl = `/exercise-catalog/exercises/${exercise}/material-attachments`;
    const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
    await request(app).post(attachmentUrl).field('kind', 'unknown').attach('file', pdf, 'test.pdf').expect(400);
    await request(app).post(attachmentUrl).field('kind', 'head').field('kind', 'description').attach('file', pdf, 'test.pdf').expect(400);
    await request(app).post(attachmentUrl).field('kind', 'head').attach('file', pdf, 'test.png').expect(400);
    await request(app).post(attachmentUrl).field('kind', 'head')
      .attach('file', Buffer.alloc(50 * 1024 * 1024 + 1), 'large.pdf').expect(413);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rN8AAAAASUVORK5CYII=', 'base64');
    const uploaded = await request(app).post(attachmentUrl).field('kind', 'head').attach('file', png, 'kopf.png').expect(201);
    const image = await request(app).get(`/exercise-catalog/material-attachments/${uploaded.body.id}`).expect(200);
    expect(image.headers['content-type']).toMatch(/^image\/png/);
    expect(image.headers['x-content-type-options']).toBe('nosniff');
    expect(image.body).toEqual(png);
    await request(app).delete(`/exercise-catalog/material-attachments/${uploaded.body.id}`).expect(204);
  });

  it('keeps legacy text until an exercise is explicitly selected', async () => {
    const url = `/metadata/${evaluation}/${discipline}`;
    await request(app).put(url).send({ version: 2, exerciseLevel: 'P5 alt' }).expect(200);
    await request(app).put(`/exercise-catalog/assignments/${competition}/${discipline}`).send({ programId: program }).expect(204);
    expect((await request(app).get(url).expect(200)).body).toMatchObject({ exerciseLevel: 'P5 alt', exerciseId: null });
    await request(app).put(url).send({ version: 3, notes: 'unverändert' }).expect(200);
    expect((await request(app).get(url).expect(200)).body.exerciseLevel).toBe('P5 alt');
    await request(app).put(url).send({ version: 4, exerciseId: 2147483647 }).expect(400);
    const updated = await request(app).put(url).send({ version: 4, exerciseId: exercise }).expect(200);
    expect(updated.body).toMatchObject({ exerciseId: exercise, exerciseLevel: null });
  });

  it('lists every level with program, apparatus and material state', async () => {
    const response = await request(app).get('/exercise-catalog/exercises').expect(200);
    expect(response.body).toContainEqual(expect.objectContaining({
      id: exercise, programId: program, disciplineId: discipline, level: 'P5', used: true,
      images: expect.any(Array), hasTexts: true, attachmentCount: expect.any(Number),
    }));
  });

  it('allows corrections only while programs and levels are unused', async () => {
    const created = await request(app).post('/exercise-catalog/programs').send({ name: 'Korrektur' }).expect(201);
    const tempProgram = created.body.id;
    await request(app).put(`/exercise-catalog/programs/${tempProgram}`).send({ name: 'Korrektur 2026' }).expect(204);
    const level = await request(app).post(`/exercise-catalog/programs/${tempProgram}/exercises`)
      .send({ disciplineId: discipline, level: 'P1', maxScore: null }).expect(201);
    await request(app).put(`/exercise-catalog/exercises/${level.body.id}`)
      .send({ level: 'P2', maxScore: 8.5 }).expect(204);
    expect((await request(app).get(`/exercise-catalog/programs/${tempProgram}/exercises`).expect(200)).body)
      .toEqual([expect.objectContaining({ id: level.body.id, level: 'P2', maxScore: 8.5 })]);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rN8AAAAASUVORK5CYII=', 'base64');
    const image = await request(app).post(`/exercise-catalog/exercises/${level.body.id}/images`).attach('file', png, 'P2.png').expect(201);
    const imageRecord = await prisma.tfx_uebungen_bilder.findUniqueOrThrow({ where: { int_uebungen_bilderid: image.body.id } });
    const storedFile = path.join(attachmentDirectories().files, imageRecord.var_speichername);
    const attachment = await request(app).post(`/exercise-catalog/exercises/${level.body.id}/material-attachments`)
      .field('kind', 'description').attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), 'ablauf.pdf').expect(201);
    const attachmentRecord = await prisma.tfx_uebungen_material_anlagen.findUniqueOrThrow({ where: { int_uebungen_material_anlagenid: attachment.body.id } });
    const storedAttachment = path.join(attachmentDirectories().files, attachmentRecord.var_speichername);
    await expect(fs.access(storedFile)).resolves.toBeUndefined();
    await expect(fs.access(storedAttachment)).resolves.toBeUndefined();
    await request(app).delete(`/exercise-catalog/exercises/${level.body.id}`).expect(204);
    await request(app).get(`/exercise-catalog/images/${image.body.id}`).expect(404);
    await request(app).get(`/exercise-catalog/material-attachments/${attachment.body.id}`).expect(404);
    await expect(fs.access(storedFile)).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(fs.access(storedAttachment)).rejects.toMatchObject({ code: 'ENOENT' });
    await request(app).put(`/exercise-catalog/assignments/${competition}/${discipline}`).send({ programId: tempProgram }).expect(204);
    await request(app).put(`/exercise-catalog/programs/${tempProgram}`).send({ name: 'Zu spät' }).expect(409);
    await request(app).delete(`/exercise-catalog/programs/${tempProgram}`).expect(409);
    await request(app).put(`/exercise-catalog/exercises/${exercise}`).send({ level: 'Verändert', maxScore: 1 }).expect(409);
    await request(app).delete(`/exercise-catalog/exercises/${exercise}`).expect(409);
    await request(app).put(`/exercise-catalog/assignments/${competition}/${discipline}`).send({ programId: null }).expect(204);
    await request(app).delete(`/exercise-catalog/programs/${tempProgram}`).expect(409);
    expect((await request(app).get(`/metadata/${evaluation}/${discipline}`).expect(200)).body.selectedExercise.level).toBe('P5');
    await request(app).put(`/metadata/${evaluation}/${discipline}`).send({ version: 5, exerciseId: null }).expect(200);
    await request(app).put(`/exercise-catalog/exercises/${exercise}`).send({ level: 'Verändert', maxScore: 1 }).expect(409);
    const unused = await request(app).post('/exercise-catalog/programs').send({ name: 'Ungenutzt' }).expect(201);
    await request(app).delete(`/exercise-catalog/programs/${unused.body.id}`).expect(204);
  });

  it('serializes first use with concurrent catalog corrections', async () => {
    const newProgram = await request(app).post('/exercise-catalog/programs').send({ name: 'Parallel' }).expect(201);
    const level = await request(app).post(`/exercise-catalog/programs/${newProgram.body.id}/exercises`)
      .send({ disciplineId: discipline, level: 'P1', maxScore: null }).expect(201);
    const [assignment, rename] = await Promise.all([
      request(app).put(`/exercise-catalog/assignments/${competition}/${discipline}`).send({ programId: newProgram.body.id }),
      request(app).put(`/exercise-catalog/programs/${newProgram.body.id}`).send({ name: 'Parallel neu' }),
    ]);
    expect(assignment.status).toBe(204);
    expect([204, 409]).toContain(rename.status);
    await request(app).put(`/exercise-catalog/programs/${newProgram.body.id}`).send({ name: 'Danach' }).expect(409);
    const [selection, edit] = await Promise.all([
      request(app).put(`/metadata/${evaluation}/${discipline}`).send({ version: 6, exerciseId: level.body.id }),
      request(app).put(`/exercise-catalog/exercises/${level.body.id}`).send({ level: 'P2', maxScore: null }),
    ]);
    expect(selection.status).toBe(200);
    expect([204, 409]).toContain(edit.status);
    const current = await request(app).get(`/metadata/${evaluation}/${discipline}`).expect(200);
    expect(current.body.selectedExercise.level).toBe(edit.status === 204 ? 'P2' : 'P1');
    await request(app).put(`/exercise-catalog/exercises/${level.body.id}`).send({ level: 'P3', maxScore: null }).expect(409);
  });

  it('duplicates a used level with its texts, table and own copies of all files', async () => {
    const target = (await request(app).post('/exercise-catalog/programs').send({ name: 'Eigene Übungen' }).expect(201)).body.id;
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rN8AAAAASUVORK5CYII=', 'base64');
    const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
    await request(app).post(`/exercise-catalog/exercises/${exercise}/images`).attach('file', png, 'bild.png').expect(201);
    await request(app).post(`/exercise-catalog/exercises/${exercise}/material-attachments`)
      .field('kind', 'head').attach('file', pdf, 'kopf.pdf').expect(201);
    const sourceUrl = `/exercise-catalog/exercises/${exercise}/material`;
    const source = (await request(app).get(sourceUrl).expect(200)).body;

    const url = `/exercise-catalog/exercises/${exercise}/duplicate`;
    await request(app).post(url).send({ programId: target, level: ' ' }).expect(400);
    await request(app).post(url).send({ programId: 2147483647, level: 'P5' }).expect(404);
    await request(app).post('/exercise-catalog/exercises/2147483647/duplicate').send({ programId: target, level: 'P5' }).expect(404);
    const copy = (await request(app).post(url).send({ programId: target, level: 'P5 niedrig' }).expect(201)).body.id;
    await request(app).post(url).send({ programId: target, level: 'P5 niedrig' }).expect(409);

    const copied = (await request(app).get(`/exercise-catalog/exercises/${copy}/material`).expect(200)).body;
    const { version: _version, attachments: sourceFiles, ...texts } = source;
    expect(copied).toMatchObject({ ...texts, version: 0 });
    expect(copied.attachments).toHaveLength(sourceFiles.length);
    const list = (await request(app).get('/exercise-catalog/exercises').expect(200)).body;
    const row = list.find((item: { id: number }) => item.id === copy);
    expect(row).toMatchObject({ programId: target, disciplineId: discipline, level: 'P5 niedrig', maxScore: 10, used: false });
    expect(row.images).toHaveLength(list.find((item: { id: number }) => item.id === exercise).images.length);

    // The copy stays complete when the files of the copy's source are removed and vice versa.
    for (const file of copied.attachments) await request(app).delete(`/exercise-catalog/material-attachments/${file.id}`).expect(204);
    for (const image of row.images) await request(app).get(`/exercise-catalog/images/${image.id}`).expect(200);
    for (const file of sourceFiles) await request(app).get(`/exercise-catalog/material-attachments/${file.id}`).expect(200);
    await request(app).delete(`/exercise-catalog/exercises/${copy}`).expect(204);
    for (const file of sourceFiles) await request(app).get(`/exercise-catalog/material-attachments/${file.id}`).expect(200);
  });

  it('duplicates a whole program', async () => {
    const url = `/exercise-catalog/programs/${program}/duplicate`;
    const copy = (await request(app).post(url).send({ name: 'P-Übungen Verein' }).expect(201)).body;
    expect(copy.name).toBe('P-Übungen Verein');
    await request(app).post(url).send({ name: 'P-Übungen Verein' }).expect(409);
    await request(app).post(url).send({ name: '' }).expect(400);
    await request(app).post('/exercise-catalog/programs/2147483647/duplicate').send({ name: 'Nichts' }).expect(404);
    const list = (await request(app).get('/exercise-catalog/exercises').expect(200)).body;
    const levels = (programId: number) => list
      .filter((item: { programId: number }) => item.programId === programId)
      .map((item: { level: string; disciplineId: number; attachmentCount: number; images: unknown[] }) =>
        [item.level, item.disciplineId, item.attachmentCount, item.images.length]);
    expect(levels(copy.id)).toEqual(levels(program));
    expect(levels(copy.id).length).toBeGreaterThan(0);
  });

  it('imports the P levels with their maximum scores once per P apparatus', async () => {
    const existingSport = await prisma.tfx_sport.findFirst({ where: { var_name: 'Turnen DTB P' } });
    const sport = existingSport ?? await prisma.tfx_sport.create({ data: { var_name: 'Turnen DTB P' } });
    if (!existingSport) created.sportIds.push(sport.int_sportid);
    const apparatus = (await prisma.tfx_disziplinen.create({ data: { int_sportid: sport.int_sportid, var_name: 'Boden m. P1-P9' } })).int_disziplinenid;
    created.disciplineIds.push(apparatus);

    const first = await importStandardExercises(prisma);
    expect(first.success).toBe(true);
    const levels = await prisma.tfx_uebungen.findMany({ where: { int_disziplinenid: apparatus }, orderBy: { var_stufe: 'asc' } });
    expect(levels.map(level => [level.var_stufe, Number(level.rel_maximalpunktzahl)])).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map(stage => [`P${stage}`, 10 + stage]),
    );
    await prisma.tfx_uebungen.update({ where: { int_uebungenid: levels[0].int_uebungenid }, data: { rel_maximalpunktzahl: 7 } });

    const second = await importStandardExercises(prisma);
    expect(second.stats.createdExercises).toBe(0);
    expect(await prisma.tfx_uebungen.count({ where: { int_disziplinenid: apparatus } })).toBe(9);
    expect(await prisma.tfx_uebungsprogramme.count({ where: { var_name: 'DTB P-Stufen' } })).toBe(1);
    expect(Number((await prisma.tfx_uebungen.findUniqueOrThrow({ where: { int_uebungenid: levels[0].int_uebungenid } })).rel_maximalpunktzahl)).toBe(7);
    await prisma.tfx_uebungen.deleteMany({ where: { tfx_uebungsprogramme: { var_name: 'DTB P-Stufen' } } });
  });

  it('explains that the P apparatus must exist before the P levels can be imported', async () => {
    const client = { tfx_disziplinen: { findMany: async () => [] } } as unknown as typeof prisma;
    await expect(importStandardExercises(client)).rejects.toThrow('GymNet');
  });
});
