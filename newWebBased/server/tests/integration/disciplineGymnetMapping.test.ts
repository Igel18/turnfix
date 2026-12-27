import express from 'express';
import request from 'supertest';
import prisma from '../../src/lib/prisma';
import routes from '../../src/routes/disciplineGymnetMapping';
import { loadDatabaseMapping, wedDisNrToTurnFixId, turnFixIdToWedDisNr } from '../../src/utils/gymnetMapping';

const app = express();
app.use(express.json());
app.use('/disciplines', routes);

describe('GymNet discipline mappings', () => {
  let sportId: number;
  let firstId: number;
  let secondId: number;

  beforeAll(async () => {
    const sport = await prisma.tfx_sport.create({ data: { var_name: 'GymNet mapping integration test' } });
    sportId = sport.int_sportid;
    const first = await prisma.tfx_disziplinen.create({ data: { int_sportid: sportId, var_name: 'First mapping test' } });
    const second = await prisma.tfx_disziplinen.create({ data: { int_sportid: sportId, var_name: 'Second mapping test' } });
    firstId = first.int_disziplinenid;
    secondId = second.int_disziplinenid;
  });

  afterAll(async () => {
    await prisma.tfx_disziplinen.deleteMany({ where: { int_disziplinenid: { in: [firstId, secondId] } } });
    await prisma.tfx_sport.delete({ where: { int_sportid: sportId } });
    await prisma.$disconnect();
  });

  it('stores multiple codes and resolves wedDisID before wedDisNr', async () => {
    await request(app).put(`/disciplines/${firstId}/gymnet-mapping`)
      .send({ wedDisIDs: ['999981'], wedDisNrs: ['999982', '999983'] }).expect(200);
    await request(app).put(`/disciplines/${secondId}/gymnet-mapping`)
      .send({ wedDisIDs: [], wedDisNrs: ['999984'] }).expect(200);
    const response = await request(app).get(`/disciplines/${firstId}/gymnet-mapping`).expect(200);
    expect(response.body).toEqual({ wedDisIDs: ['999981'], wedDisNrs: ['999982', '999983'] });
    const mapping = await loadDatabaseMapping(prisma);
    expect(wedDisNrToTurnFixId('999984', { wedDisId: '999981' }, mapping)).toBe(firstId);
    expect(wedDisNrToTurnFixId('999984', undefined, mapping)).toBe(secondId);
    expect(turnFixIdToWedDisNr(firstId, mapping)).toBe(999982);
  });

  it('rejects conflicts without deleting existing codes', async () => {
    await request(app).put(`/disciplines/${firstId}/gymnet-mapping`)
      .send({ wedDisIDs: ['999981'], wedDisNrs: [] }).expect(200);
    await request(app).put(`/disciplines/${secondId}/gymnet-mapping`)
      .send({ wedDisIDs: [], wedDisNrs: ['999984'] }).expect(200);
    await request(app).put(`/disciplines/${secondId}/gymnet-mapping`)
      .send({ wedDisIDs: ['999981'], wedDisNrs: [] }).expect(409);
    const response = await request(app).get(`/disciplines/${secondId}/gymnet-mapping`).expect(200);
    expect(response.body.wedDisNrs).toEqual(['999984']);
    await request(app).put(`/disciplines/${secondId}/gymnet-mapping`)
      .send({ wedDisIDs: ['0'], wedDisNrs: [] }).expect(400);
  });
});
