import express from 'express';
import request from 'supertest';
import prisma from '../../src/lib/prisma';
import routes from '../../src/routes/labelTemplates';

const app = express();
app.use(express.json());
app.use('/configuration', routes);

const config = {
  rows: 7, columns: 2, width: 99.1, height: 38.1,
  marginLeft: 4.65, marginRight: 4.65, marginTop: 15.15, marginBottom: 15.15,
  gapX: 2.5, gapY: 0, offsetX: 0, offsetY: 0, showBorders: false,
};

describe('label templates', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates, reads, updates and deletes a shared template', async () => {
    const created = await request(app).post('/configuration/label-templates')
      .send({ name: 'Printer A', config }).expect(201);
    const id = created.body.id;
    expect(created.body.config).toEqual(config);

    await request(app).post('/configuration/label-templates')
      .send({ name: 'Printer A', config }).expect(409);
    const invalid = { ...config, width: 105 };
    await request(app).put(`/configuration/label-templates/${id}`)
      .send({ name: 'Printer A', config: invalid }).expect(400);
    const before = await request(app).get('/configuration/label-templates').expect(200);
    expect(before.body).toContainEqual({ id, name: 'Printer A', config });

    const updated = { ...config, offsetX: 1 };
    await request(app).put(`/configuration/label-templates/${id}`)
      .send({ name: 'Printer B', config: updated }).expect(200);
    const after = await request(app).get('/configuration/label-templates').expect(200);
    expect(after.body).toContainEqual({ id, name: 'Printer B', config: updated });
    await request(app).delete(`/configuration/label-templates/${id}`).expect(200);
    await request(app).delete(`/configuration/label-templates/${id}`).expect(404);
  });

  it('rejects offsets that would push the layout off the page', async () => {
    await request(app).post('/configuration/label-templates')
      .send({ name: 'Invalid offset', config: { ...config, offsetX: -5 } }).expect(400);
  });
});
