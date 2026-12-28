import express from 'express';
import request from 'supertest';

jest.mock('../../src/middleware/authBypass', () => ({
  authenticateToken: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import prisma from '../../src/lib/prisma';
import router from '../../src/routes/labelDesigns';

const app = express();
app.use(express.json());
app.use('/configuration', router);

describe('label design storage', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid');
    const testName = process.env.TURNFIX_TEST_DATABASE_NAME;
    const managedTest = !!testName && /^turnfix_test_\d+_\d+$/.test(testName) && url.pathname === `/${testName}`;
    const isolated = !!process.env.ISOLATED_LABEL_DATABASE_URL && process.env.DATABASE_URL === process.env.ISOLATED_LABEL_DATABASE_URL;
    if (!managedTest && !isolated) {
      throw new Error('Label design integration tests require an isolated database');
    }
  });

  afterAll(async () => { await prisma.$disconnect(); });

  it('creates the standard design through migration and accepts its existing layout unchanged', async () => {
    const response = await request(app).get('/configuration/label-designs').expect(200);
    const standard = response.body.find((item: { name: string }) => item.name === 'Standard');
    expect(standard.layout).toMatchObject({
      mode: 'flow',
      fields: expect.arrayContaining([
        expect.objectContaining({ type: 'nameAndNumber' }),
        expect.objectContaining({ type: 'club' }),
        expect.objectContaining({ type: 'competition' }),
        expect.objectContaining({ type: 'squad' }),
      ]),
    });
    await request(app).put(`/configuration/label-designs/${standard.id}`)
      .send({ name: standard.name, layout: standard.layout }).expect(200);
  });

  it('stores, updates and removes an independent design with its reference format', async () => {
    const layout = {
      mode: 'free', format: { width: 99.1, height: 38.1 },
      fields: [{ id: 'club', type: 'club', x: 0.1, y: 0.2, width: 0.7, height: 0.3, fontSize: 8, bold: true, align: 'center', text: '' }],
    };
    const created = await request(app).post('/configuration/label-designs').send({ name: 'Test design', layout }).expect(201);
    expect(created.body.layout).toEqual(layout);
    const changed = { ...layout, fields: [{ ...layout.fields[0], x: 0.2 }] };
    await request(app).put(`/configuration/label-designs/${created.body.id}`).send({ name: 'Test design', layout: changed }).expect(200);
    const all = await request(app).get('/configuration/label-designs').expect(200);
    expect(all.body).toContainEqual({ id: created.body.id, name: 'Test design', layout: changed });
    await request(app).delete(`/configuration/label-designs/${created.body.id}`).expect(200);
    await request(app).delete(`/configuration/label-designs/${created.body.id}`).expect(404);
  });

  it('rejects invalid bounds and misleading modified flow layouts', async () => {
    const response = await request(app).get('/configuration/label-designs').expect(200);
    const layout = response.body[0].layout;
    await request(app).post('/configuration/label-designs').send({
      name: 'Invalid', layout: { ...layout, mode: 'free', fields: [{ ...layout.fields[0], x: 0.9 }] },
    }).expect(400);
    await request(app).post('/configuration/label-designs').send({
      name: 'Invalid', layout: { ...layout, fields: [layout.fields[0]] },
    }).expect(400);
  });

  it('recreates a standard design if no design remains', async () => {
    await prisma.tfx_etiketten_designs.deleteMany();
    const response = await request(app).get('/configuration/label-designs').expect(200);
    expect(response.body).toEqual([expect.objectContaining({ name: 'Standard' })]);
  });
});
