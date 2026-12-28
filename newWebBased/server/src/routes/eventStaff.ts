import { Router } from 'express';
import multer = require('multer');
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticateToken } from '../middleware/authBypass';
import { parseGymnetStaff } from '../utils/gymnetStaffParser';
import { importGymnetStaff, StaffImportConflict, StaffTaskMappingConflict } from '../utils/gymnetStaffImport';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const id = z.coerce.number().int().positive().max(2147483647);
const typeId = z.number().int().positive().max(2147483647);
class InvalidTaskAssignment extends Error {}
const taskType = z.object({
  number: z.string().trim().min(1).max(255),
  name: z.string().trim().min(1).max(255),
  category: z.enum(['judge', 'helper', 'office', 'other']),
}).strict();
const assignment = z.object({
  personId: z.number().int().positive().max(2147483647),
  task: z.string().trim().max(255).nullable().optional(),
  manualTypeIds: z.array(typeId).max(128).refine(values => new Set(values).size === values.length).optional(),
}).strict();
const update = z.object({
  task: z.string().trim().max(255).nullable(),
  manualTypeIds: z.array(typeId).max(128).refine(values => new Set(values).size === values.length).optional(),
  importedTypes: z.array(z.object({ id: typeId, typeId }).strict()).max(5000)
    .refine(values => new Set(values.map(value => value.id)).size === values.length).optional(),
}).strict();
const include = {
  tfx_personen: { select: {
    int_personenid: true, var_vorname: true, var_nachname: true,
    tfx_verein: { select: { int_vereineid: true, var_name: true } },
  } },
  tfx_aufgaben: { include: { tfx_aufgabentyp: true } },
  tfx_manuelle_aufgaben: { include: { tfx_aufgabentyp: true } },
} satisfies Prisma.tfx_veranstaltungen_mitarbeiterInclude;

router.use(authenticateToken);

router.get('/task-types', async (_req, res) => {
  try {
    const types = await prisma.tfx_mitarbeiter_aufgabentypen.findMany({
      orderBy: [{ var_wa_nr: 'asc' }, { var_bezeichnung: 'asc' }],
    });
    return res.json({ types });
  } catch (error) {
    console.error('Failed to load staff task types:', error);
    return res.status(500).json({ error: 'Aufgabentypen konnten nicht geladen werden.' });
  }
});

router.post('/task-types', async (req, res) => {
  const parsed = taskType.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Ungültiger Aufgabentyp.' });
  try {
    const type = await prisma.tfx_mitarbeiter_aufgabentypen.create({ data: {
      var_wa_nr: parsed.data.number, var_bezeichnung: parsed.data.name, var_statistik_kategorie: parsed.data.category,
    } });
    return res.status(201).json({ type });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      return res.status(409).json({ error: 'Aufgabennummer und Bezeichnung existieren bereits.' });
    console.error('Failed to create staff task type:', error);
    return res.status(500).json({ error: 'Aufgabentyp konnte nicht erstellt werden.' });
  }
});

router.put('/task-types/:id', async (req, res) => {
  const parsedId = id.safeParse(req.params.id);
  const parsed = taskType.safeParse(req.body);
  if (!parsedId.success || !parsed.success) return res.status(400).json({ error: 'Ungültiger Aufgabentyp.' });
  try {
    const result = await prisma.tfx_mitarbeiter_aufgabentypen.updateMany({
      where: { int_aufgabentypid: parsedId.data },
      data: { var_wa_nr: parsed.data.number, var_bezeichnung: parsed.data.name, var_statistik_kategorie: parsed.data.category },
    });
    if (!result.count) return res.status(404).json({ error: 'Aufgabentyp nicht gefunden.' });
    return res.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      return res.status(409).json({ error: 'Aufgabennummer und Bezeichnung existieren bereits.' });
    console.error('Failed to update staff task type:', error);
    return res.status(500).json({ error: 'Aufgabentyp konnte nicht geändert werden.' });
  }
});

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
    if (body.data.manualTypeIds?.length) {
      const count = await prisma.tfx_mitarbeiter_aufgabentypen.count({ where: { int_aufgabentypid: { in: body.data.manualTypeIds } } });
      if (count !== body.data.manualTypeIds.length) return res.status(400).json({ error: 'Ungültiger Aufgabentyp.' });
    }
    const staff = await prisma.tfx_veranstaltungen_mitarbeiter.create({
      data: { int_veranstaltungenid: eventId.data, int_personenid: body.data.personId, var_aufgabe: body.data.task || null,
        tfx_manuelle_aufgaben: { create: (body.data.manualTypeIds || []).map(type => ({ tfx_aufgabentyp: { connect: { int_aufgabentypid: type } } })) } },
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
    const result = await prisma.$transaction(async tx => {
      const changed = await tx.tfx_veranstaltungen_mitarbeiter.updateMany({
        where: { int_veranstaltungenid: eventId.data, int_veranstaltungen_mitarbeiterid: staffId.data },
        data: { var_aufgabe: body.data.task || null },
      });
      if (!changed.count) return false;
      if (body.data.manualTypeIds) {
        const count = await tx.tfx_mitarbeiter_aufgabentypen.count({ where: { int_aufgabentypid: { in: body.data.manualTypeIds } } });
        if (count !== body.data.manualTypeIds.length) throw new InvalidTaskAssignment('Ungültiger Aufgabentyp.');
        await tx.tfx_veranstaltungen_mitarbeiter_manuelle_aufgaben.deleteMany({ where: { int_veranstaltungen_mitarbeiterid: staffId.data } });
        for (const type of body.data.manualTypeIds) await tx.tfx_veranstaltungen_mitarbeiter_manuelle_aufgaben.create({
          data: { tfx_mitarbeiter: { connect: { int_veranstaltungen_mitarbeiterid: staffId.data } }, tfx_aufgabentyp: { connect: { int_aufgabentypid: type } } },
        });
      }
      for (const mapping of body.data.importedTypes || []) {
        const type = await tx.tfx_mitarbeiter_aufgabentypen.findUnique({ where: { int_aufgabentypid: mapping.typeId } });
        if (!type) throw new InvalidTaskAssignment('Ungültiger Aufgabentyp.');
        const updated = await tx.tfx_veranstaltungen_mitarbeiter_aufgaben.updateMany({
          where: { int_veranstaltungen_mitarbeiter_aufgabenid: mapping.id, int_veranstaltungen_mitarbeiterid: staffId.data },
          data: { int_aufgabentypid: mapping.typeId },
        });
        if (!updated.count) throw new InvalidTaskAssignment('Importierte Aufgabe nicht gefunden.');
      }
      return true;
    });
    if (!result) return res.status(404).json({ error: 'Assignment not found' });
    return res.json({ success: true });
  } catch (error) {
    if (error instanceof InvalidTaskAssignment) return res.status(400).json({ error: error.message });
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
    let mappings: Array<{ number: string; name: string; typeId: number }>;
    try {
      const schema = z.array(z.object({
        number: z.string().max(255), name: z.string().min(1).max(255), typeId,
      }).strict()).max(5000);
      mappings = schema.parse(req.body.mappings ? JSON.parse(req.body.mappings) : []);
    } catch {
      return res.status(400).json({ error: 'Ungültige Aufgabenzuordnungen.' });
    }
    try {
      return res.json(await importGymnetStaff(eventId.data, rows, mappings));
    } catch (error) {
      if (error instanceof StaffTaskMappingConflict) return res.status(409).json({
        code: 'TASK_MAPPING_REQUIRED', error: error.message, tasks: error.tasks,
      });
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
