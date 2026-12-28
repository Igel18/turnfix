import express from 'express';
import request from 'supertest';

jest.mock('../../src/middleware/authBypass', () => ({
  authenticateToken: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
jest.mock('../../src/utils/configurationUtils', () => ({ loadConfig: jest.fn() }));

import prisma from '../../src/lib/prisma';
import { loadConfig } from '../../src/utils/configurationUtils';
import preferences from '../../src/routes/labelPreferences';
import templates from '../../src/routes/labelTemplates';
import designs, { defaultLayout } from '../../src/routes/labelDesigns';

const app = express();
app.use(express.json());
app.use('/configuration', preferences, templates, designs);
const legacy = {
  rows: 16, columns: 4, width: 48.5, height: 16.9,
  marginTop: 13, marginBottom: 13, marginLeft: 8, marginRight: 8,
  gapX: 0, gapY: 0, offsetX: 0, offsetY: 0, showBorders: true,
};

describe('label preferences', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid');
    const isolated = process.env.ISOLATED_LABEL_DATABASE_URL === process.env.DATABASE_URL &&
      url.hostname === '127.0.0.1' && url.pathname === '/label_preferences_test';
    const testName = process.env.TURNFIX_TEST_DATABASE_NAME;
    const managedTest = !!testName && /^turnfix_test_\d+_\d+$/.test(testName) && url.pathname === `/${testName}`;
    if (!process.env.DATABASE_URL || (!isolated && !managedTest)) {
      throw new Error('Tests require the dedicated isolated label_preferences_test database');
    }
  });
  beforeEach(async () => {
    await prisma.tfx_etiketten_einstellungen.deleteMany();
    await prisma.tfx_etiketten_vorlagen.deleteMany();
    await prisma.tfx_etiketten_designs.deleteMany();
    jest.mocked(loadConfig).mockResolvedValue({ printing: {} } as Awaited<ReturnType<typeof loadConfig>>);
  });
  afterAll(async () => { await prisma.$disconnect(); });

  it('imports legacy values once under concurrent requests without overwriting existing names', async () => {
    const existing = await prisma.tfx_etiketten_vorlagen.create({
      data: { var_name: 'Standardformat', js_einstellungen: { ...legacy, rows: 15 } },
    });
    const responses = await Promise.all(Array.from({ length: 5 }, () =>
      request(app).get('/configuration/label-preferences').expect(200)));
    expect(new Set(responses.map(response => response.body.templateId))).toEqual(new Set([existing.int_etiketten_vorlagenid]));
    const profiles = await prisma.tfx_etiketten_vorlagen.findMany({ orderBy: { var_name: 'asc' } });
    expect(profiles).toHaveLength(2);
    expect(profiles[0].js_einstellungen).toEqual({ ...legacy, rows: 15 });
    expect(profiles[1]).toMatchObject({ var_name: 'Standardformat 2', js_einstellungen: legacy });
    expect(await prisma.tfx_etiketten_designs.count()).toBe(1);
    jest.mocked(loadConfig).mockRejectedValue(new Error('legacy config is no longer available'));
    await request(app).get('/configuration/label-preferences').expect(200);
    expect(await prisma.tfx_etiketten_vorlagen.count()).toBe(2);
  });

  it('reuses an identical profile and does not recreate a deleted imported profile', async () => {
    const existing = await prisma.tfx_etiketten_vorlagen.create({ data: { var_name: 'Standardprofil', js_einstellungen: legacy } });
    const initial = await request(app).get('/configuration/label-preferences').expect(200);
    expect(initial.body.templateId).toBe(existing.int_etiketten_vorlagenid);
    expect(await prisma.tfx_etiketten_vorlagen.count()).toBe(1);
    expect((await prisma.tfx_etiketten_vorlagen.findUniqueOrThrow({
      where: { int_etiketten_vorlagenid: existing.int_etiketten_vorlagenid },
    })).var_name).toBe('Standardprofil');
    await request(app).delete(`/configuration/label-templates/${initial.body.templateId}`).expect(200);
    const after = await request(app).get('/configuration/label-preferences').expect(200);
    expect(after.body.templateId).toBeNull();
    expect(await prisma.tfx_etiketten_vorlagen.count()).toBe(0);
  });

  it('creates settings safely for simultaneous updates', async () => {
    const template = await prisma.tfx_etiketten_vorlagen.create({ data: { var_name: 'Concurrent', js_einstellungen: legacy } });
    const responses = await Promise.all(Array.from({ length: 5 }, () =>
      request(app).put('/configuration/label-preferences').send({ templateId: template.int_etiketten_vorlagenid }).expect(200)));
    expect(responses.map(response => response.body.templateId)).toEqual(Array(5).fill(template.int_etiketten_vorlagenid));
    expect(await prisma.tfx_etiketten_einstellungen.count()).toBe(1);
  });

  it('creates settings safely when a format and a design are deleted concurrently', async () => {
    const template = await prisma.tfx_etiketten_vorlagen.create({ data: { var_name: 'Delete', js_einstellungen: legacy } });
    const design = await prisma.tfx_etiketten_designs.create({ data: { var_name: 'Delete', js_layout: defaultLayout } });
    await Promise.all([
      request(app).delete(`/configuration/label-templates/${template.int_etiketten_vorlagenid}`).expect(200),
      request(app).delete(`/configuration/label-designs/${design.int_etiketten_designsid}`).expect(200),
    ]);
    expect(await prisma.tfx_etiketten_einstellungen.count()).toBe(1);
  });

  it('changes defaults and replaces a deleted default atomically', async () => {
    const initial = await request(app).get('/configuration/label-preferences').expect(200);
    const profile = await request(app).post('/configuration/label-templates').send({ name: 'Other', config: legacy }).expect(201);
    const design = await request(app).post('/configuration/label-designs').send({ name: 'Other', layout: defaultLayout }).expect(201);
    await request(app).put('/configuration/label-preferences').send({ templateId: profile.body.id, designId: design.body.id }).expect(200);
    await request(app).put('/configuration/label-preferences').send({ templateId: 2147483647 }).expect(404);
    await request(app).delete(`/configuration/label-templates/${profile.body.id}`).expect(200);
    await request(app).delete(`/configuration/label-designs/${design.body.id}`).expect(200);
    const stored = await prisma.tfx_etiketten_einstellungen.findUniqueOrThrow({ where: { int_id: 1 } });
    expect(stored.int_standard_vorlagenid).toBe(initial.body.templateId);
    expect(stored.int_standard_designsid).toBe(initial.body.designId);
  });

  it('reports invalid legacy geometry without marking the import complete', async () => {
    jest.mocked(loadConfig).mockResolvedValue({ printing: { label_width: 200 } } as Awaited<ReturnType<typeof loadConfig>>);
    await request(app).get('/configuration/label-preferences').expect(422);
    expect(await prisma.tfx_etiketten_einstellungen.count()).toBe(0);
    expect(await prisma.tfx_etiketten_vorlagen.count()).toBe(0);
  });
});
