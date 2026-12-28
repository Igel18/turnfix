import express from 'express';
import request from 'supertest';
import prisma from '../../src/lib/prisma';
import judgeAssignments from '../../src/routes/judgeAssignments';
import eventStaff from '../../src/routes/eventStaff';

const app = express();
app.use(express.json());
app.use('/judges', judgeAssignments);
app.use('/staff', eventStaff);

describe('judge assignments', () => {
  let eventId: number;
  let otherEventId: number;
  let staffId: number;
  let otherStaffId: number;
  let personId: number;
  let secondPersonId: number;
  let secondStaffId: number;
  let clubId: number;
  let regionId: number;
  let associationId: number;
  let countryId: number;
  let sportId: number;
  let areaId: number;
  let apparatus1: number;
  let apparatus2: number;
  let apparatusWithoutLane: number;
  let movedCompetition: number;
  let unassignedCompetition: number;
  let staleAssignmentId: number;

  beforeAll(async () => {
    countryId = (await prisma.tfx_laender.create({ data: { var_name: 'Judge country' } })).int_laenderid;
    associationId = (await prisma.tfx_verbaende.create({ data: { int_laenderid: countryId, var_name: 'Judge association' } })).int_verbaendeid;
    regionId = (await prisma.tfx_gaue.create({ data: { int_verbaendeid: associationId, var_name: 'Judge region' } })).int_gaueid;
    clubId = (await prisma.tfx_vereine.create({ data: { int_gaueid: regionId, var_name: 'Judge club' } })).int_vereineid;
    sportId = (await prisma.tfx_sport.create({ data: { var_name: 'Judge sport' } })).int_sportid;
    areaId = (await prisma.tfx_bereiche.create({ data: { var_name: 'Judge area' } })).int_bereicheid;
    const discipline = async (name: string) => (await prisma.tfx_disziplinen.create({
      data: { int_sportid: sportId, var_name: name },
    })).int_disziplinenid;
    apparatus1 = await discipline('Apparatus A');
    apparatus2 = await discipline('Apparatus B');
    apparatusWithoutLane = await discipline('Apparatus C');
    const eventData = { var_name: 'Judge event', dat_von: new Date('2026-01-01'), dat_bis: new Date('2026-01-01') };
    eventId = (await prisma.tfx_veranstaltungen.create({ data: eventData })).int_veranstaltungenid;
    otherEventId = (await prisma.tfx_veranstaltungen.create({ data: eventData })).int_veranstaltungenid;
    personId = (await prisma.tfx_personen.create({ data: {
      var_vorname: 'Alex', var_nachname: 'Test', int_vereineid: clubId,
    } })).int_personenid;
    secondPersonId = (await prisma.tfx_personen.create({ data: {
      var_vorname: 'Robin', var_nachname: 'Test', int_vereineid: clubId,
    } })).int_personenid;
    staffId = (await prisma.tfx_veranstaltungen_mitarbeiter.create({ data: {
      int_veranstaltungenid: eventId, int_personenid: personId,
    } })).int_veranstaltungen_mitarbeiterid;
    otherStaffId = (await prisma.tfx_veranstaltungen_mitarbeiter.create({ data: {
      int_veranstaltungenid: otherEventId, int_personenid: personId,
    } })).int_veranstaltungen_mitarbeiterid;
    secondStaffId = (await prisma.tfx_veranstaltungen_mitarbeiter.create({ data: {
      int_veranstaltungenid: eventId, int_personenid: secondPersonId,
    } })).int_veranstaltungen_mitarbeiterid;
    const competition = async (event: number, round: number | null, lane: number | null, disciplines: number[]) => {
      const comp = await prisma.tfx_wettkaempfe.create({ data: {
        int_veranstaltungenid: event, int_bereicheid: areaId, yer_von: 2000,
        int_durchgang: round, int_bahn: lane, var_name: 'Judge competition',
      } });
      await prisma.tfx_wettkaempfe_x_disziplinen.createMany({
        data: disciplines.map(disciplineId => ({ int_wettkaempfeid: comp.int_wettkaempfeid, int_disziplinenid: disciplineId })),
      });
      return comp.int_wettkaempfeid;
    };
    movedCompetition = await competition(eventId, 1, 1, [apparatus1, apparatus2]);
    await competition(eventId, null, 1, [apparatus1]);
    await competition(eventId, 0, 2, [apparatus1]);
    await competition(eventId, 2, 1, [apparatus2]);
    unassignedCompetition = await competition(eventId, 1, null, [apparatusWithoutLane]);
    await competition(otherEventId, 1, 1, [apparatus1]);
  });

  afterAll(async () => {
    await prisma.tfx_kampfrichter_einteilungen.deleteMany({
      where: { tfx_mitarbeiter: { int_veranstaltungenid: { in: [eventId, otherEventId] } } },
    });
    await prisma.tfx_veranstaltungen_mitarbeiter.deleteMany({ where: { int_veranstaltungenid: { in: [eventId, otherEventId] } } });
    await prisma.tfx_wettkaempfe_x_disziplinen.deleteMany({
      where: { tfx_wettkaempfe: { int_veranstaltungenid: { in: [eventId, otherEventId] } } },
    });
    await prisma.tfx_wettkaempfe.deleteMany({ where: { int_veranstaltungenid: { in: [eventId, otherEventId] } } });
    await prisma.tfx_veranstaltungen.deleteMany({ where: { int_veranstaltungenid: { in: [eventId, otherEventId] } } });
    await prisma.tfx_personen.deleteMany({ where: { int_personenid: { in: [personId, secondPersonId] } } });
    await prisma.tfx_vereine.deleteMany({ where: { int_vereineid: clubId } });
    await prisma.tfx_gaue.delete({ where: { int_gaueid: regionId } });
    await prisma.tfx_verbaende.delete({ where: { int_verbaendeid: associationId } });
    await prisma.tfx_laender.delete({ where: { int_laenderid: countryId } });
    await prisma.tfx_disziplinen.deleteMany({ where: { int_disziplinenid: { in: [apparatus1, apparatus2, apparatusWithoutLane] } } });
    await prisma.tfx_sport.delete({ where: { int_sportid: sportId } });
    await prisma.tfx_bereiche.delete({ where: { int_bereicheid: areaId } });
    await prisma.$disconnect();
  });

  it('derives distinct stations from event competitions and lists competitions without a lane', async () => {
    const response = await request(app).get(`/judges/${eventId}`).expect(200);
    expect(response.body.rounds).toEqual([1, 2]);
    expect(response.body.stations.map((station: { round: number; lane: number; disciplineId: number }) =>
      [station.round, station.lane, station.disciplineId])).toEqual([
      [1, 1, apparatus1], [1, 1, apparatus2], [1, 2, apparatus1], [2, 1, apparatus2],
    ]);
    expect(response.body.unassignedCompetitions).toEqual([
      expect.objectContaining({ id: unassignedCompetition, round: 1 }),
    ]);
  });

  it('updates assignments atomically and rejects conflicts, invalid stations and other events', async () => {
    const first = { staffId, disciplineId: apparatus1, round: 1, lane: 1 };
    const second = { ...first, lane: 2 };
    const created = await request(app).post(`/judges/${eventId}`).send(first).expect(201);
    await request(app).put(`/judges/${eventId}/${created.body.id}`).send(second).expect(200);
    const duplicate = await request(app).post(`/judges/${eventId}`).send(first).expect(201);
    await request(app).put(`/judges/${eventId}/${created.body.id}`).send(first).expect(409);
    await request(app).put(`/judges/${eventId}/${created.body.id}`)
      .send({ ...second, disciplineId: apparatusWithoutLane }).expect(409);
    await request(app).put(`/judges/${eventId}/${created.body.id}`)
      .send({ ...second, staffId: otherStaffId }).expect(404);
    await request(app).put(`/judges/${otherEventId}/${created.body.id}`)
      .send({ ...first, staffId: otherStaffId }).expect(404);
    const response = await request(app).get(`/judges/${eventId}`).expect(200);
    const station = response.body.stations.find((s: { lane: number; disciplineId: number }) =>
      s.lane === 2 && s.disciplineId === apparatus1);
    expect(station.judges).toEqual([expect.objectContaining({ id: created.body.id, staffId })]);
    await request(app).delete(`/judges/${eventId}/${created.body.id}`).expect(200);
    await request(app).delete(`/judges/${eventId}/${duplicate.body.id}`).expect(200);
  });

  it('permits multiple judges and multiple lanes or apparatus, but not duplicates or unplanned stations', async () => {
    const post = (body: object) => request(app).post(`/judges/${eventId}`).send(body);
    const first = { staffId, disciplineId: apparatus1, round: 1, lane: 1 };
    const created = await post(first).expect(201);
    await post(first).expect(409);
    const second = await post({ ...first, staffId: secondStaffId }).expect(201);
    const withTwo = await request(app).get(`/judges/${eventId}`).expect(200);
    expect(withTwo.body.stations.find((s: { lane: number; disciplineId: number }) =>
      s.lane === 1 && s.disciplineId === apparatus1).judges).toHaveLength(2);
    await request(app).delete(`/judges/${eventId}/${second.body.id}`).expect(200);
    await post({ ...first, lane: 2 }).expect(201);
    const stale = await post({ ...first, disciplineId: apparatus2 }).expect(201);
    staleAssignmentId = stale.body.id;
    await post({ ...first, disciplineId: apparatus2, round: 2 }).expect(201);
    await post({ ...first, disciplineId: apparatusWithoutLane }).expect(409);
    await post({ ...first, staffId: otherStaffId }).expect(404);
    await post({ ...first, lane: 0 }).expect(400);
    await request(app).delete(`/judges/${otherEventId}/${created.body.id}`).expect(404);
    await request(app).post(`/judges/${otherEventId}`).send({ ...first, staffId: otherStaffId }).expect(201);
    const response = await request(app).get(`/judges/${eventId}`).expect(200);
    const station = response.body.stations.find((s: { lane: number; disciplineId: number }) => s.lane === 2 && s.disciplineId === apparatus1);
    expect(station.judges).toEqual([expect.objectContaining({ staffId, firstName: 'Alex', lastName: 'Test', club: 'Judge club' })]);
  });

  it('keeps stale assignments visible after a schedule change and permits their removal', async () => {
    await prisma.tfx_wettkaempfe.update({ where: { int_wettkaempfeid: movedCompetition }, data: { int_bahn: 3 } });
    const response = await request(app).get(`/judges/${eventId}`).expect(200);
    const stale = response.body.stations.find((s: { round: number; lane: number; disciplineId: number }) =>
      s.round === 1 && s.lane === 1 && s.disciplineId === apparatus2);
    expect(stale).toMatchObject({ stale: true, judges: [expect.objectContaining({ id: staleAssignmentId })] });
    expect(response.body.stations.find((s: { lane: number; disciplineId: number }) =>
      s.lane === 1 && s.disciplineId === apparatus1).stale).toBe(false);
    await request(app).post(`/judges/${eventId}`).send({ staffId, disciplineId: apparatus2, round: 1, lane: 1 }).expect(409);
    await request(app).delete(`/judges/${eventId}/${staleAssignmentId}`).expect(200);
    const reloaded = await request(app).get(`/judges/${eventId}`).expect(200);
    expect(reloaded.body.stations.some((s: { round: number; lane: number; disciplineId: number }) =>
      s.round === 1 && s.lane === 1 && s.disciplineId === apparatus2)).toBe(false);
  });

  it('removes assignments when staff are removed without deleting the person or other event data', async () => {
    await request(app).delete(`/staff/${eventId}/${staffId}`).expect(200);
    const response = await request(app).get(`/judges/${eventId}`).expect(200);
    expect(response.body.stations.every((station: { judges: unknown[] }) => station.judges.length === 0)).toBe(true);
    expect(await prisma.tfx_personen.findUnique({ where: { int_personenid: personId } })).not.toBeNull();
    const other = await request(app).get(`/judges/${otherEventId}`).expect(200);
    expect(other.body.stations[0].judges).toHaveLength(1);
  });
});
