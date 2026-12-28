import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';

const router = Router();
const id = z.coerce.number().int().positive().max(2147483647);
const assignmentSchema = z.object({
  staffId: z.number().int().positive().max(2147483647),
  disciplineId: z.number().int().positive().max(2147483647),
  round: z.number().int().positive().max(32767),
  lane: z.number().int().positive().max(32767),
}).strict();
const stationKey = (round: number, lane: number, disciplineId: number) => `${round}:${lane}:${disciplineId}`;

async function validateTarget(eventId: number, target: z.infer<typeof assignmentSchema>) {
  const { staffId, disciplineId, round, lane } = target;
  const staff = await prisma.tfx_veranstaltungen_mitarbeiter.findFirst({
    where: { int_veranstaltungen_mitarbeiterid: staffId, int_veranstaltungenid: eventId },
    select: { int_veranstaltungen_mitarbeiterid: true },
  });
  if (!staff) return 'staff';
  const station = await prisma.tfx_wettkaempfe_x_disziplinen.findFirst({
    where: {
      int_disziplinenid: disciplineId,
      tfx_wettkaempfe: {
        int_veranstaltungenid: eventId, int_bahn: lane,
        ...(round === 1 ? { OR: [{ int_durchgang: { lte: 1 } }, { int_durchgang: null }] } : { int_durchgang: round }),
      },
    },
    select: { int_wettkaempfe_x_disziplinenid: true },
  });
  return station ? null : 'station';
}

router.use(authenticateToken);

router.get('/:eventId', async (req, res) => {
  const eventId = id.safeParse(req.params.eventId);
  if (!eventId.success) return res.status(400).json({ error: 'Invalid event ID' });
  try {
    const event = await prisma.tfx_veranstaltungen.findUnique({
      where: { int_veranstaltungenid: eventId.data }, select: { int_veranstaltungenid: true },
    });
    if (!event) return res.status(404).json({ error: 'Event not found' });
    const [competitions, assignments] = await Promise.all([
      prisma.tfx_wettkaempfe.findMany({
        where: { int_veranstaltungenid: eventId.data },
        select: {
          int_wettkaempfeid: true, var_name: true, var_nummer: true, int_durchgang: true, int_bahn: true,
          tfx_wettkaempfe_x_disziplinen: {
            select: { int_disziplinenid: true, tfx_disziplinen: { select: { var_name: true } } },
          },
        },
      }),
      prisma.tfx_kampfrichter_einteilungen.findMany({
        where: { tfx_mitarbeiter: { int_veranstaltungenid: eventId.data } },
        select: {
          int_kampfrichter_einteilungenid: true, int_veranstaltungen_mitarbeiterid: true,
          int_durchgang: true, int_bahn: true, int_disziplinenid: true,
          tfx_disziplinen: { select: { var_name: true } },
          tfx_mitarbeiter: { select: { tfx_personen: { select: {
            var_vorname: true, var_nachname: true,
            tfx_verein: { select: { var_name: true } },
          } } } },
        },
        orderBy: { int_kampfrichter_einteilungenid: 'asc' },
      }),
    ]);

    type Judge = { id: number; staffId: number; firstName: string | null; lastName: string | null; club: string | null };
    type Station = { round: number; lane: number; disciplineId: number; disciplineName: string | null; stale: boolean; judges: Judge[] };
    const stations = new Map<string, Station>();
    const rounds = new Set<number>();
    const unassignedCompetitions: Array<{ id: number; round: number; name: string | null; number: string | null }> = [];
    for (const competition of competitions) {
      const round = competition.int_durchgang && competition.int_durchgang > 0 ? competition.int_durchgang : 1;
      rounds.add(round);
      if (!competition.int_bahn || competition.int_bahn < 1) {
        unassignedCompetitions.push({
          id: competition.int_wettkaempfeid, round, name: competition.var_name, number: competition.var_nummer,
        });
        continue;
      }
      for (const discipline of competition.tfx_wettkaempfe_x_disziplinen) {
        const key = stationKey(round, competition.int_bahn, discipline.int_disziplinenid);
        if (!stations.has(key)) stations.set(key, {
          round, lane: competition.int_bahn, disciplineId: discipline.int_disziplinenid,
          disciplineName: discipline.tfx_disziplinen.var_name, stale: false, judges: [],
        });
      }
    }
    for (const assignment of assignments) {
      const { int_durchgang: round, int_bahn: lane, int_disziplinenid: disciplineId } = assignment;
      rounds.add(round);
      const key = stationKey(round, lane, disciplineId);
      let station = stations.get(key);
      if (!station) {
        station = { round, lane, disciplineId, disciplineName: assignment.tfx_disziplinen.var_name, stale: true, judges: [] };
        stations.set(key, station);
      }
      const person = assignment.tfx_mitarbeiter.tfx_personen;
      station.judges.push({
        id: assignment.int_kampfrichter_einteilungenid,
        staffId: assignment.int_veranstaltungen_mitarbeiterid,
        firstName: person.var_vorname, lastName: person.var_nachname,
        club: person.tfx_verein?.var_name ?? null,
      });
    }
    return res.json({
      rounds: [...rounds].sort((a, b) => a - b),
      stations: [...stations.values()].sort((a, b) =>
        a.round - b.round || a.lane - b.lane || (a.disciplineName ?? '').localeCompare(b.disciplineName ?? '') || a.disciplineId - b.disciplineId),
      unassignedCompetitions,
    });
  } catch (error) {
    console.error('Failed to load judge assignments:', error);
    return res.status(500).json({ error: 'Failed to load judge assignments' });
  }
});

