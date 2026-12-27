import { Router } from 'express';
import multer = require('multer');
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';
import { parseGymnetStaff } from '../utils/gymnetStaffParser';
import { importGymnetStaff, StaffImportConflict } from '../utils/gymnetStaffImport';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const id = z.coerce.number().int().positive().max(2147483647);
const assignment = z.object({
  personId: z.number().int().positive().max(2147483647),
  task: z.string().trim().max(255).nullable().optional(),
}).strict();
const update = z.object({ task: z.string().trim().max(255).nullable() }).strict();
const include = {
  tfx_personen: { select: {
    int_personenid: true, var_vorname: true, var_nachname: true,
    tfx_verein: { select: { int_vereineid: true, var_name: true } },
  } },
  tfx_aufgaben: true,
} satisfies Prisma.tfx_veranstaltungen_mitarbeiterInclude;

router.use(authenticateToken);

router.get('/:eventId', async (req, res) => {
  const parsed = id.safeParse(req.params.eventId);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid event ID' });
  try {
    const event = await prisma.tfx_veranstaltungen.findUnique({
      where: { int_veranstaltungenid: parsed.data }, select: { int_veranstaltungenid: true },
    });
    if (!event) return res.status(404).json({ error: 'Event not found' });
    const staff = await prisma.tfx_veranstaltungen_mitarbeiter.findMany({
      where: { int_veranstaltungenid: parsed.data }, include,
      orderBy: { int_veranstaltungen_mitarbeiterid: 'asc' },
    });
    return res.json({ staff });
  } catch (error) {
    console.error('Failed to load event staff:', error);
    return res.status(500).json({ error: 'Failed to load event staff' });
  }
});

router.post('/:eventId', async (req, res) => {
  const eventId = id.safeParse(req.params.eventId);
  const body = assignment.safeParse(req.body);
  if (!eventId.success || !body.success) return res.status(400).json({ error: 'Invalid assignment' });
  try {
    const [event, person] = await Promise.all([
      prisma.tfx_veranstaltungen.findUnique({ where: { int_veranstaltungenid: eventId.data }, select: { int_veranstaltungenid: true } }),
      prisma.tfx_personen.findUnique({ where: { int_personenid: body.data.personId }, select: { int_personenid: true } }),
    ]);
    if (!event || !person) return res.status(404).json({ error: 'Event or person not found' });
    const staff = await prisma.tfx_veranstaltungen_mitarbeiter.create({
      data: { int_veranstaltungenid: eventId.data, int_personenid: body.data.personId, var_aufgabe: body.data.task || null },
      include,
    });
    return res.status(201).json({ staff });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Person already assigned' });
    }
    console.error('Failed to add event staff:', error);
    return res.status(500).json({ error: 'Failed to add event staff' });
  }
});

router.put('/:eventId/:staffId', async (req, res) => {
  const eventId = id.safeParse(req.params.eventId);
  const staffId = id.safeParse(req.params.staffId);
  const body = update.safeParse(req.body);
  if (!eventId.success || !staffId.success || !body.success) return res.status(400).json({ error: 'Invalid assignment' });
  try {
    const result = await prisma.tfx_veranstaltungen_mitarbeiter.updateMany({
      where: { int_veranstaltungenid: eventId.data, int_veranstaltungen_mitarbeiterid: staffId.data },
      data: { var_aufgabe: body.data.task || null },
    });
    if (!result.count) return res.status(404).json({ error: 'Assignment not found' });
    return res.json({ success: true });
  } catch (error) {
    console.error('Failed to update event staff:', error);
    return res.status(500).json({ error: 'Failed to update event staff' });
  }
});

router.delete('/:eventId/:staffId', async (req, res) => {
  const eventId = id.safeParse(req.params.eventId);
  const staffId = id.safeParse(req.params.staffId);
  if (!eventId.success || !staffId.success) return res.status(400).json({ error: 'Invalid assignment' });
  try {
    const result = await prisma.tfx_veranstaltungen_mitarbeiter.deleteMany({
      where: { int_veranstaltungenid: eventId.data, int_veranstaltungen_mitarbeiterid: staffId.data },
    });
    if (!result.count) return res.status(404).json({ error: 'Assignment not found' });
    return res.json({ success: true });
  } catch (error) {
    console.error('Failed to remove event staff:', error);
    return res.status(500).json({ error: 'Failed to remove event staff' });
  }
});

router.post('/:eventId/import', (req, res) => {
  upload.single('file')(req, res, async uploadError => {
    if (uploadError) return res.status(400).json({ error: 'Datei konnte nicht hochgeladen werden (maximal 5 MB).' });
    const eventId = id.safeParse(req.params.eventId);
    if (!eventId.success || !req.file || !/\.(xlsx|xls)$/i.test(req.file.originalname)) {
      return res.status(400).json({ error: 'Eine XLSX- oder XLS-Datei und eine gültige Veranstaltung sind erforderlich.' });
    }
    let rows;
    try {
      rows = parseGymnetStaff(req.file.buffer);
      if (rows.length > 5000) return res.status(400).json({ error: 'Die Datei enthält mehr als 5000 Datenzeilen.' });
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Ungültige XLSX-Datei.' });
    }
    try {
      return res.json(await importGymnetStaff(eventId.data, rows));
    } catch (error) {
      if (error instanceof StaffImportConflict) return res.status(409).json({ error: error.message });
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        return res.status(409).json({ error: 'Der Import kollidierte mit einer anderen Änderung. Bitte erneut versuchen.' });
      }
      console.error('Failed to import event staff:', error);
      return res.status(500).json({ error: 'Der Mitarbeiterimport ist fehlgeschlagen.' });
    }
  });
});

export default router;