router.post('/:eventId', async (req, res) => {
  const eventId = id.safeParse(req.params.eventId);
  const body = assignmentSchema.safeParse(req.body);
  if (!eventId.success || !body.success) return res.status(400).json({ error: 'Invalid assignment' });
  const { staffId, disciplineId, round, lane } = body.data;
  try {
    const invalid = await validateTarget(eventId.data, body.data);
    if (invalid === 'staff') return res.status(404).json({ error: 'Event staff member not found' });
    if (invalid === 'station') return res.status(409).json({ error: 'Station is no longer in the schedule' });
    const created = await prisma.tfx_kampfrichter_einteilungen.create({
      data: { int_veranstaltungen_mitarbeiterid: staffId, int_disziplinenid: disciplineId, int_durchgang: round, int_bahn: lane },
      select: { int_kampfrichter_einteilungenid: true },
    });
    return res.status(201).json({ id: created.int_kampfrichter_einteilungenid });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Judge already assigned to this station' });
    }
    console.error('Failed to assign judge:', error);
    return res.status(500).json({ error: 'Failed to assign judge' });
  }
});

router.put('/:eventId/:assignmentId', async (req, res) => {
  const eventId = id.safeParse(req.params.eventId);
  const assignmentId = id.safeParse(req.params.assignmentId);
  const body = assignmentSchema.safeParse(req.body);
  if (!eventId.success || !assignmentId.success || !body.success) return res.status(400).json({ error: 'Invalid assignment' });
  try {
    const existing = await prisma.tfx_kampfrichter_einteilungen.findFirst({
      where: { int_kampfrichter_einteilungenid: assignmentId.data, tfx_mitarbeiter: { int_veranstaltungenid: eventId.data } },
      select: { int_kampfrichter_einteilungenid: true },
    });
    if (!existing) return res.status(404).json({ error: 'Assignment not found' });
    const invalid = await validateTarget(eventId.data, body.data);
    if (invalid === 'staff') return res.status(404).json({ error: 'Event staff member not found' });
    if (invalid === 'station') return res.status(409).json({ error: 'Station is no longer in the schedule' });
    const { staffId, disciplineId, round, lane } = body.data;
    const result = await prisma.tfx_kampfrichter_einteilungen.updateMany({
      where: { int_kampfrichter_einteilungenid: assignmentId.data, tfx_mitarbeiter: { int_veranstaltungenid: eventId.data } },
      data: { int_veranstaltungen_mitarbeiterid: staffId, int_disziplinenid: disciplineId, int_durchgang: round, int_bahn: lane },
    });
    if (!result.count) return res.status(404).json({ error: 'Assignment not found' });
    return res.json({ id: assignmentId.data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Judge already assigned to this station' });
    }
    console.error('Failed to update judge assignment:', error);
    return res.status(500).json({ error: 'Failed to update judge assignment' });
  }
});

router.delete('/:eventId/:assignmentId', async (req, res) => {
  const eventId = id.safeParse(req.params.eventId);
  const assignmentId = id.safeParse(req.params.assignmentId);
  if (!eventId.success || !assignmentId.success) return res.status(400).json({ error: 'Invalid assignment' });
  try {
    const result = await prisma.tfx_kampfrichter_einteilungen.deleteMany({
      where: {
        int_kampfrichter_einteilungenid: assignmentId.data,
        tfx_mitarbeiter: { int_veranstaltungenid: eventId.data },
      },
    });
    if (!result.count) return res.status(404).json({ error: 'Assignment not found' });
    return res.json({ success: true });
  } catch (error) {
    console.error('Failed to remove judge assignment:', error);
    return res.status(500).json({ error: 'Failed to remove judge assignment' });
  }
});

export default router;
